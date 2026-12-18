import { CONSISTENCY_TOLERANCE } from "@/lib/heuristics/benchmarks";
import type { Metrics } from "@/lib/ai/schemas";

export interface Inconsistency { metric: string; deck: number; financials: number; note: string }

const PCT_KEYS = new Set(["gross_margin_pct", "mom_growth_pct", "nrr"]);

/** Flags metrics where the deck and the financial model disagree, plus internal ARR/MRR math. */
export function findInconsistencies(deck: Metrics, fin: Metrics): Inconsistency[] {
  const out: Inconsistency[] = [];
  for (const k of Object.keys(deck) as (keyof Metrics)[]) {
    const d = deck[k], f = fin[k];
    if (d == null || f == null) continue;
    const bad = PCT_KEYS.has(k)
      ? Math.abs(d - f) > CONSISTENCY_TOLERANCE.pctPoints
      : Math.abs(d - f) / Math.max(Math.abs(f), 1) > CONSISTENCY_TOLERANCE.relative;
    if (bad) out.push({ metric: k, deck: d, financials: f, note: `Deck says ${d}, financials show ${f}.` });
  }
  if (fin.arr != null && fin.mrr != null && fin.mrr > 0) {
    const gap = Math.abs(fin.arr - fin.mrr * 12) / (fin.mrr * 12);
    if (gap > CONSISTENCY_TOLERANCE.relative)
      out.push({ metric: "arr_vs_mrr", deck: fin.arr, financials: fin.mrr * 12, note: `ARR (${fin.arr}) does not equal MRR x 12 (${fin.mrr * 12}).` });
  }
  return out;
}
