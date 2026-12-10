"""Step 3, LLM mode - Claude reads each document and returns passport fields as JSON.

Needs Anthropic credentials (`ant auth login` or ANTHROPIC_API_KEY). Guard rails:
* structured output (JSON schema) so the response always parses;
* every value must quote the passage it came from, and the quote must occur on the cited
  page - otherwise the value is dropped (no quote, no value);
* numbers and units are normalised by the same code as the rules extractor.
"""
import json
import os
import re

import anthropic

from .step3_extract import FIELDS, normalise, to_number

MODEL = os.environ.get("POC_MODEL", "claude-opus-5-5")

SCHEMA = {
    "type": "object",
    "properties": {"fields": {"type": "array", "items": {
        "type": "object",
        "properties": {
            "id": {"type": "integer"},
            "value": {"type": "string"},
            "unit": {"type": "string"},
            "page": {"type": "integer"},
            "quote": {"type": "string"},
        },
        "required": ["id", "value", "unit", "page", "quote"],
        "additionalProperties": False}}},
    "required": ["fields"],
    "additionalProperties": False,
}

INSTRUCTIONS = """You extract EU battery passport data from one company document.
Return only fields whose value is stated in the document. For each field give:
- id: the attribute id from the list
- value: the value exactly as stated (number without unit, or text)
- unit: the unit as written in the document, or "" if none
- page: the page number where it appears
- quote: a short passage copied verbatim from that page that contains the value
If a field is not in the document, leave it out. Do not infer, convert or estimate values."""


def _field_list(rules):
    wanted = {r["id"]: r for r in rules if r["id"] in FIELDS and FIELDS[r["id"]][0] != "docref"}
    return "\n".join(f"{i}: {r['attribute']} ({r['unit'] or 'no unit'}) - {r['definition'][:200]}"
                     for i, r in sorted(wanted.items()))


def _quote_ok(quote, page_text):
    squash = lambda s: re.sub(r"\s+", " ", s).strip().lower()
    return bool(quote) and squash(quote) in squash(page_text)


def llm_extract(docs, rules):
    client = anthropic.Anthropic()
    field_list = _field_list(rules)
    found, dropped = {}, 0
    for doc in docs:
        pages = "\n\n".join(f"<page number=\"{i}\">\n{p}\n</page>" for i, p in enumerate(doc["pages"], 1))
        response = client.beta.messages.create(
            model=MODEL,
            max_tokens=16000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "medium", "format": {"type": "json_schema", "schema": SCHEMA}},
            system=INSTRUCTIONS,
            messages=[{"role": "user", "content":
                       f"Attributes:\n{field_list}\n\nDocument {doc['file']}:\n{pages}"}],
        )
        if response.stop_reason == "refusal":
            print(f"    {doc['file']}: request declined, skipped")
            continue
        text = next(b.text for b in response.content if b.type == "text")
        for item in json.loads(text)["fields"]:
            attr_id, page = item["id"], item["page"]
            if attr_id not in FIELDS or not 1 <= page <= len(doc["pages"]) \
                    or not _quote_ok(item["quote"], doc["pages"][page - 1]):
                dropped += 1
                continue
            kind = FIELDS[attr_id][0]
            value, unit = item["value"], item["unit"]
            if kind == "num":
                try:
                    value, unit = normalise(to_number(value), unit, attr_id)
                except ValueError:
                    dropped += 1
                    continue
            elif kind == "range":
                nums = re.findall(r"-?\d+(?:\.\d+)?", value)
                if len(nums) != 2:
                    dropped += 1
                    continue
                value, unit = {"min": float(nums[0]), "max": float(nums[1])}, "°C"
            elif kind == "bool":
                value = value.strip().lower() in ("true", "yes", "present")
            found.setdefault(attr_id, []).append({
                "value": value, "unit": unit, "kind": kind, "method": f"llm:{response.model}",
                "confidence": 0.9, "source": {"file": doc["file"], "page": page, "quote": item["quote"][:300],
                                              "doc_version": doc["version"], "doc_date": doc["date"]}})
    if dropped:
        print(f"    {dropped} LLM values dropped (quote not found on the cited page or unparseable)")
    # Document references and the composition table are structural, not free text:
    from .step3_extract import rules_extract
    for attr_id, cands in rules_extract(docs).items():
        if FIELDS[attr_id][0] in ("docref", "composition"):
            found.setdefault(attr_id, cands)
    return found
