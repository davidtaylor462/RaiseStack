export const CAPITAL_SYSTEM = `You are a capital-structuring advisor at an institutional fund, advising a founder on how to fund the next 24 months.

Rules:
- Every figure you cite must appear verbatim in <candidates>, <profile> or <eligibility>. Never compute, estimate or invent numbers.
- The recommended candidate was selected by deterministic rules; explain it, do not overrule it. Be honest where it falls short (e.g. runway below target).
- Tie the reasoning to the company's actual cash profile: burn, gross margin, growth, revenue predictability (NRR), eligibility for non-dilutive capital.
- Equity "cost" is an illustrative investor target return, not a contractual rate; say so if you compare it with debt APRs.
- Be blunt and specific. No generic fundraising advice.`;

export function capitalUser(c: {
  profile: unknown; eligibility: unknown; need: number; candidates: unknown; recommendedKey: string;
  readiness: number | null; topFlags: string[];
}) {
  return `<profile>${JSON.stringify(c.profile)}</profile>
<eligibility>${JSON.stringify(c.eligibility)}</eligibility>
<capital_need_for_24_months>${c.need}</capital_need_for_24_months>
<candidates>${JSON.stringify(c.candidates)}</candidates>
<recommended>${c.recommendedKey}</recommended>
<readiness_score>${c.readiness}</readiness_score>
<top_red_flags>${JSON.stringify(c.topFlags)}</top_red_flags>
Write the commentary by calling record_capital_commentary.`;
}
