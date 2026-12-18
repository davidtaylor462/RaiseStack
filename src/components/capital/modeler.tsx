"use client";

import { useMemo, useState } from "react";
import {
  Line, LineChart, Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer, Legend, Cell,
} from "recharts";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { evaluate, emptyScenario, type Profile, type ScenarioInput, type Eligibility } from "@/lib/finance/capital";
import { TARGET_RUNWAY_MONTHS } from "@/lib/heuristics/capital";
import { usd, pct } from "./format";

const INK = "#1f3a5f", OCHRE = "#b7791f", GREY = "#8a8f98", RED = "#a4262c";

function Slider({ label, value, min, max, step, onChange, display, note }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; display: string; note?: string;
}) {
  return (
    <label className="block">
      <div className="flex justify-between text-xs"><span className="uppercase tracking-wide text-muted-foreground">{label}</span><span className="num">{display}</span></div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
      {note && <span className="block text-xs text-warn">{note}</span>}
    </label>
  );
}

interface Props {
  profile: Profile;
  eligibility: { rbf: Eligibility; debt: Eligibility };
  initial: ScenarioInput;
  presets: { key: string; label: string; input: ScenarioInput }[];
  need: number;
  ownershipAssumed: boolean;
}

export function Modeler({ profile: p0, eligibility, initial, presets, need, ownershipAssumed }: Props) {
  const [ownership, setOwnership] = useState(p0.founderOwnershipPct);
  const [s, setS] = useState<ScenarioInput>(initial);
  const set = <K extends keyof ScenarioInput>(k: K, v: ScenarioInput[K]) => setS((x) => ({ ...x, [k]: v }));
  const profile = useMemo(() => ({ ...p0, founderOwnershipPct: ownership }), [p0, ownership]);

  const cur = useMemo(() => evaluate(profile, s), [profile, s]);
  const equityOnly = useMemo(() => evaluate(profile, { ...emptyScenario(s), instrument: s.instrument, valuation: s.valuation, equityAmount: s.equityAmount }), [profile, s]);
  const nonDil = useMemo(() => evaluate(profile, { ...s, equityAmount: 0 }), [profile, s]);

  const eqMax = Math.max(1_000_000, Math.ceil((need * 3) / 500_000) * 500_000);
  const rbfMax = Math.max(100_000, Math.ceil(eligibility.rbf.maxAmount * 1.5 / 50_000) * 50_000);
  const debtMax = Math.max(500_000, Math.ceil(eligibility.debt.maxAmount * 1.5 / 50_000) * 50_000);
  const rbfOver = s.rbfAmount > 0 && (!eligibility.rbf.eligible || s.rbfAmount > eligibility.rbf.maxAmount);
  const debtNote =
    s.debtAmount <= 0 ? undefined
    : s.equityAmount === 0 ? "Lenders typically need a recent institutional equity round."
    : !eligibility.debt.eligible ? `Likely ineligible: ${eligibility.debt.reasons.join("; ")}`
    : s.debtAmount > eligibility.debt.maxAmount ? `Above indicative max ${usd(eligibility.debt.maxAmount)}` : undefined;

  const compare = [
    { name: "Equity only", own: equityOnly.founderOwnershipAfter, runway: equityOnly.runwayMonths },
    { name: "Non-dilutive only", own: nonDil.founderOwnershipAfter, runway: nonDil.runwayMonths },
    { name: "Your mix", own: cur.founderOwnershipAfter, runway: cur.runwayMonths },
  ];
  const fmtRunway = (m: number, capped: boolean) => (capped ? `${m}+ mo` : `${m} mo`);

  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
      <Card className="h-fit">
        <CardHeader title="Scenario" description={`24-month capital need at current burn: ${usd(need)}`} />
        <CardBody className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {presets.map((x) => <Button key={x.key} size="sm" variant="outline" onClick={() => setS(x.input)}>{x.label}</Button>)}
          </div>

          <Field label="Founder ownership today (%)" hint={ownershipAssumed ? "Assumed. Enter your real figure." : undefined}>
            <Input type="number" min={1} max={100} value={ownership} onChange={(e) => setOwnership(Math.min(100, Math.max(1, Number(e.target.value) || 1)))} className="num" />
          </Field>

          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">Equity</legend>
            <Field label="Instrument">
              <Select value={s.instrument} onChange={(e) => set("instrument", e.target.value as "priced" | "safe")}>
                <option value="priced">Priced round (pre-money)</option><option value="safe">SAFE (post-money cap)</option>
              </Select>
            </Field>
            <Slider label="Raise" value={s.equityAmount} min={0} max={eqMax} step={50_000} onChange={(v) => set("equityAmount", v)} display={usd(s.equityAmount)} />
            <Slider label={s.instrument === "priced" ? "Pre-money" : "Valuation cap"} value={s.valuation} min={1_000_000} max={100_000_000} step={500_000} onChange={(v) => set("valuation", v)} display={usd(s.valuation)} />
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">Revenue-based financing</legend>
            <Slider label="Advance" value={s.rbfAmount} min={0} max={rbfMax} step={10_000} onChange={(v) => set("rbfAmount", v)} display={usd(s.rbfAmount)}
              note={rbfOver ? (eligibility.rbf.eligible ? `Above indicative max ${usd(eligibility.rbf.maxAmount)}` : `Likely ineligible: ${eligibility.rbf.reasons.join("; ")}`) : undefined} />
            <Slider label="Repayment multiple" value={s.rbfMultiple} min={1.1} max={1.8} step={0.05} onChange={(v) => set("rbfMultiple", v)} display={`${s.rbfMultiple.toFixed(2)}x`} />
            <Slider label="Revenue share" value={s.rbfRevSharePct} min={2} max={20} step={0.5} onChange={(v) => set("rbfRevSharePct", v)} display={`${s.rbfRevSharePct}%`} />
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">Venture debt</legend>
            <Slider label="Loan" value={s.debtAmount} min={0} max={debtMax} step={50_000} onChange={(v) => set("debtAmount", v)} display={usd(s.debtAmount)}
              note={debtNote} />
            <Slider label="Interest rate" value={s.debtRatePct} min={6} max={20} step={0.5} onChange={(v) => set("debtRatePct", v)} display={`${s.debtRatePct}%`} />
            <Slider label="Term" value={s.debtTermMonths} min={12} max={48} step={6} onChange={(v) => set("debtTermMonths", v)} display={`${s.debtTermMonths} mo`} />
            <Slider label="Warrant coverage" value={s.debtWarrantPct} min={0} max={20} step={1} onChange={(v) => set("debtWarrantPct", v)} display={`${s.debtWarrantPct}%`} />
          </fieldset>
        </CardBody>
      </Card>

      <div className="space-y-6">
        <Card>
          <CardHeader title="Outcome" description="Deterministic model. Illustrative terms, not offers." />
          <CardBody className="grid grid-cols-2 gap-px bg-border p-0 sm:grid-cols-4">
            {[
              ["Founder ownership", `${cur.founderOwnershipAfter.toFixed(1)}%`, `from ${ownership}%`],
              ["Dilution", pct(cur.equityDilutionPct + cur.warrantDilutionPct, 1), cur.warrantDilutionPct > 0 ? `incl. ${pct(cur.warrantDilutionPct, 2)} warrants` : "equity only"],
              ["Runway", fmtRunway(cur.runwayMonths, cur.runwayCapped), `was ${cur.baselineRunwayMonths} mo`],
              ["Blended cost", pct(cur.blendedCostPct), "equity at illustrative 25%"],
            ].map(([l, v, sub]) => (
              <div key={l} className="bg-card p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="num mt-1 text-xl">{v}</p><p className="text-xs text-muted-foreground">{sub}</p></div>
            ))}
          </CardBody>
          <CardBody className="grid gap-x-8 gap-y-1 border-t border-border text-sm sm:grid-cols-2">
            <p>Net proceeds: <span className="num">{usd(cur.netProceeds)}</span></p>
            <p>Peak monthly debt service: <span className="num">{usd(cur.peakMonthlyServicing)}</span></p>
            {s.rbfAmount > 0 && <p>RBF effective APR: <span className="num">{pct(cur.rbfAprPct)}</span>{cur.rbfMonthsToRepay ? ` · repaid in ${cur.rbfMonthsToRepay} mo` : ""}</p>}
            {s.debtAmount > 0 && <p>Venture debt effective APR: <span className="num">{pct(cur.debtAprPct)}</span> (incl. fee)</p>}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Cash runway" description={`Net burn held constant; revenue share and debt service paid on top. Target: ${TARGET_RUNWAY_MONTHS} months.`} />
          <CardBody>
            <div role="img" aria-label="Line chart of projected cash balance over 36 months, with and without the scenario" className="h-72">
              <ResponsiveContainer>
                <LineChart data={cur.series} margin={{ left: 8, right: 8, top: 8 }}>
                  <CartesianGrid stroke="#d9d6cf" vertical={false} />
                  <XAxis dataKey="month" tickFormatter={(m) => `${m}`} label={{ value: "Months", position: "insideBottom", offset: -2, fontSize: 11 }} fontSize={11} />
                  <YAxis tickFormatter={usd} fontSize={11} width={60} />
                  <Tooltip formatter={(v) => usd(Number(v))} labelFormatter={(m) => `Month ${m}`} />
                  <Legend verticalAlign="top" height={24} />
                  <ReferenceLine y={0} stroke={RED} strokeDasharray="4 3" />
                  <ReferenceLine x={TARGET_RUNWAY_MONTHS} stroke={GREY} strokeDasharray="2 3" />
                  <Line type="monotone" dataKey="baseline" name="No raise" stroke={GREY} dot={false} strokeWidth={2} />
                  <Line type="monotone" dataKey="scenario" name="With scenario" stroke={INK} dot={false} strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardBody>
        </Card>

        <div className="grid gap-6 sm:grid-cols-2">
          {([
            ["Founder ownership after (%)", "own", (v: number) => `${v.toFixed(1)}%`, 100],
            ["Runway (months, 36 max)", "runway", (v: number) => `${v} mo`, HORIZON_MAX],
          ] as const).map(([title, key, f, max]) => (
            <Card key={key}>
              <CardHeader title={title} />
              <CardBody>
                <div role="img" aria-label={title} className="h-56">
                  <ResponsiveContainer>
                    <BarChart data={compare} margin={{ top: 16, left: -8 }}>
                      <CartesianGrid stroke="#d9d6cf" vertical={false} />
                      <XAxis dataKey="name" fontSize={11} interval={0} />
                      <YAxis domain={[0, max]} fontSize={11} />
                      <Tooltip formatter={(v) => f(Number(v))} />
                      <Bar dataKey={key} label={{ position: "top", fontSize: 11, formatter: (v: unknown) => f(Number(v)) }}>
                        {compare.map((c, i) => <Cell key={c.name} fill={i === 2 ? INK : OCHRE} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

const HORIZON_MAX = 36;
