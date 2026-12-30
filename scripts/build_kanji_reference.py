"""Build local, versioned reference assets from official KANJIDIC2 and KanjiVG.
Python 3 standard library only; no network access or study database writes.
"""
import argparse
import gzip
import hashlib
import json
import math
import os
from pathlib import Path, PurePosixPath
import re
import tempfile
import unicodedata
import xml.etree.ElementTree as ET
import zipfile

from kanji_reference_packs import PACK_SIZE, pack_layout, publish_immutable, write_json, write_packs

SVG = "{http://www.w3.org/2000/svg}"
KVG = "{http://kanjivg.tagaini.net}"
GRADES = {1, 2, 3, 4, 5, 6, 8, 9, 10}
RADICALS = {"general", "jis", "nelson", "tradit"}
PATH_PATTERN = re.compile(r"[Mm][\s,.0-9+\-eEMmLlHhVvCcSsQqTtAaZz]+")
MAX_XML = 128 * 1024 * 1024
MAX_SVG = 256 * 1024


def is_kanji(value):
    return len(value) == 1 and unicodedata.name(value, "").startswith(
        ("CJK UNIFIED IDEOGRAPH-", "CJK COMPATIBILITY IDEOGRAPH-")
    )


def digest(path):
    with path.open("rb") as file:
        result = hashlib.sha256()
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            result.update(chunk)
        return result.hexdigest()


def read_metadata(path):
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rb") as file:
        source = file.read(MAX_XML + 1)
    if len(source) > MAX_XML:
        raise ValueError("KANJIDIC2 input exceeds size limit")
    root = ET.fromstring(source)
    if root.tag != "kanjidic2":
        raise ValueError("Expected official KANJIDIC2 XML")
    version = root.findtext("header/date_of_creation")
    if not version or not version.strip() or len(version) > 120:
        raise ValueError("Missing KANJIDIC2 creation date")
    rows = {}
    for node in root.findall("character"):
        char = node.findtext("literal", "")
        if not is_kanji(char) or char in rows:
            raise ValueError(f"Invalid or duplicate KANJIDIC2 literal: {char!r}")
        ucs = node.findtext("codepoint/cp_value[@cp_type='ucs']")
        if not ucs or int(ucs, 16) != ord(char):
            raise ValueError(f"Codepoint mismatch: {char}")
        strokes = int(node.findtext("misc/stroke_count", "0"))
        radical = int(node.findtext("radical/rad_value[@rad_type='classical']", "0"))
        grade_text = node.findtext("misc/grade")
        if not 1 <= strokes <= 128 or not 1 <= radical <= 214:
            raise ValueError(f"Invalid metadata: {char}")
        row = {"character": char, "strokeCount": strokes, "radicalNumber": radical}
        freq_text = node.findtext("misc/freq")
        row["frequencyRank"] = int(freq_text) if freq_text is not None else None
        if row["frequencyRank"] is not None and not 1 <= row["frequencyRank"] <= 2501:
            raise ValueError(f"Invalid frequency rank: {char}")
        if grade_text is not None:
            grade = int(grade_text)
            if grade not in GRADES:
                raise ValueError(f"Unknown KANJIDIC2 grade: {grade}")
            row["grade"] = grade
        rows[char] = row
    if not rows or len(rows) > 100000:
        raise ValueError("Unexpected metadata count")
    return version.strip(), [rows[char] for char in sorted(rows, key=ord)]


