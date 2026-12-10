"""Run the battery passport readiness PoC end to end.

    python run.py                 # offline: rules-based extraction
    python run.py --llm           # Claude extraction (needs `ant auth login` or ANTHROPIC_API_KEY)
    python run.py --category LMT --scope all
"""
import argparse
import warnings

warnings.filterwarnings("ignore", category=UserWarning, module=r"openpyxl.*")

from poc import (make_sample_docs, step1_rules, step2_documents, step3_extract, step4_carbon,
                 step5_substances, step6_conformance, step7_publish)
from poc.common import CATEGORIES, DOCS


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--llm", action="store_true", help="extract with Claude instead of label rules")
    ap.add_argument("--category", default="EV", choices=list(CATEGORIES))
    ap.add_argument("--scope", default="feb2027", choices=["feb2027", "all"])
    ap.add_argument("--regenerate-docs", action="store_true", help="rebuild the fictional demo documents")
    args = ap.parse_args()

    if args.regenerate_docs or not any(DOCS.glob("*.pdf")):
        make_sample_docs.make_all()
    step1_rules.run()
    step2_documents.run()
    step3_extract.run(use_llm=args.llm)
    step4_carbon.run()
    step5_substances.run()
    step6_conformance.run(category=args.category, scope=args.scope)
    step7_publish.run()


if __name__ == "__main__":
    main()
