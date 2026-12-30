"""Losslessly repack installed legacy diagrams; archive old files outside Vite."""
import argparse
import os
from pathlib import Path
import re
import shutil
import tempfile

from kanji_reference_packs import PACK_SIZE, pack_layout, pack_name, publish_immutable, read_json, write_json, write_packs

PROJECT = Path(__file__).resolve().parents[1]


def pack_existing(root, archive_dir):
    root = root.resolve()
    archive_dir = archive_dir.resolve()
    if archive_dir.is_relative_to(PROJECT) or archive_dir.is_relative_to(root):
        raise ValueError("Archive must be outside the project and reference root")
    manifest_path = root / "manifest.json"
    manifest = read_json(manifest_path)
    if manifest.get("schemaVersion") not in (1, 2):
        raise ValueError("Unsupported reference manifest schema")
    version = manifest["diagrams"]["sha256"]
    characters = manifest["diagramCharacters"]
    if not re.fullmatch(r"[a-f0-9]{64}", version):
        raise ValueError("Invalid diagram source hash")
    if (not isinstance(characters, list) or not characters or
        any(not isinstance(c, str) or len(c) != 1 for c in characters) or
        sorted(set(characters), key=ord) != characters or
        len(characters) != manifest["diagrams"]["count"]):
        raise ValueError("Invalid diagram index")
    schema_dir = f"v{manifest['schemaVersion']}"
    legacy = root / schema_dir / "diagrams" / version
    relative = Path(schema_dir) / "diagram-packs" / version
    target = root / relative
    archived = archive_dir / (("legacy-diagrams-" if schema_dir == "v1" else "legacy-diagrams-v2-") + version)
    if manifest.get("diagramStorage") not in (None, pack_layout()):
        raise ValueError("Unsupported diagram storage layout")
    if not legacy.exists():
        if manifest.get("diagramStorage") == pack_layout() and target.is_dir():
            print("Reference diagrams are already packed; no legacy files to archive.")
            return manifest
        raise ValueError("Legacy diagram folder is missing")
    if archived.exists():
        raise ValueError(f"Archive destination already exists: {archived}. Choose a different archive directory.")
    # Only the source-hash folder addressed by the manifest may be moved.
    expected_names = {f"{ord(c):05x}.json" for c in characters}
    if {p.name for p in legacy.iterdir()} != expected_names:
        raise ValueError("Legacy folder contains unexpected/missing files; no files moved")
    with tempfile.TemporaryDirectory(prefix=".reference-pack-", dir=root.parent) as temporary:
        staging = Path(temporary)
        staged_packs = staging / relative
        write_packs(staged_packs, characters, lambda c: read_json(legacy / f"{ord(c):05x}.json"))
        publish_immutable(staged_packs, target)
        packed_manifest = {**manifest, "diagramStorage": pack_layout()}
        write_json(staging / "manifest.json", packed_manifest)
        os.replace(staging / "manifest.json", manifest_path)
    # Only after the packs and manifest are published. Retain originals rather
    # than deleting them. If moving fails, rerun with a new archive destination
    # after checking the printed paths; the packed catalog remains usable.
    archive_dir.mkdir(parents=True, exist_ok=True)
    shutil.move(str(legacy), str(archived))
    print(f"Packed {len(characters)} diagrams into {(len(characters)+PACK_SIZE-1)//PACK_SIZE} files.")
    print(f"Original diagrams archived at: {archived}")
    return packed_manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=PROJECT / "public/kanji-reference")
    parser.add_argument("--archive-dir", type=Path, required=True)
    args = parser.parse_args()
    pack_existing(args.root, args.archive_dir)


if __name__ == "__main__":
    main()
