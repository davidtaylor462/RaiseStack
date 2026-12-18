import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { usd } from "@/components/capital/format";

export interface Brief {
  company: { name: string; website: string | null; sector: string | null; business_model: string | null; stage: string | null; hq_country: string | null };
  readiness: { score: number; breakdown: Record<string, number> };
  metrics: Record<string, number | null>;
  capital_ask: { summary: string | null; equity: number; rbf: number; debt: number } | null;
  ic_memo_markdown: string;
  match: { fit_score: number | null; rationale: string | null };
}

const KPI: [string, string, "$" | "%" | ""][] = [
  ["ARR", "arr", "$"], ["MRR", "mrr", "$"], ["MoM growth", "mom_growth_pct", "%"], ["Gross margin", "gross_margin_pct", "%"],
  ["Net burn / mo", "monthly_burn", "$"], ["Cash", "cash_balance", "$"], ["Runway (mo)", "runway_months", ""], ["NRR", "nrr", "%"],
];

export function BriefView({ brief: b }: { brief: Brief }) {
  const v = (x: number | null | undefined, u: string) => (x == null ? "—" : u === "$" ? usd(x) : u === "%" ? `${Math.round(x * 10) / 10}%` : String(Math.round(x * 10) / 10));
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-muted-foreground">{[b.company.stage, b.company.sector, b.company.business_model, b.company.hq_country].filter(Boolean).join(" · ")}</p>
        <h1 className="font-serif text-2xl font-semibold">{b.company.name}</h1>
        {b.company.website && <p className="text-xs text-muted-foreground">{b.company.website}</p>}
      </div>
      <div className="grid gap-px border border-border bg-border sm:grid-cols-4">
        <div className="bg-card p-4"><p className="text-xs text-muted-foreground">Readiness</p><p className="num mt-1 text-3xl">{b.readiness.score}</p></div>
        {Object.entries(b.readiness.breakdown).map(([k, s]) => (
          <div key={k} className="bg-card p-4"><p className="text-xs capitalize text-muted-foreground">{k.replace("_", " ")}</p><p className="num mt-1 text-xl">{s}</p></div>
        )).slice(0, 3)}
      </div>
      <div className="grid grid-cols-2 gap-px border border-border bg-border sm:grid-cols-4">
        {KPI.map(([l, k, u]) => <div key={k} className="bg-card p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="num mt-1 text-lg">{v(b.metrics[k], u)}</p></div>)}
      </div>
      {b.capital_ask && (
        <p className="text-sm"><b>Capital ask:</b> {b.capital_ask.equity > 0 && <>equity <span className="num">{usd(b.capital_ask.equity)}</span> · </>}
          {b.capital_ask.rbf > 0 && <>RBF <span className="num">{usd(b.capital_ask.rbf)}</span> · </>}
          {b.capital_ask.debt > 0 && <>debt <span className="num">{usd(b.capital_ask.debt)}</span> · </>}{b.capital_ask.summary}</p>
      )}
      {b.match.rationale && <p className="rounded-sm border border-border bg-muted px-3 py-2 text-sm"><b>Why this match ({b.match.fit_score}/100):</b> {b.match.rationale}</p>}
      <div className="rounded-sm border border-border bg-card p-8"><div className="memo"><ReactMarkdown remarkPlugins={[remarkGfm]}>{b.ic_memo_markdown}</ReactMarkdown></div></div>
    </div>
  );
}
