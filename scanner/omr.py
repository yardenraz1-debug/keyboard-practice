"""Read photos of sheet music into MusicXML with homr (https://github.com/liebharc/homr, AGPL-3.0)."""
import os
import re
import subprocess
import xml.etree.ElementTree as ET


def read_page(image_path: str) -> str:
    """One page photo -> MusicXML text."""
    proc = subprocess.run(["homr", "--no-title", image_path], capture_output=True, text=True, timeout=900)
    out = os.path.splitext(image_path)[0] + ".musicxml"
    if proc.returncode != 0 or not os.path.exists(out):
        raise RuntimeError((proc.stderr or proc.stdout or "homr failed")[-500:])
    with open(out, encoding="utf-8") as f:
        return f.read()


def join_pages(pages: list[str]) -> str:
    """Append the bars of every page to the first page's parts (same part order), numbering bars on."""
    if len(pages) == 1:
        return pages[0]
    first = ET.fromstring(re.sub(r"<!DOCTYPE[^>]*>", "", pages[0]))
    parts = first.findall("part")
    number = len(parts[0].findall("measure")) if parts else 0
    for xml in pages[1:]:
        doc = ET.fromstring(re.sub(r"<!DOCTYPE[^>]*>", "", xml))
        doc_parts = doc.findall("part")
        for i, part in enumerate(doc_parts[: len(parts)]):
            for j, m in enumerate(part.findall("measure")):
                m.set("number", str(number + j + 1))
                parts[i].append(m)
        number += len(doc_parts[0].findall("measure")) if doc_parts else 0
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(first, encoding="unicode")
