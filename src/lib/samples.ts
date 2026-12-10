import type { Category, Value } from "./fields";

/** Illustrative sample batteries (not real products), matching the FigJam board. */
export type SampleBattery = {
  id: string;
  name: string;
  category: Category;
  chemistry: string;
  energyKwh: number;
  massKg: number;
  voltage: string;
  usedIn: string;
  needsPassport: boolean;
  supplier: string;
  country: string;
  readiness: number;
};

export const SAMPLE_BATTERIES: SampleBattery[] = [
  { id: "B01", name: "Passenger car pack, long range", category: "EV", chemistry: "NMC", energyKwh: 77, massKg: 450, voltage: "~370 V", usedIn: "Electric cars", needsPassport: true, supplier: "Northbay Cells", country: "PL", readiness: 92 },
  { id: "B02", name: "Compact car pack", category: "EV", chemistry: "LFP", energyKwh: 60, massKg: 400, voltage: "~350 V", usedIn: "Electric cars", needsPassport: true, supplier: "Lumen Energy", country: "CN", readiness: 74 },
  { id: "B03", name: "Delivery van pack", category: "EV", chemistry: "NMC", energyKwh: 110, massKg: 700, voltage: "~400 V", usedIn: "Light commercial vans", needsPassport: true, supplier: "Volta Pack", country: "DE", readiness: 100 },
  { id: "B04", name: "Heavy truck pack", category: "EV", chemistry: "LFP", energyKwh: 400, massKg: 2500, voltage: "~650 V", usedIn: "E-trucks, buses", needsPassport: true, supplier: "Lumen Energy", country: "CN", readiness: 58 },
  { id: "B05", name: "E-bike battery 500 Wh", category: "LMT", chemistry: "NMC", energyKwh: 0.5, massKg: 2.7, voltage: "36 V", usedIn: "E-bikes", needsPassport: true, supplier: "Pedalion Power", country: "TW", readiness: 81 },
  { id: "B06", name: "E-scooter battery", category: "LMT", chemistry: "NMC", energyKwh: 0.6, massKg: 4, voltage: "48 V", usedIn: "E-scooters", needsPassport: true, supplier: "Pedalion Power", country: "TW", readiness: 66 },
  { id: "B07", name: "E-moped swappable battery", category: "LMT", chemistry: "NMC", energyKwh: 2, massKg: 10, voltage: "48–72 V", usedIn: "E-mopeds, swap stations", needsPassport: true, supplier: "Swapwise", country: "NL", readiness: 95 },
  { id: "B08", name: "Home storage unit 10 kWh", category: "Industrial", chemistry: "LFP", energyKwh: 10, massKg: 100, voltage: "~50 V", usedIn: "Home solar storage", needsPassport: true, supplier: "Sunfold Storage", country: "CN", readiness: 88 },
  { id: "B09", name: "Commercial storage rack", category: "Industrial", chemistry: "LFP", energyKwh: 100, massKg: 900, voltage: "~700 V", usedIn: "Shops, offices, EV chargers", needsPassport: true, supplier: "Sunfold Storage", country: "CN", readiness: 70 },
  { id: "B10", name: "Grid storage container", category: "Industrial", chemistry: "LFP", energyKwh: 3000, massKg: 25000, voltage: "~1,200 V", usedIn: "Utility and grid", needsPassport: true, supplier: "Gridline Systems", country: "ES", readiness: 49 },
  { id: "B11", name: "Forklift battery, classic", category: "Industrial", chemistry: "Lead-acid", energyKwh: 30, massKg: 1100, voltage: "48 V", usedIn: "Forklifts, warehouses", needsPassport: true, supplier: "Hebel Batterien", country: "DE", readiness: 63 },
  { id: "B12", name: "Forklift battery, lithium", category: "Industrial", chemistry: "LFP", energyKwh: 24, massKg: 350, voltage: "48 V", usedIn: "Forklifts, warehouses", needsPassport: true, supplier: "Hebel Batterien", country: "DE", readiness: 90 },
  { id: "B13", name: "Robot / AGV battery", category: "Industrial", chemistry: "NMC", energyKwh: 3, massKg: 25, voltage: "48 V", usedIn: "Warehouse robots, AGVs", needsPassport: true, supplier: "Mobius Robotics", country: "CZ", readiness: 77 },
  { id: "B14", name: "Portable power station", category: "Portable", chemistry: "LFP", energyKwh: 1.5, massKg: 17, voltage: "~25 V", usedIn: "Camping, backup power", needsPassport: false, supplier: "Campfire Volt", country: "CN", readiness: 0 },
  { id: "B15", name: "Car starter battery", category: "SLI", chemistry: "Lead-acid", energyKwh: 0.7, massKg: 18, voltage: "12 V", usedIn: "Starting combustion cars", needsPassport: false, supplier: "Hebel Batterien", country: "DE", readiness: 0 },
];

