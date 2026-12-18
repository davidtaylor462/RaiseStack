import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
import { Button } from "@/components/ui/button";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("name, role").eq("id", user.id).single();

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-12 max-w-6xl items-center justify-between px-6">
          <Link href="/onboarding" className="font-serif text-lg font-semibold">RaiseStack</Link>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            {profile?.role === "admin" && <Link href="/admin" className="hover:text-foreground">Admin</Link>}
            {profile?.role === "investor" && <Link href="/investor" className="hover:text-foreground">Deal briefs</Link>}
            <span>{profile?.name || user.email} · {profile?.role}</span>
            <form action={signOut}><Button variant="ghost" size="sm">Sign out</Button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-6">{children}</main>
    </div>
  );
}
