"""Shared serialization and immutable publication for Kanji reference packs."""
import json
from pathlib import Path
import shutil

PACK_SIZE = 128
PACK_KIND = "packed-v1"


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False),
                    encoding="utf-8")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def pack_layout():
    return {"kind": PACK_KIND, "shardSize": PACK_SIZE}


def pack_name(index):
    return f"{index:05d}.json"


def write_packs(directory: Path, characters, read_diagram):
    """Read at most PACK_SIZE records at once; deterministic manifest order."""
    if not characters or list(characters) != sorted(set(characters), key=ord):
        raise ValueError("Expected unique Kanji in codepoint order")
    for start in range(0, len(characters), PACK_SIZE):
        expected = characters[start:start + PACK_SIZE]
        diagrams = [read_diagram(character) for character in expected]
        if any(not isinstance(row, dict) or row.get("character") != character
               for character, row in zip(expected, diagrams)):
            raise ValueError("Diagram character does not match pack index")
        path = directory / pack_name(start // PACK_SIZE)
        write_json(path, diagrams)
        if read_json(path) != diagrams:
            raise ValueError(f"Pack round-trip failed: {path.name}")


def publish_immutable(source, target):
    """Never overwrite source-hash-addressed files with different data."""
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        if source.is_dir():
            names = {p.name for p in source.iterdir()}
            if names != {p.name for p in target.iterdir()} or any(
                (source / name).read_bytes() != (target / name).read_bytes() for name in names
            ):
                raise ValueError("Existing immutable diagram version differs")
        elif source.read_bytes() != target.read_bytes():
            raise ValueError("Existing immutable metadata version differs")
    else:
        shutil.move(str(source), str(target))