def parse_diagram(raw, character, code, warnings=None):
    if warnings is None:
        warnings = []
    root = ET.fromstring(raw)
    if root.tag != SVG + "svg":
        raise ValueError("Expected SVG root")
    view_box = [float(x) for x in re.split(r"[\s,]+", root.attrib.get("viewBox", "").strip())]
    if view_box != [0, 0, 109, 109]:
        raise ValueError(f"Unexpected KanjiVG viewBox: {character}")
    group = next((g for g in root.iter(SVG + "g") if g.get("id") == "kvg:StrokePaths_" + code), None)
    if group is None:
        raise ValueError(f"StrokePaths group missing: {character}")
    paths = []
    path_indices = {}
    for path in group.iter(SVG + "path"):
        index = len(paths) + 1
        path_id = path.get("id")
        if path_id != f"kvg:{code}-s{index}":
            raise ValueError(f"Unexpected stroke order: {character}, {path_id}")
        d = path.get("d", "")
        if len(d) > 10000 or not PATH_PATTERN.fullmatch(d) or not re.search(r"[0-9]", d):
            raise ValueError(f"Invalid geometry: {character}")
        path_indices[path_id] = index
        paths.append(d)
    if not 1 <= len(paths) <= 128:
        raise ValueError(f"Invalid stroke count: {character}")
    radicals = []
    for part in group.iter(SVG + "g"):
        classification = part.get(KVG + "radical")
        if classification is None:
            continue
        group_id = part.get("id") or "(unnamed group)"

        def warn(reason):
            warnings.append({"character": character, "groupId": group_id[:160], "reason": reason[:500]})

        # The path geometry is independently validated above. Optional radical
        # annotations must never invalidate a sound stroke-order diagram.
        # Keep documented classifications and report unfamiliar annotations.
        tokens = list(dict.fromkeys(filter(None, re.split(r"[\s,;+/|]+", classification.strip()))))
        known = [token for token in tokens if token in RADICALS]
        if not tokens or any(token not in RADICALS for token in tokens):
            warn(f"Unsupported radical classification {classification!r}; only known classifications retained")
        if not known:
            continue
        indices = [path_indices[p.get("id")] for p in part.iter(SVG + "path")]
        if not indices:
            warn("Radical annotation has no stroke paths; omitted")
            continue
        element = part.get(KVG + "element", "")
        if not element.strip() or len(element) > 8:
            # Retain the exact stroke mapping and classification, not a guessed
            # visual label. The runtime and preview accept an unknown label.
            warn("Missing or unsupported radical element label; preserved stroke mapping without label")
            element = None
        for token in known:
            radicals.append({"element": element, "classification": token, "strokes": indices})
    if len(radicals) > 128:
        raise ValueError(f"Too many radical groups: {character}")
    # Retain every stroke-bearing group, including repeated and unlabelled
    # groups. The outer character wrapper is not a component of itself.
    def label(value):
        return value if value and value.strip() and len(value) <= 8 else None

    def component(part):
        indices = [path_indices[p.get("id")] for p in part.iter(SVG + "path")]
        if not indices:
            return None
        children = [child for g in part.findall(SVG + "g") if (child := component(g)) is not None]
        result = {"element": label(part.get(KVG + "element")), "strokes": indices, "children": children}
        original = label(part.get(KVG + "original"))
        if original:
            result["original"] = original
        for attr in ("part", "number", "position"):
            value = part.get(KVG + attr)
            if value and len(value) <= 32:
                result[attr] = value
        return result

    outer = group.findall(SVG + "g")
    if len(outer) == 1 and outer[0].get(KVG + "element") == character:
        outer = outer[0].findall(SVG + "g")
    components = [child for g in outer if (child := component(g)) is not None]

    # KanjiVG numbers use translated text nodes. Never import SVG markup.
    # Fall back to each stroke's initial point if a label is missing.
    number_pattern = r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?"
    stroke_numbers = []
    for d in paths:
        match = re.match(r"[Mm]\s*(" + number_pattern + r")[\s,]*(" + number_pattern + r")", d)
        point = [float(v) for v in match.groups()] if match else [0, 0]
        if not all(math.isfinite(v) and abs(v) <= 10000 for v in point):
            point = [0, 0]
        stroke_numbers.append(point)
    numbers_group = next((g for g in root.iter(SVG + "g") if g.get("id") == "kvg:StrokeNumbers_" + code), None)
    if numbers_group is not None:
        for node in numbers_group.iter(SVG + "text"):
            value = (node.text or "").strip()
            if not value.isdecimal() or not 1 <= int(value) <= len(paths):
                continue
            transform = node.get("transform", "")
            values = [float(n) for n in re.findall(number_pattern, transform)]
            if transform.startswith("matrix(") and len(values) == 6:
                point = values[-2:]
            elif transform.startswith("translate(") and len(values) in (1, 2):
                point = [values[0], values[1] if len(values) == 2 else 0]
            else:
                continue
            if all(math.isfinite(v) and abs(v) <= 10000 for v in point):
                stroke_numbers[int(value)-1] = point
    return {"character": character, "viewBox": view_box, "paths": paths, "radicals": radicals,
            "components": components, "strokeNumbers": stroke_numbers}


