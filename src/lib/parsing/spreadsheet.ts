import Papa from "papaparse";
import readXlsxFile from "read-excel-file/node";

export type Cell = string | number | boolean | Date | null;
const MAX_ROWS = 300;
const MAX_COLS = 40;

function toText(rows: Cell[][]): string {
  return rows
    .slice(0, MAX_ROWS)
    .map((r) => r.slice(0, MAX_COLS).map((c) => (c == null ? "" : c instanceof Date ? c.toISOString().slice(0, 10) : String(c))).join(","))
    .join("\n");
}

export async function parseSpreadsheet(buf: ArrayBuffer, fileName: string): Promise<{ text: string; rows: number }> {
  const ext = fileName.split(".").pop()?.toLowerCase();
  if (ext === "csv") {
    const res = Papa.parse<string[]>(new TextDecoder().decode(buf), { skipEmptyLines: true });
    return { text: toText(res.data), rows: res.data.length };
  }
  if (ext === "xlsx") {
    const sheets = await readXlsxFile(Buffer.from(buf));
    const parts = sheets.slice(0, 5).map((s) => `## Sheet: ${s.sheet}\n${toText(s.data as Cell[][])}`);
    return { text: parts.join("\n\n"), rows: sheets.reduce((n, s) => n + s.data.length, 0) };
  }
  throw new Error(`Unsupported spreadsheet type: ${ext}`);
}
