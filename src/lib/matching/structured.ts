// Deterministic hard filters + structured fit score. The LLM only reranks what survives.
import type { Candidate } from "@/lib/finance/capital";

export type ProviderType = "vc" | "angel" | "rbf" | "venture_debt" | "grant";

export interface ProviderRow {
  id: string; firm_name: string; type: ProviderType; min_check: number; max_check: number;
  stages_json: string[]; sectors_json: string[]; geographies_json: string[];
  thesis_summary: string; portfolio_summary: string | null; is_network_verified: boolean; is_demo: boolean;
}
export interface CompanyFacts { stage: string | null; sector: string | null; hq_country: string | null }

/** Largest amount of each instrument across the candidate stacks; 0 means "not in any plausible stack". */
export function askByType(candidates: Candidate[]): Record<Exclude<ProviderType, "grant">, number> {
  const max = (f: (c: Candidate) => number) => Math.max(0, ...candidates.map(f));
  const equity = max((c) => c.input.equityAmount);
  return { vc: equity, angel: equity, rbf: max((c) => c.input.rbfAmount), venture_debt: max((c) => c.input.debtAmount) };
}

export interface StructuredResult {
  score: number; excluded: string | null; ask: number | null;
  parts: { check: number; stage: number; sector: number; geography: number; verified: number };
}

export function structuredScore(p: ProviderRow, c: CompanyFacts, asks: ReturnType<typeof askByType>): StructuredResult {
  const parts = { check: 0, stage: 0, sector: 0, geography: 0, verified: 0 };
  const out = (excluded: string, ask: number | null = null): StructuredResult => ({ score: 0, excluded, ask, parts });

  if (!c.stage || !p.stages_json.includes(c.stage)) return out("stage");
  parts.stage = 25;

  const ask = p.type === "grant" ? null : asks[p.type];
  if (ask !== null && ask <= 0) return out("instrument not in recommended stack", ask);
  if (ask === null) parts.check = 20;
  else if (ask >= p.min_check && ask <= p.max_check) parts.check = 30;
  else {
    const ratio = ask < p.min_check ? ask / p.min_check : p.max_check / ask;
    if (ratio < 0.25) return out("check size", ask);
    parts.check = ratio >= 0.5 ? 15 : 5;
  }

  if (c.sector && p.sectors_json.includes(c.sector)) parts.sector = 25;
  else if (p.sectors_json.includes("Generalist")) parts.sector = 15;
  else return out("sector", ask);

  const geos = p.geographies_json;
  parts.geography = geos.includes("Global") || (c.hq_country && geos.includes(c.hq_country)) ? 10 : c.hq_country ? 0 : 5;
  parts.verified = p.is_network_verified ? 10 : 0;

  const score = Object.values(parts).reduce((a, b) => a + b, 0);
  return { score, excluded: null, ask, parts };
}

export const SHORTLIST_SIZE = 8;
export const MIN_STRUCTURED = 45;

export function shortlist(providers: ProviderRow[], c: CompanyFacts, asks: ReturnType<typeof askByType>) {
  return providers
    .map((p) => ({ p, s: structuredScore(p, c, asks) }))
    .filter((x) => !x.s.excluded && x.s.score >= MIN_STRUCTURED)
    .sort((a, b) => b.s.score - a.s.score)
    .slice(0, SHORTLIST_SIZE);
}