def build(metadata_path, diagrams_path, output):
    meta_hash, vg_hash = digest(metadata_path), digest(diagrams_path)
    version, metadata = read_metadata(metadata_path)
    diagram_version = diagrams_path.stem
    if not 1 <= len(diagram_version) <= 120:
        raise ValueError("Unexpected KanjiVG version filename")
    output.mkdir(parents=True, exist_ok=True)
    # Stage beside output. Publish the manifest last; a bad dataset leaves the
    # last installed manifest intact. Do not unpack arbitrary ZIP paths.
    with tempfile.TemporaryDirectory(prefix=".kanji-reference-", dir=output.parent) as temporary:
        staging = Path(temporary)
        meta_relative = Path("v2/metadata") / (meta_hash + ".json")
        diagram_relative = Path("v2/diagram-packs") / vg_hash
        write_json(staging / meta_relative, metadata)
        diagram_records = {}
        seen = set()
        warnings = []
        diagram_errors = []
        with zipfile.ZipFile(diagrams_path) as archive:
            for member in archive.infolist():
                filename = PurePosixPath(member.filename).name
                match = re.fullmatch(r"([0-9a-f]{5,6})\.svg", filename)
                if not match:
                    continue  # variants, directories and non-SVG files
                code = match.group(1)
                value = int(code, 16)
                if value > 0x10FFFF:
                    raise ValueError("Invalid KanjiVG Unicode filename")
                character = chr(value)
                if not is_kanji(character):
                    continue
                if code != f"{value:05x}" or character in seen or member.file_size > MAX_SVG:
                    raise ValueError(f"Invalid/duplicate SVG: {filename}")
                seen.add(character)
                with archive.open(member) as entry:
                    raw = entry.read(MAX_SVG + 1)
                if len(raw) > MAX_SVG:
                    raise ValueError(f"Oversized SVG: {filename}")
                try:
                    diagram = parse_diagram(raw, character, code, warnings)
                except (ValueError, ET.ParseError) as error:
                    diagram_errors.append(f"{character} ({filename}): {error}")
                    continue
                diagram_records[character] = diagram
        if diagram_errors:
            # Report every invalid geometry instead of repeatedly stopping at
            # the first character. Do not silently publish a partial catalog.
            raise ValueError(f"{len(diagram_errors)} invalid stroke diagram(s); no new manifest published:\n" +
                             "\n".join(diagram_errors))
        characters = sorted(diagram_records, key=ord)
        if not characters or len(characters) > 100000:
            raise ValueError("No usable KanjiVG diagrams or unexpected diagram count")
        write_packs(staging / diagram_relative, characters, diagram_records.__getitem__)
        manifest = {"schemaVersion": 2, "metadata": {"version": version, "sha256": meta_hash, "count": len(metadata)},
                    "diagrams": {"version": diagram_version, "sha256": vg_hash, "count": len(characters)},
                    "diagramCharacters": characters,
                    "diagramStorage": pack_layout(),
                    "radicalWarnings": warnings}
        # Keep previous immutable version assets usable by open tabs.
        for relative in (meta_relative, diagram_relative):
            publish_immutable(staging / relative, output / relative)
        write_json(staging / "manifest.json", manifest)
        os.replace(staging / "manifest.json", output / "manifest.json")
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kanjidic2", type=Path, required=True, help="Official kanjidic2.xml.gz or .xml")
    parser.add_argument("--kanjivg", type=Path, required=True, help="Official KanjiVG main ZIP")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "public/kanji-reference")
    args = parser.parse_args()
    manifest = build(args.kanjidic2, args.kanjivg, args.output)
    print(f"Installed {manifest['metadata']['count']} metadata records and {manifest['diagrams']['count']} diagrams.")
    print(f"Diagram packs: {(manifest['diagrams']['count']+PACK_SIZE-1)//PACK_SIZE}")
    warnings = manifest["radicalWarnings"]
    print(f"Radical annotation warnings: {len(warnings)} (stroke diagrams retained).")
    for warning in warnings[:20]:
        print(f"  {warning['character']} {warning['groupId']}: {warning['reason']}")
    if len(warnings) > 20:
        print("  Remaining warnings recorded in manifest.json.")
    print(f"Manifest: {args.output / 'manifest.json'}")


if __name__ == "__main__":
    main()
