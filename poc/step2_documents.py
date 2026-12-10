"""Step 2 - Collect documents.

Parses every PDF in docs/ page by page, classifies its type, reads its version and date,
and writes an inventory that later steps use for sources and conflict resolution.
"""
import re

import pdfplumber

from .common import DOCS, save

TYPES = [  # (doc type, keywords in the first page)
    ("datasheet", ["product datasheet"]),
    ("safety_data_sheet", ["safety data sheet"]),
    ("declaration_of_conformity", ["declaration of conformity"]),
    ("end_user_information", ["end-user information"]),
    ("dismantling_manual", ["dismantling manual"]),
    ("production_record", ["production record"]),
    ("test_report", ["test report"]),
]


def parse(path):
    with pdfplumber.open(path) as pdf:
        pages = [(p.extract_text() or "") for p in pdf.pages]
    first = pages[0].lower() if pages else ""
    doc_type = next((t for t, kws in TYPES if any(k in first for k in kws)), "other")
    version = re.search(r"version:\s*([\d.]+)", first)
    date = re.search(r"date:\s*(\d{4}-\d{2}-\d{2})", first)
    return {"file": path.name, "type": doc_type, "version": version.group(1) if version else None,
            "date": date.group(1) if date else None, "pages": pages,
            "ocr_needed": not any(p.strip() for p in pages)}


def run():
    docs = [parse(p) for p in sorted(DOCS.glob("*.pdf"))]
    save("inventory.json", docs)
    for d in docs:
        flag = "  (no text layer - needs OCR)" if d["ocr_needed"] else ""
        print(f"[2] {d['file']:<36} {d['type']:<26} v{d['version'] or '-':<5} {d['date'] or '-'}{flag}")
    return docs
