import { Card, CardBody, CardHeader } from "@/components/ui/card";
import type { ScoreBreakdown } from "@/lib/ai/schemas";

const LABELS: [keyof ScoreBreakdown, string][] = [
  ["narrative", "Narrative"], ["financials", "Financials"], ["traction", "Traction"], ["data_room", "Data room"],
];
const tone = (s: number) => (s >= 70 ? "bg-ok" : s >= 50 ? "bg-warn" : "bg-danger");

export function ScoreCard({ score, breakdown, version }: { score: number; breakdown: ScoreBreakdown; version: number }) {
  return (
    <Card>
      <CardHeader title="Capital readiness" description={`Report v${version}`} />
      <CardBody className="grid gap-6 sm:grid-cols-[10rem_1fr]">
        <div>
          <p className="num text-6xl font-medium leading-none">{score}</p>
          <p className="mt-1 text-xs text-muted-foreground">out of 100</p>
        </div>
        <div className="space-y-3">
          {LABELS.map(([k, label]) => (
            <div key={k}>
              <div className="mb-1 flex justify-between text-xs"><span>{label}</span><span className="num">{breakdown[k]}</span></div>
              <div className="h-1.5 bg-muted"><div className={`h-full ${tone(breakdown[k])}`} style={{ width: `${breakdown[k]}%` }} /></div>
            </div>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}
