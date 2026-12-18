import { z } from "zod";

const n = z.number().nullable();

export const MetricsSchema = z.object({
  mrr: n, arr: n, mom_growth_pct: n, gross_margin_pct: n, monthly_burn: n,
  cash_balance: n, cac: n, ltv: n, payback_months: n, nrr: n,
});
export type Metrics = z.infer<typeof MetricsSchema>;
export const METRIC_KEYS = Object.keys(MetricsSchema.shape) as (keyof Metrics)[];

export const ExtractionSchema = z.object({
  metrics: MetricsSchema.describe("Latest-month figures computed from the financial model / P&L. null if not derivable."),
  deck_claims: MetricsSchema.describe("Figures the pitch deck states. null if the deck does not state it."),
  facts: z.object({
    problem: z.string().nullable(), solution: z.string().nullable(),
    market: z.string().nullable(), moat: z.string().nullable(),
    team: z.string().nullable(), traction_notes: z.string().nullable(),
    capital_ask: z.string().nullable(), use_of_funds: z.string().nullable(),
    customer_concentration_pct: n.describe("Largest customer's share of revenue, %"),
    founder_ownership_pct: n.describe("Combined founder ownership, % (from cap table)"),
    cap_table_notes: z.string().nullable(),
  }),
  normalized_table: z.array(z.object({
    period: z.string(), revenue: n, cogs: n, gross_profit: n, opex: n, net_burn: n, cash_end: n,
  })).describe("Standardized monthly summary, oldest first. Max 24 rows."),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

export const CATEGORIES = ["narrative", "financials", "traction", "data_room"] as const;
export const SEVERITIES = ["critical", "high", "medium", "low"] as const;
export type Category = (typeof CATEGORIES)[number];

export const RedFlagSchema = z.object({
  id: z.string(),
  severity: z.enum(SEVERITIES),
  category: z.enum(CATEGORIES),
  issue: z.string(),
  fix: z.string(),
});
export type RedFlag = z.infer<typeof RedFlagSchema>;

export const UnderwritingSchema = z.object({
  ic_memo_markdown: z.string().describe("Two-page IC memo in Markdown, using the required section headings."),
  narrative_score: z.number().min(0).max(100).describe("Score for narrative clarity, wedge and market logic."),
  red_flags: z.array(RedFlagSchema),
});
export type Underwriting = z.infer<typeof UnderwritingSchema>;

export interface ScoreBreakdown { narrative: number; financials: number; traction: number; data_room: number }

export const CapitalCommentarySchema = z.object({
  headline: z.string().describe("One sentence: the recommended capital mix and why."),
  rationale: z.string().describe("2-4 sentences tying the mix to burn, margin, growth and revenue predictability."),
  why_not: z.array(z.object({ option: z.string(), reason: z.string() })).describe("Why each non-recommended candidate was not chosen."),
  risks: z.array(z.string()).max(5),
  sequencing: z.array(z.string()).max(5).describe("Ordered next steps, e.g. what to raise first."),
});
export type CapitalCommentary = z.infer<typeof CapitalCommentarySchema>;

export const DebriefSchema = z.object({
  meeting_score: z.number().min(0).max(100).describe("How ready the founder is for a real meeting, judged on their actual answers."),
  verdict: z.string().describe("2-3 blunt sentences on how the meeting would have gone."),
  strengths: z.array(z.string()).max(4),
  weaknesses: z.array(z.object({
    topic: z.string(),
    what_happened: z.string().describe("What the founder said or dodged, referencing the transcript."),
    better_answer: z.string().describe("A stronger answer the founder could give, using only facts from the data room."),
  })).max(5),
  prep_next: z.array(z.string()).max(5).describe("Concrete things to prepare before the real meeting."),
});
export type Debrief = z.infer<typeof DebriefSchema>;

export const MatchRerankSchema = z.object({
  matches: z.array(z.object({
    provider_id: z.string(),
    thesis_fit: z.number().min(0).max(100).describe("How well the company fits this provider's stated thesis and portfolio."),
    rationale: z.string().max(280).describe("Exactly one sentence citing concrete thesis, check-size and conflict facts."),
  })),
});
