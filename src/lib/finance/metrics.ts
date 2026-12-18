// Deterministic financial math. Claude interprets these numbers; it never computes them.
export interface RawMetrics {
  mrr?: number | null; arr?: number | null;
  monthly_burn?: number | null; cash_balance?: number | null;
  gross_margin_pct?: number | null;
}

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export function deriveMetrics(m: RawMetrics) {
  const mrr = finite(m.mrr) ? m.mrr : finite(m.arr) ? m.arr / 12 : null;
  const arr = finite(m.arr) ? m.arr : finite(m.mrr) ? m.mrr * 12 : null;
  const runway =
    finite(m.cash_balance) && finite(m.monthly_burn) && m.monthly_burn > 0
      ? Math.round((m.cash_balance / m.monthly_burn) * 10) / 10
      : null;
  return { mrr, arr, runway_months: runway };
}
