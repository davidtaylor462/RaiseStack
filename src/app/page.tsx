import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 p-8">
      <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">RaiseStack</p>
      <h1 className="font-serif text-4xl font-semibold leading-tight">
        Get underwritten before you raise.
      </h1>
      <p className="max-w-xl text-lg text-muted-foreground">
        Turn your deck and financials into an institutional-grade investment memo, a blunt
        diligence audit, and a capital stack matched to your business.
      </p>
      <div className="flex gap-3">
        <Button asChild size="lg"><Link href="/signup">Start underwriting</Link></Button>
        <Button asChild size="lg" variant="outline"><Link href="/login">Sign in</Link></Button>
      </div>
    </main>
  );
}
