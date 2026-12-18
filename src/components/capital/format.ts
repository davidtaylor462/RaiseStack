export const usd = (v: number) =>
  Math.abs(v) >= 1_000_000 ? `$${(v / 1_000_000).toFixed(2)}M` : Math.abs(v) >= 1_000 ? `$${Math.round(v / 1_000).toLocaleString()}k` : `$${Math.round(v)}`;
export const pct = (v: number | null, d = 1) => (v == null ? "n/a" : `${v.toFixed(d)}%`);
