// Hand-maintained row types. supabase/migrations is the source of truth.
export type UserRole = "founder" | "investor" | "admin";
export type DocumentType = "deck" | "financials" | "cap_table";

export interface Profile {
  id: string; email: string; name: string | null; role: UserRole;
  linkedin_url: string | null; created_at: string;
}
export interface Company {
  id: string; founder_id: string; name: string; website: string | null;
  sector: string | null; business_model: string | null; stage: string | null;
  readiness_score: number | null; founder_ownership_pct: number | null; hq_country: string | null; created_at: string;
}
export interface DocumentRow {
  id: string; company_id: string; type: DocumentType; file_url: string;
  file_name: string | null; status: "pending" | "parsed" | "failed"; uploaded_at: string;
}
export interface FinancialSnapshot {
  id: string; company_id: string; source: "extracted" | "manual";
  arr: number | null; mrr: number | null; mom_growth_pct: number | null;
  gross_margin_pct: number | null; monthly_burn: number | null; cash_balance: number | null;
  runway_months: number | null; cac: number | null; ltv: number | null;
  payback_months: number | null; nrr: number | null; created_at: string;
}
