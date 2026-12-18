/** PLACEHOLDER capital-stack assumptions (spec section 7). Not operator-validated. */
export const TARGET_RUNWAY_MONTHS = 24;

/** Illustrative annual return investors target; used only to put equity on the same axis as debt. */
export const EQUITY_COST_PCT = 25;

export const DEBT_DEFAULTS = { feePct: 1, ratePct: 12, termMonths: 36, warrantCoveragePct: 5 };
export const RBF_DEFAULTS = { multiple: 1.3, revSharePct: 8 };

/** Assumed round terms by stage when the founder has not set their own. */
export const TYPICAL_TERMS: Record<string, { instrument: "priced" | "safe"; valuation: number }> = {
  "Pre-seed": { instrument: "safe", valuation: 10_000_000 },
  Seed: { instrument: "priced", valuation: 16_000_000 },
  "Series A": { instrument: "priced", valuation: 45_000_000 },
  "Revenue-generating SMB": { instrument: "safe", valuation: 6_000_000 },
};
export const DEFAULT_TERMS = { instrument: "safe" as const, valuation: 10_000_000 };