/**
 * What the mock "AI prefill" pulls from a datasheet for the demo battery (B05, e-bike).
 * Deliberately leaves gaps that a datasheet would not contain: operator ID, batch,
 * test reports, dismantling manual, safety measures, renewable content.
 */
export const SAMPLE_PREFILL: { values: Record<string, Value>; sources: Record<string, string> } = {
  values: {
    manufacturerName: "Pedalion Power Co., Ltd.",
    manufacturerAddress: "88 Jingke Road, Taichung 407, Taiwan",
    manufacturerContact: "compliance@pedalion.example",
    manufacturingPlace: "Taichung, Taiwan",
    manufacturingDate: "2026-11",
    modelIdentifier: "PP-36V-500",
    commercialWarrantyPeriod: "24",
    batteryChemistry: "NMC",
    ratedCapacity: "13.9",
    nominalVoltage: "36",
    minimalVoltage: "30",
    maximumVoltage: "42",
    originalPowerCapability: "750",
    powerLimit: "900",
    internalPackResistance: "85",
    idleTempMin: "-20",
    idleTempMax: "45",
    expectedLifetimeYears: "5",
    expectedLifetimeCycles: "1000",
    initialRoundTripEnergyEfficiency: "94",
    cycleLifeChargeCRate: "0.5",
    criticalRawMaterials: ["Lithium", "Cobalt", "Nickel", "Natural graphite"],
    hazardousSubstances: "Lithium hexafluorophosphate (electrolyte salt), cobalt compounds. See SDS section 3.",
    detailedComposition: "Cathode: NMC 811. Anode: graphite. Electrolyte: LiPF6 in EC/DMC.",
    extinguishingAgent: "Water",
    euDeclarationOfConformity: "PP-36V-500_DoC.pdf",
    sparePartReplacementDetails: "Housing PP-H36, BMS board PP-BMS2. Spare parts: service@pedalion.example",
    separateCollectionSymbol: true,
    endOfLifeInfo: "Return to any e-bike dealer or municipal collection point. Do not dispose of with household waste.",
  },
  sources: {
    manufacturerName: "Datasheet p.1",
    manufacturerAddress: "Datasheet p.4",
    manufacturerContact: "Datasheet p.4",
    manufacturingPlace: "Datasheet p.1",
    manufacturingDate: "Label photo",
    modelIdentifier: "Datasheet p.1",
    commercialWarrantyPeriod: "Datasheet p.3",
    batteryChemistry: "Datasheet p.1",
    ratedCapacity: "Datasheet p.2",
    nominalVoltage: "Datasheet p.2",
    minimalVoltage: "Datasheet p.2",
    maximumVoltage: "Datasheet p.2",
    originalPowerCapability: "Datasheet p.2",
    powerLimit: "Datasheet p.2",
    internalPackResistance: "Datasheet p.2",
    idleTempMin: "Datasheet p.3",
    idleTempMax: "Datasheet p.3",
    expectedLifetimeYears: "Datasheet p.3",
    expectedLifetimeCycles: "Datasheet p.3",
    initialRoundTripEnergyEfficiency: "Datasheet p.3",
    cycleLifeChargeCRate: "Datasheet p.3",
    criticalRawMaterials: "Safety data sheet p.2",
    hazardousSubstances: "Safety data sheet p.2",
    detailedComposition: "Safety data sheet p.3",
    extinguishingAgent: "Safety data sheet p.5",
    euDeclarationOfConformity: "Uploaded file",
    sparePartReplacementDetails: "Datasheet p.4",
    separateCollectionSymbol: "Label photo",
    endOfLifeInfo: "Datasheet p.4",
  },
};
