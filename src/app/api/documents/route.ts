import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { DOC_LIMITS } from "@/lib/constants";

const body = z.object({
  companyId: z.string().uuid(),
  type: z.enum(["deck", "financials", "cap_table"]),
  path: z.string().min(1).max(300),
  name: z.string().min(1).max(200),
});

// Registers a file the browser already uploaded to Storage. RLS guarantees the
// caller owns the company; we additionally pin the object path to their user/company.
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { companyId, type, path, name } = parsed.data;

  if (!path.startsWith(`${user.id}/${companyId}/`) || path.includes("..")) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (!(DOC_LIMITS[type].exts as readonly string[]).includes(ext)) {
    return NextResponse.json({ error: `Unsupported file type for ${DOC_LIMITS[type].label}` }, { status: 400 });
  }

  const { data: company } = await supabase.from("companies").select("id").eq("id", companyId).maybeSingle();
  if (!company) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data, error } = await supabase
    .from("documents")
    .insert({ company_id: companyId, type, file_url: path, file_name: name })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ id: data.id });
}
