/** PLACEHOLDER non-dilutive eligibility rules (used by Phase 3). Not operator-validated. */
export const NON_DILUTIVE = {
  rbf: { minMrr: 15_000, minGrossMarginPct: 50, minMonthsOfRevenue: 6 },
  ventureDebt: { minArr: 1_000_000, minRunwayMonths: 6, requiresInstitutionalEquity: true },
  arrFinancing: { minArr: 500_000, minNrr: 90, minGrossMarginPct: 60 },
} as const;
