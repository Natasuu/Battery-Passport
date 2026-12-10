// Passport form definition.
// Simplified from the BatteryPass-Ready Data Attribute Longlist v3.0 and Annex XIII
// of Regulation (EU) 2023/1542. Keys follow the BatteryPass-Ready technical names
// where one exists.

export type Category = "EV" | "LMT" | "Industrial" | "Portable" | "SLI";

export type Scope = {
  category: Category | null;
  energyKwh: number | null;
  massKg: number | null;
  sealed: boolean | null;
  rechargeable: boolean;
  stationary: boolean;
  hasBms: boolean;
};

/** Who may see a value (Art. 77(2), Annex XIII). */
export type Visibility = "public" | "legitimate" | "authority";

/** When the value is required. */
export type Requirement = "required" | "conditional" | "optional" | "later";

export type FieldType = "text" | "textarea" | "number" | "month" | "select" | "multiselect" | "file" | "boolean";

export type Field = {
  key: string;
  label: string;
  hint?: string;
  type: FieldType;
  unit?: string;
  options?: string[];
  placeholder?: string;
  visibility: Visibility;
  requirement: Requirement;
  /** For conditional fields: is it required for this battery? */
  appliesWhen?: (s: Scope, v: Record<string, Value>) => boolean;
  /** Short note on why it is conditional or later. */
  note?: string;
  half?: boolean;
};

export type Step = {
  id: string;
  title: string;
  lede: string;
  fields: Field[];
};

const evOrLmt = (s: Scope) => s.category === "EV" || s.category === "LMT";
const cycleUse = (s: Scope) => evOrLmt(s) || s.rechargeable;

export const CHEMISTRIES = ["NMC", "LFP", "NCA", "LMO", "LTO", "Lead-acid", "Sodium-ion", "Other"];
export const CRMS = ["Lithium", "Cobalt", "Nickel", "Natural graphite", "Manganese", "Aluminium", "Copper"];

