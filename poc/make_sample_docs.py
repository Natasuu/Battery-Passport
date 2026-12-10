"""Generate the demo document set (step 2 input).

All documents describe a FICTIONAL battery pack from a FICTIONAL company. They imitate
what a mid-sized battery maker typically has: two versions of a datasheet (one
superseded, to show conflict handling), a safety data sheet, an EU declaration of
conformity, end-user information, a dismantling manual excerpt and a production record.
Values are plausible but invented. Replace the docs/ folder with real documents for a pilot.
"""
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .common import DOCS

STYLES = getSampleStyleSheet()
COMPANY = "Example Battery Works GmbH (fictional company)"
ADDRESS = "Musterstrasse 12, 86150 Augsburg, Germany"


def _table(rows, widths=(230, 230)):
    t = Table(rows, colWidths=list(widths))
    t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
                           ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey),
                           ("FONTSIZE", (0, 0), (-1, -1), 9)]))
    return t


def _doc(name, story):
    DOCS.mkdir(exist_ok=True)
    SimpleDocTemplate(str(DOCS / name), pagesize=A4, title=name).build(story)


def P(text, style="BodyText"):
    return Paragraph(text, STYLES[style])


def datasheet(name, version, date, capacity, mass, rte):
    story = [P(f"Product datasheet EBW-P77 traction battery pack", "Title"),
             P(f"Document version: {version} &nbsp;&nbsp; Date: {date}"),
             P(f"Manufacturer: {COMPANY}, {ADDRESS}. Contact: dpp@example.com"),
             Spacer(1, 10), P("1. General information", "Heading2"),
             _table([["Property", "Value"],
                     ["Model", "EBW-P77"],
                     ["Battery category", "Electric vehicle (EV) battery"],
                     ["Manufacturing place", "Plant 2, Augsburg, Germany"],
                     ["Battery chemistry", "NMC811 cathode / graphite anode (lithium-ion)"],
                     ["Battery mass", f"{mass} kg"],
                     ["Commercial warranty", "8 years or 160,000 km"]]),
             PageBreak(), P("2. Electrical and lifetime data", "Heading2"),
             _table([["Parameter", "Value"],
                     ["Rated capacity", f"{capacity} Ah"],
                     ["Nominal voltage", "370 V"],
                     ["Minimum voltage", "300 V"],
                     ["Maximum voltage", "420 V"],
                     ["Certified usable energy", f"{round(capacity * 0.37, 1)} kWh"],
                     ["Original power capability (10 s, 50 % SoC)", "250 kW"],
                     ["Maximum permitted power (power limit)", "270 kW"],
                     ["Initial round trip energy efficiency", f"{rte} %"],
                     ["Round trip energy efficiency at 50 % of cycle life", "93.0 %"],
                     ["Initial internal resistance, pack", "72 mOhm"],
                     ["Initial internal resistance, cell", "0.9 mOhm"],
                     ["Expected lifetime", "10 years"],
                     ["Expected lifetime, cycles", "3000 cycles"],
                     ["Cycle-life reference test", "IEC 62660-1"],
                     ["C-rate of cycle-life test", "0.33 C"],
                     ["Capacity threshold for exhaustion", "70 %"],
                     ["Temperature range, idle state", "-20 to 45 °C"]]),
             Spacer(1, 8),
             P("Capacity fade, power fade and internal resistance increase are documented in the "
               "type test report (not part of this datasheet).")]
    _doc(name, story)


