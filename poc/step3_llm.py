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
EFFORT = os.environ.get("POC_EFFORT", "medium")
# Haiku has no server-side refusal fallback, so only send that option to models that support it.
FALLBACK = {} if "haiku" in MODEL else {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"}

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
- unit: the unit of that value, written in English (e.g. years, kW, mOhm), or "" if none
- page: the page number where it appears
- quote: a short passage copied verbatim from that page that contains the value
If a field is not in the document, leave it out. Do not infer, convert or estimate values.
A value measured under different conditions than the attribute's definition (for example at end of life
instead of at 50 % of cycle life, or the test condition of another test) does not count: leave it out.
The document may be in any language and may cover several models or versions. Only report values that
apply to the product named below; if a table has one column per model, read that model's column."""


def _kind(rule):
    """How to parse a value: reuse the rules extractor's kind, else guess from the attribute's unit."""
    if rule["id"] in FIELDS and FIELDS[rule["id"]][0] not in ("docref", "composition"):
        return FIELDS[rule["id"]][0]
    unit = (rule["unit"] or "").strip().lower()
    return "num" if unit and unit not in ("n.a.", "-", "n/a") and len(unit) <= 12 else "text"


def _field_list(rules, field_ids=None):
    if field_ids is None:
        wanted = {r["id"]: r for r in rules if r["id"] in FIELDS and FIELDS[r["id"]][0] != "docref"}
    else:
        wanted = {r["id"]: r for r in rules if r["id"] in set(field_ids)}
    return wanted, "\n".join(f"{i}: {r['attribute']} ({r['unit'] or 'no unit'}) - {r['definition'][:200]}"
                             for i, r in sorted(wanted.items()))


def _quote_ok(quote, page_text):
    squash = lambda s: re.sub(r"\s+", " ", s).strip().lower()
    return bool(quote) and squash(quote) in squash(page_text)


def llm_extract(docs, rules, field_ids=None, product=None, per_doc=None):
    """Ask Claude for each document's values. field_ids: attributes to ask for (default: the ones the rules
    extractor knows). product: the product the passport is for. per_doc: optional dict that receives the raw
    candidates per document file (for caching and reporting)."""
    client = anthropic.Anthropic()
    wanted, field_list = _field_list(rules, field_ids)
    system = INSTRUCTIONS + (f"\n\nProduct: {product}" if product else "")
    found, dropped = {}, 0
    for doc in docs:
        pages = "\n\n".join(f"<page number=\"{i}\">\n{p}\n</page>" for i, p in enumerate(doc["pages"], 1))
        # streaming: long manuals mean long requests; get_final_message() returns the whole response
        with client.beta.messages.stream(
            model=MODEL,
            max_tokens=32000,
            **FALLBACK,
            output_config={"effort": EFFORT, "format": {"type": "json_schema", "schema": SCHEMA}},
            system=system,
            messages=[{"role": "user", "content":
                       f"Attributes:\n{field_list}\n\nDocument {doc['file']}:\n{pages}"}],
        ) as stream:
            response = stream.get_final_message()
        if response.stop_reason == "refusal":
            print(f"    {doc['file']}: request declined, skipped")
            continue
        if response.stop_reason == "max_tokens":
            print(f"    {doc['file']}: response cut off at max_tokens, skipped")
            continue
        text = next(b.text for b in response.content if b.type == "text")
        doc_found = per_doc.setdefault(doc["file"], []) if per_doc is not None else None
        for item in json.loads(text)["fields"]:
            attr_id, page = item["id"], item["page"]
            if attr_id not in wanted or not 1 <= page <= len(doc["pages"]) \
                    or not _quote_ok(item["quote"], doc["pages"][page - 1]):
                dropped += 1
                continue
            kind = _kind(wanted[attr_id])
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
            cand = {"value": value, "unit": unit, "kind": kind, "method": f"llm:{response.model}",
                    "confidence": 0.9, "source": {"file": doc["file"], "page": page, "quote": item["quote"][:300],
                                                  "doc_version": doc["version"], "doc_date": doc["date"]}}
            found.setdefault(attr_id, []).append(cand)
            if doc_found is not None:
                doc_found.append({"id": attr_id, **cand})
    if dropped:
        print(f"    {dropped} LLM values dropped (quote not found on the cited page or unparseable)")
    # Document references and the composition table are structural, not free text:
    from .step3_extract import rules_extract
    for attr_id, cands in rules_extract(docs).items():
        if FIELDS[attr_id][0] in ("docref", "composition") and (field_ids is None or attr_id in wanted):
            found.setdefault(attr_id, cands)
    return found