export const STEPS: Step[] = [
  {
    id: "identity",
    title: "Identity",
    lede: "Who made the battery, who places it on the EU market, and how it is identified. All of this is public.",
    fields: [
      { key: "manufacturerName", label: "Manufacturer", type: "text", visibility: "public", requirement: "required", placeholder: "Company legal name" },
      { key: "manufacturerAddress", label: "Manufacturer postal address", type: "text", visibility: "public", requirement: "required" },
      { key: "manufacturerContact", label: "Manufacturer contact", hint: "Website or email", type: "text", visibility: "public", requirement: "required", half: true },
      { key: "manufacturingPlace", label: "Manufacturing place", hint: "City, country", type: "text", visibility: "public", requirement: "required", half: true },
      {
        key: "operatorName",
        label: "Economic operator placing it on the EU market",
        hint: "If the battery is made outside the EU, this is usually the EU importer. They are responsible for the passport.",
        type: "text",
        visibility: "public",
        requirement: "required",
      },
      { key: "operatorId", label: "Economic operator ID", type: "text", visibility: "authority", requirement: "required", half: true, placeholder: "e.g. EORI number" },
      { key: "manufacturingDate", label: "Manufacturing date", type: "month", visibility: "public", requirement: "required", half: true },
      { key: "modelIdentifier", label: "Model ID", type: "text", visibility: "public", requirement: "required", half: true },
      { key: "batchNumber", label: "Batch number", type: "text", visibility: "public", requirement: "required", half: true },
      {
        key: "granularity",
        label: "One passport per",
        type: "select",
        options: ["Model", "Batch", "Item"],
        visibility: "public",
        requirement: "required",
        half: true,
      },
      {
        key: "commercialWarrantyPeriod",
        label: "Commercial warranty",
        type: "number",
        unit: "months",
        visibility: "public",
        requirement: "optional",
        note: "Only if you offer a commercial warranty",
        half: true,
      },
    ],
  },
  {
    id: "specs",
    title: "Specs",
    lede: "Electrical and performance values, usually on the datasheet or in the test report.",
    fields: [
      { key: "batteryChemistry", label: "Chemistry", type: "select", options: CHEMISTRIES, visibility: "public", requirement: "required", half: true },
      { key: "ratedCapacity", label: "Rated capacity", type: "number", unit: "Ah", visibility: "public", requirement: "required", half: true },
      { key: "nominalVoltage", label: "Nominal voltage", type: "number", unit: "V", visibility: "public", requirement: "required", half: true },
      { key: "minimalVoltage", label: "Minimum voltage", type: "number", unit: "V", visibility: "public", requirement: "required", half: true },
      { key: "maximumVoltage", label: "Maximum voltage", type: "number", unit: "V", visibility: "public", requirement: "required", half: true },
      { key: "originalPowerCapability", label: "Original power capability", type: "number", unit: "W", visibility: "public", requirement: "required", half: true },
      { key: "powerLimit", label: "Power limit", type: "number", unit: "W", visibility: "public", requirement: "required", half: true },
      { key: "internalPackResistance", label: "Initial internal resistance (pack)", type: "number", unit: "mΩ", visibility: "public", requirement: "required", half: true },
      { key: "idleTempMin", label: "Idle temperature, min", type: "number", unit: "°C", visibility: "public", requirement: "required", half: true },
      { key: "idleTempMax", label: "Idle temperature, max", type: "number", unit: "°C", visibility: "public", requirement: "required", half: true },
      {
        key: "expectedLifetimeYears",
        label: "Expected lifetime in years",
        type: "number",
        visibility: "legitimate",
        requirement: "conditional",
        appliesWhen: cycleUse,
        note: "EV and LMT, and rechargeable industrial batteries",
        half: true,
      },
      {
        key: "expectedLifetimeCycles",
        label: "Expected lifetime in cycles",
        type: "number",
        visibility: "public",
        requirement: "conditional",
        appliesWhen: cycleUse,
        note: "If used in cycles",
        half: true,
      },
      {
        key: "initialRoundTripEnergyEfficiency",
        label: "Round-trip energy efficiency",
        type: "number",
        unit: "%",
        visibility: "public",
        requirement: "conditional",
        appliesWhen: cycleUse,
        note: "If used in cycles",
        half: true,
      },
      {
        key: "cycleLifeChargeCRate",
        label: "C-rate of cycle-life test",
        type: "number",
        unit: "1/h",
        visibility: "public",
        requirement: "conditional",
        appliesWhen: cycleUse,
        half: true,
      },
      {
        key: "capacityExhaustionThreshold",
        label: "Capacity threshold for exhaustion",
        type: "number",
        unit: "%",
        visibility: "public",
        requirement: "conditional",
        appliesWhen: (s) => s.category === "EV",
        note: "EV batteries only",
        half: true,
      },
    ],
  },
  {
    id: "materials",
    title: "Materials & safety",
    lede: "What the battery is made of and how to handle it safely. Detailed composition is restricted to repairers, recyclers and second-life operators.",
    fields: [
      { key: "criticalRawMaterials", label: "Critical raw materials", hint: "Above 0.1% by weight", type: "multiselect", options: CRMS, visibility: "public", requirement: "required" },
      { key: "hazardousSubstances", label: "Hazardous substances", hint: "As listed on the safety data sheet", type: "textarea", visibility: "public", requirement: "required" },
      {
        key: "detailedComposition",
        label: "Cathode, anode and electrolyte materials",
        type: "textarea",
        visibility: "legitimate",
        requirement: "required",
      },
      {
        key: "extinguishingAgent",
        label: "Extinguishing agent",
        type: "select",
        options: ["Water", "Foam", "CO₂", "Dry powder", "Class D powder", "Sand"],
        visibility: "public",
        requirement: "required",
        half: true,
      },
      { key: "renewableContentShare", label: "Renewable content share", type: "number", unit: "%", visibility: "public", requirement: "required", half: true },
      {
        key: "chemicalSymbol",
        label: "Cadmium / lead symbol",
        type: "select",
        options: ["Pb", "Cd", "None"],
        visibility: "public",
        requirement: "conditional",
        appliesWhen: (_s, v) => v.batteryChemistry === "Lead-acid",
        note: "Only if lead or cadmium is above the threshold",
        half: true,
      },
      {
        key: "recycledContent",
        label: "Recycled content (Ni, Co, Li, Pb)",
        type: "number",
        unit: "%",
        visibility: "public",
        requirement: "later",
        note: "Phased in after 2027",
        half: true,
      },
    ],
  },
  {
    id: "documents",
    title: "Documents",
    lede: "Declarations, manuals and test results. Each document gets the access level the regulation gives it.",
    fields: [
      { key: "euDeclarationOfConformity", label: "EU declaration of conformity", type: "file", visibility: "public", requirement: "required" },
      { key: "complianceTestReportResults", label: "Test reports proving compliance", type: "file", visibility: "authority", requirement: "required" },
      { key: "dismantlingInformation", label: "Dismantling manual", type: "file", visibility: "legitimate", requirement: "required" },
      { key: "safetyMeasures", label: "Safety measures", type: "file", visibility: "legitimate", requirement: "required" },
      { key: "sparePartReplacementDetails", label: "Spare parts and part numbers", hint: "Link or short description", type: "text", visibility: "legitimate", requirement: "required" },
      { key: "separateCollectionSymbol", label: "Separate collection symbol is on the label", type: "boolean", visibility: "public", requirement: "required" },
      {
        key: "endOfLifeInfo",
        label: "Collection, take-back and end-of-life information",
        type: "textarea",
        visibility: "public",
        requirement: "required",
      },
      {
        key: "carbonFootprint",
        label: "Carbon footprint per kWh",
        type: "number",
        unit: "kg CO₂e/kWh",
        visibility: "public",
        requirement: "later",
        note: "Not required on 18 Feb 2027",
      },
    ],
  },
];