def make_all():
    datasheet("pack-datasheet-v2.pdf", "2.1", "2025-06-15", 205, 418, 95.0)
    datasheet("pack-datasheet-v3.pdf", "3.0", "2026-10-01", 210, 412, 95.5)

    _doc("safety-data-sheet.pdf", [
        P("Safety data sheet - EBW-P77 lithium-ion battery pack", "Title"),
        P("Document version: 1.4 &nbsp;&nbsp; Date: 2026-09-20"),
        P("Section 3: Composition / information on ingredients", "Heading2"),
        _table([["Substance (CAS number)", "Share of cell mass"],
                ["Lithium nickel manganese cobalt oxide (CAS 346417-97-8)", "38 %"],
                ["Graphite (CAS 7782-42-5)", "18 %"],
                ["Lithium hexafluorophosphate (CAS 21324-40-3)", "2 %"],
                ["Ethylene carbonate (CAS 96-49-1)", "6 %"],
                ["Dimethyl carbonate (CAS 616-38-6)", "5 %"],
                ["Aluminium (CAS 7429-90-5)", "12 %"],
                ["Copper (CAS 7440-50-8)", "11 %"]], widths=(340, 120)),
        P("Lead and cadmium content: below the thresholds of Article 13(4) of Regulation (EU) 2023/1542; "
          "no chemical symbols for Pb or Cd are required."),
        P("Section 2: Hazards", "Heading2"),
        P("Hazardous substances: lithium hexafluorophosphate (H302, H314, H372); "
          "lithium nickel manganese cobalt oxide (H317, H350i, H372). In case of damage the electrolyte "
          "may release hydrogen fluoride. Impact: risk to human health on skin contact or inhalation of "
          "vapours; harmful to aquatic life if released to the environment."),
        P("Section 5: Fire-fighting measures", "Heading2"),
        P("Extinguishing agent: large amounts of water for cooling; for small fires CO2 or ABC dry powder."),
    ])

    _doc("eu-declaration-of-conformity.pdf", [
        P("EU Declaration of Conformity", "Title"),
        P("Document number: DoC-EBW-P77-2026-01 &nbsp;&nbsp; Date: 2026-10-15"),
        P(f"We, {COMPANY}, {ADDRESS}, declare under our sole responsibility that the battery model "
          "EBW-P77 is in conformity with Regulation (EU) 2023/1542 concerning batteries and waste batteries."),
        P("Signed for and on behalf of the manufacturer: Head of Product Compliance (signature on file)."),
    ])

    _doc("end-user-information.pdf", [
        P("End-user information - EBW-P77", "Title"),
        P("Document version: 1.0 &nbsp;&nbsp; Date: 2026-10-01"),
        P("Meaning of labels and symbols: the crossed-out wheeled bin is the separate collection symbol; "
          "the battery must not be disposed of with household waste. The label also shows capacity, "
          "chemistry and the QR code that opens the battery passport."),
        P("Separate collection symbol: present on the battery housing."),
        P("Role of end-users in waste prevention: operate the battery within the specified temperature "
          "range and use authorised service partners to extend its life."),
        P("Role of end-users in separate collection: return the waste battery to an authorised dealer or "
          "collection point; collection points are listed at example.com/takeback."),
        P("Collection, second life and treatment: waste batteries are taken back free of charge, checked for "
          "repurposing as stationary storage, and otherwise recycled by a certified treatment facility."),
        P("Waste battery safety: damaged waste batteries must be stored separately, insulated and "
          "transported as dangerous goods (UN 3480)."),
    ])

    _doc("dismantling-manual-excerpt.pdf", [
        P("Removal and dismantling manual (excerpt) - EBW-P77", "Title"),
        P("Document version: 2.0 &nbsp;&nbsp; Date: 2026-08-30"),
        P("Removal from the vehicle: disconnect the 12 V system, open the service disconnect, wait 10 minutes, "
          "verify absence of voltage, remove the 24 underbody bolts and lower the pack with a lifting table."),
        P("Disassembly: remove the cover (32 Torx screws), the battery management system and the 12 modules."),
        P("Safety measures: only qualified high-voltage technicians; insulated tools rated 1000 V; "
          "personal protective equipment; thermal monitoring during disassembly."),
        P("Spare parts: modules (part no. EBW-M12), battery management system (EBW-BMS3) and cover gasket "
          "(EBW-G77) are available from service@example.com for 15 years."),
    ])

    _doc("production-record-batch-2611.pdf", [
        P("Production record", "Title"),
        P("Battery serial number: EBW-P77-26110042 &nbsp;&nbsp; Batch: 2611"),
        P("Manufacturing date: 2026-11"),
        P("Final test: passed (end-of-line test, 2026-11-18)."),
    ])
    return sorted(p.name for p in DOCS.glob("*.pdf"))


if __name__ == "__main__":
    print(make_all())
