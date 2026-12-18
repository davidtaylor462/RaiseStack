"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [["dashboard", "Dashboard"], ["memo", "IC Memo"], ["red-flags", "Red flags"], ["capital", "Capital stack"], ["matches", "Investors"], ["simulator", "Simulator"], ["intake", "Intake"]] as const;

export function CompanyTabs({ id }: { id: string }) {
  const path = usePathname();
  return (
    <nav className="no-print flex gap-1 border-b border-border">
      {TABS.map(([slug, label]) => {
        const href = `/company/${id}/${slug}`;
        return (
          <Link key={slug} href={href} className={cn(
            "-mb-px border-b-2 px-3 py-2 text-sm",
            path === href || path.startsWith(`${href}/`) ? "border-accent font-medium" : "border-transparent text-muted-foreground hover:text-foreground",
          )}>{label}</Link>
        );
      })}
    </nav>
  );
}