export const ALL_FIELDS: Field[] = STEPS.flatMap((s) => s.fields);
export const FIELD_BY_KEY: Record<string, Field> = Object.fromEntries(ALL_FIELDS.map((f) => [f.key, f]));
export const STEP_OF_FIELD: Record<string, string> = Object.fromEntries(STEPS.flatMap((s) => s.fields.map((f) => [f.key, s.id])));

export const VISIBILITY_LABEL: Record<Visibility, string> = {
  public: "Public",
  legitimate: "Legitimate interest",
  authority: "Authorities only",
};

export const VISIBILITY_HELP: Record<Visibility, string> = {
  public: "Anyone who scans the QR code",
  legitimate: "Repairers, remanufacturers, second-life operators, recyclers and authorities",
  authority: "Notified bodies, market surveillance authorities and the European Commission",
};

export function isRequired(f: Field, s: Scope, v: Record<string, Value> = {}): boolean {
  if (f.requirement === "required") return true;
  if (f.requirement === "conditional") return f.appliesWhen ? f.appliesWhen(s, v) : false;
  return false;
}

export type Value = string | boolean | string[] | undefined;

export function isFilled(v: Value): boolean {
  if (v === undefined || v === null) return false;
  if (typeof v === "boolean") return v;
  if (Array.isArray(v)) return v.length > 0;
  return String(v).trim().length > 0;
}

export function requiredFields(s: Scope, v: Record<string, Value> = {}): Field[] {
  return ALL_FIELDS.filter((f) => isRequired(f, s, v));
}

export function readiness(s: Scope, values: Record<string, Value>) {
  const req = requiredFields(s, values);
  const missing = req.filter((f) => !isFilled(values[f.key]));
  const done = req.length - missing.length;
  return { total: req.length, done, missing, pct: req.length ? Math.round((done / req.length) * 100) : 0 };
}
