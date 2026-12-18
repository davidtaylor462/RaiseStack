/** PLACEHOLDER non-dilutive eligibility rules. Not operator-validated. */
export const NON_DILUTIVE = {
  rbf: { minMrr: 15_000, minGrossMarginPct: 50, maxMrrMultiple: 4 },
  ventureDebt: { minArr: 1_000_000, minRunwayMonths: 6, requiresInstitutionalEquity: true, maxArrFraction: 0.3 },
  arrFinancing: { minArr: 500_000, minNrr: 90, minGrossMarginPct: 60 },
} as const;
