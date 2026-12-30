"""Synthetic converter tests. Run from project root: python scripts/test_kanji_reference.py"""
import gzip
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

from build_kanji_reference import build, digest, parse_diagram, read_metadata
from kanji_reference_packs import PACK_SIZE, read_json, write_json
from pack_kanji_reference import pack_existing

META = """<kanjidic2><header><date_of_creation>2026-01-01</date_of_creation></header>
<character><literal>山</literal><codepoint><cp_value cp_type="ucs">5c71</cp_value></codepoint>
<radical><rad_value rad_type="classical">46</rad_value></radical><misc><grade>1</grade><stroke_count>3</stroke_count><stroke_count>4</stroke_count></misc></character>
</kanjidic2>"""
SVG = """<svg xmlns="http://www.w3.org/2000/svg" xmlns:kvg="http://kanjivg.tagaini.net" viewBox="0 0 109 109">
<g id="kvg:StrokePaths_05c71"><g kvg:element="山" kvg:radical="general"><path id="kvg:05c71-s1" d="M1,1 C2,2 3,3 4,4"/><path id="kvg:05c71-s2" d="M4,4 L5,5"/></g></g>
<g id="kvg:StrokeNumbers_05c71"><text>1</text></g><script>ignore</script></svg>"""


class ConverterTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.meta = self.root / "kanjidic2.xml.gz"
        self.diagrams = self.root / "fixture-main.zip"
        self.output = self.root / "output"
        self.meta.write_bytes(gzip.compress(META.encode()))
        self.write_zip(SVG)

    def tearDown(self):
        self.tmp.cleanup()

    def write_zip(self, value, duplicate=False):
        with zipfile.ZipFile(self.diagrams, "w") as z:
            z.writestr("kanji/05c71.svg", value)
            z.writestr("kanji/05c71-Kaisho.svg", "variant ignored")
            z.writestr("../not-extracted.txt", "ignore")
            if duplicate:
                z.writestr("other/05c71.svg", value)

    def test_metadata_uses_first_count(self):
        version, rows = read_metadata(self.meta)
        self.assertEqual(version, "2026-01-01")
        self.assertEqual(rows, [{"character": "山", "grade": 1, "strokeCount": 3, "radicalNumber": 46, "frequencyRank": None}])

    def test_frequency_and_nested_components(self):
        self.meta.write_bytes(gzip.compress(META.replace("</misc>", "<freq>562</freq></misc>").encode()))
        self.assertEqual(read_metadata(self.meta)[1][0]["frequencyRank"], 562)
        nested = SVG.replace('<path id="kvg:05c71-s1"', '<g kvg:element="木"><path id="kvg:05c71-s1"').replace('4,4"/><path', '4,4"/></g><g kvg:element="口"><g kvg:element="一"><path').replace('5,5"/></g></g>', '5,5"/></g></g></g></g>').replace('<text>1</text>', '<text transform="matrix(1 0 0 1 15 18)">1</text>')
        diagram = parse_diagram(nested, "山", "05c71")
        self.assertEqual([c["element"] for c in diagram["components"]], ["木", "口"])
        self.assertEqual(diagram["components"][1]["children"][0]["strokes"], [2])
        self.assertEqual(diagram["strokeNumbers"], [[15, 18], [4, 4]])

    def test_geometry_and_radical_stroke_order(self):
        diagram = parse_diagram(SVG, "山", "05c71")
        self.assertEqual(len(diagram["paths"]), 2)
        self.assertEqual(diagram["radicals"][0]["strokes"], [1, 2])
        self.assertNotIn("script", json.dumps(diagram))

    def test_versioned_publish_and_idempotency(self):
        manifest = build(self.meta, self.diagrams, self.output)
        self.assertEqual(manifest["metadata"]["sha256"], digest(self.meta))
        self.assertEqual(manifest["diagrams"]["sha256"], digest(self.diagrams))
        self.assertEqual(manifest["diagramCharacters"], ["山"])
        self.assertEqual(build(self.meta, self.diagrams, self.output), manifest)
        self.assertTrue((self.output / "v2/diagram-packs" / digest(self.diagrams) / "00000.json").exists())
        self.assertEqual(manifest["diagramStorage"], {"kind": "packed-v1", "shardSize": 128})
        self.assertFalse((self.root / "not-extracted.txt").exists())

    def test_duplicate_diagram_rejected(self):
        self.write_zip(SVG, duplicate=True)
        with self.assertRaises(ValueError):
            build(self.meta, self.diagrams, self.output)
        self.assertFalse((self.output / "manifest.json").exists())

    def test_corrupt_update_preserves_manifest(self):
        build(self.meta, self.diagrams, self.output)
        previous = (self.output / "manifest.json").read_bytes()
        self.write_zip(SVG.replace("05c71-s2", "05c71-s3"))
        with self.assertRaises(ValueError):
            build(self.meta, self.diagrams, self.output)
        self.assertEqual((self.output / "manifest.json").read_bytes(), previous)

    def test_missing_radical_element_preserves_mapping(self):
        warnings = []
        svg = SVG.replace('kvg:element="山" ', '')
        diagram = parse_diagram(svg, "山", "05c71", warnings)
        self.assertEqual(diagram["paths"], parse_diagram(SVG, "山", "05c71")["paths"])
        self.assertEqual(diagram["radicals"], [{"element": None, "classification": "general", "strokes": [1, 2]}])
        self.assertEqual(len(warnings), 1)

    def test_unknown_and_combined_classification(self):
        warnings = []
        svg = SVG.replace('kvg:radical="general"', 'kvg:radical="general, nelson unknown"')
        diagram = parse_diagram(svg, "山", "05c71", warnings)
        self.assertEqual([r["classification"] for r in diagram["radicals"]], ["general", "nelson"])
        self.assertEqual(len(warnings), 1)
        svg = SVG.replace('kvg:radical="general"', 'kvg:radical="unknown"')
        diagram = parse_diagram(svg, "山", "05c71", warnings)
        self.assertEqual(diagram["radicals"], [])
        self.assertEqual(len(diagram["paths"]), 2)
        self.assertEqual(len(warnings), 2)

    def test_empty_radical_group(self):
        warnings = []
        svg = SVG.replace('</g></g>', '</g><g id="empty" kvg:radical="jis" kvg:element="山"/></g>')
        diagram = parse_diagram(svg, "山", "05c71", warnings)
        self.assertEqual(len(diagram["radicals"]), 1)
        self.assertEqual(warnings[0]["groupId"], "empty")

    def test_warning_manifest_retains_diagram(self):
        self.write_zip(SVG.replace('kvg:element="山" ', ''))
        manifest = build(self.meta, self.diagrams, self.output)
        self.assertEqual(manifest["diagramCharacters"], ["山"])
        self.assertEqual(manifest["radicalWarnings"][0]["character"], "山")
        self.assertEqual(json.loads((self.output / "manifest.json").read_text(encoding="utf-8")), manifest)
        self.assertEqual(build(self.meta, self.diagrams, self.output), manifest)

    def test_reports_multiple_geometry_errors(self):
        broken = SVG.replace("05c71-s2", "05c71-s3")
        with zipfile.ZipFile(self.diagrams, "w") as archive:
            archive.writestr("kanji/05c71.svg", broken)
            archive.writestr("kanji/06728.svg", broken.replace("05c71", "06728"))
        with self.assertRaises(ValueError) as error:
            build(self.meta, self.diagrams, self.output)
        self.assertIn("2 invalid stroke diagram(s)", str(error.exception))
        self.assertIn("05c71.svg", str(error.exception))
        self.assertIn("06728.svg", str(error.exception))
        self.assertFalse((self.output / "manifest.json").exists())

    def legacy_fixture(self, count):
        source_hash = "b" * 64
        characters = [chr(0x4e00 + i) for i in range(count)]
        legacy = self.output / "v1/diagrams" / source_hash
        for character in characters:
            write_json(legacy / f"{ord(character):05x}.json", {"character": character, "viewBox": [0, 0, 109, 109], "paths": ["M1,1 L2,2"], "radicals": []})
        manifest = {"schemaVersion": 1, "metadata": {"version": "fixture", "sha256": "a" * 64, "count": 1},
                    "diagrams": {"version": "fixture", "sha256": source_hash, "count": count}, "diagramCharacters": characters,
                    "radicalWarnings": []}
        write_json(self.output / "manifest.json", manifest)
        return legacy, manifest

    def test_pack_existing_lossless_and_archives(self):
        legacy, manifest = self.legacy_fixture(PACK_SIZE + 1)
        expected = [read_json(legacy / f"{ord(c):05x}.json") for c in manifest["diagramCharacters"]]
        archive = self.root / "archive"
        packed = pack_existing(self.output, archive)
        target = self.output / "v1/diagram-packs" / manifest["diagrams"]["sha256"]
        self.assertEqual(read_json(target / "00000.json") + read_json(target / "00001.json"), expected)
        self.assertEqual(packed["metadata"], manifest["metadata"])
        self.assertEqual(packed["diagrams"], manifest["diagrams"])
        self.assertEqual(packed["radicalWarnings"], manifest["radicalWarnings"])
        self.assertFalse(legacy.exists())
        archived = archive / ("legacy-diagrams-" + manifest["diagrams"]["sha256"])
        self.assertEqual(len(list(archived.iterdir())), PACK_SIZE + 1)
        self.assertEqual(pack_existing(self.output, archive), packed)

    def test_packing_refuses_unexpected_files(self):
        legacy, manifest = self.legacy_fixture(2)
        write_json(legacy / "unexpected.json", {})
        with self.assertRaises(ValueError):
            pack_existing(self.output, self.root / "archive")
        self.assertTrue(legacy.exists())
        self.assertEqual(read_json(self.output / "manifest.json"), manifest)

    def test_packing_refuses_mismatched_character(self):
        legacy, manifest = self.legacy_fixture(2)
        write_json(legacy / "04e00.json", {"character": "山"})
        with self.assertRaises(ValueError):
            pack_existing(self.output, self.root / "archive")
        self.assertTrue(legacy.exists())
        self.assertEqual(read_json(self.output / "manifest.json"), manifest)

    def test_pack_archive_must_be_outside_reference(self):
        legacy, manifest = self.legacy_fixture(1)
        with self.assertRaises(ValueError):
            pack_existing(self.output, self.output / "archive")
        self.assertTrue(legacy.exists())
        self.assertEqual(read_json(self.output / "manifest.json"), manifest)

    def test_codepoint_mismatch_rejected(self):
        self.meta.write_bytes(gzip.compress(META.replace("5c71", "5c72").encode()))
        with self.assertRaises(ValueError):
            read_metadata(self.meta)


if __name__ == "__main__":
    unittest.main()
