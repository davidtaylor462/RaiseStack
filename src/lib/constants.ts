export const SECTORS = ["B2B SaaS", "Fintech", "AI / ML", "Healthtech", "Marketplace", "Consumer", "Climate", "Other"];
export const BUSINESS_MODELS = ["SaaS subscription", "Usage-based", "Marketplace / take rate", "Transactional", "Tech-enabled services", "Hardware", "Other"];
export const COUNTRIES = ["US", "Canada", "UK", "EU", "Other"];
export const STAGES = ["Pre-seed", "Seed", "Series A", "Revenue-generating SMB"];

export const DOC_LIMITS = {
  deck: { label: "Pitch deck", accept: ".pdf", exts: ["pdf"], maxMB: 25 },
  financials: { label: "Financial model / P&L", accept: ".csv,.xlsx", exts: ["csv", "xlsx"], maxMB: 25 },
  cap_table: { label: "Cap table summary", accept: ".csv,.xlsx,.pdf", exts: ["csv", "xlsx", "pdf"], maxMB: 25 },
} as const;
