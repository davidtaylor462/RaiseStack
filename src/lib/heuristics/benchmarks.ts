/**
 * PLACEHOLDER benchmarks, NOT validated by the operator.
 * Replace with your real stage/sector expectations (spec section 7).
 * The red-flag report surfaces `HEURISTICS_VALIDATED` so founders aren't misled.
 */
export const HEURISTICS_VALIDATED = false;

export type ModelClass = "saas" | "usage_ai" | "marketplace" | "services" | "hardware" | "other";

export function classifyModel(businessModel: string | null): ModelClass {
  const m = (businessModel ?? "").toLowerCase();
  if (m.includes("saas") || m.includes("subscription")) return "saas";
  if (m.includes("usage")) return "usage_ai";
  if (m.includes("marketplace")) return "marketplace";
  if (m.includes("service")) return "services";
  if (m.includes("hardware")) return "hardware";
  return "other";
}

/** Minimum acceptable gross margin (%) by model. */
export const GROSS_MARGIN_FLOOR: Record<ModelClass, number> = {
  saas: 70, usage_ai: 55, marketplace: 50, services: 35, hardware: 30, other: 50,
};

/** Target MoM growth (%) by stage. */
export const MOM_GROWTH_TARGET: Record<string, number> = {
  "Pre-seed": 15, Seed: 12, "Series A": 8, "Revenue-generating SMB": 3,
};

export const RUNWAY = { criticalMonths: 6, minToRaiseMonths: 12 };
export const UNIT_ECON = { minLtvCac: 3, maxPaybackMonths: 18, minNrr: 100 };
export const CONSISTENCY_TOLERANCE = { relative: 0.1, pctPoints: 5 };

export const SCORE_WEIGHTS = { narrative: 0.25, financials: 0.3, traction: 0.3, data_room: 0.15 };
/** Founders may request intros only above this readiness score (Phase 4). */
export const INTRO_MIN_READINESS = 70;
