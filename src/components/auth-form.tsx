"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { signInWithGoogle, type AuthState } from "@/app/(auth)/actions";

export function AuthForm({
  mode, action, next,
}: {
  mode: "login" | "signup";
  action: (s: AuthState, f: FormData) => Promise<AuthState>;
  next?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const isLogin = mode === "login";

  return (
    <div className="w-full max-w-sm space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold">
          {isLogin ? "Sign in to RaiseStack" : "Create your founder account"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Institutional-grade underwriting for your raise.
        </p>
      </div>

      <form action={signInWithGoogle}>
        <Button variant="outline" className="w-full" type="submit">Continue with Google</Button>
      </form>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" />
      </div>

      <form action={formAction} className="space-y-4">
        {next && <input type="hidden" name="next" value={next} />}
        {!isLogin && <Field label="Name"><Input name="name" required autoComplete="name" /></Field>}
        <Field label="Email"><Input name="email" type="email" required autoComplete="email" /></Field>
        <Field label="Password" hint={isLogin ? undefined : "At least 8 characters."}>
          <Input name="password" type="password" required autoComplete={isLogin ? "current-password" : "new-password"} />
        </Field>
        {state?.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
        {state?.notice && <p className="text-sm text-ok">{state.notice}</p>}
        <Button className="w-full" disabled={pending}>
          {pending ? "Working…" : isLogin ? "Sign in" : "Create account"}
        </Button>
      </form>

      <p className="text-sm text-muted-foreground">
        {isLogin ? "New founder? " : "Already have an account? "}
        <Link className="text-accent underline" href={isLogin ? "/signup" : "/login"}>
          {isLogin ? "Create an account" : "Sign in"}
        </Link>
      </p>
      {isLogin && (
        <p className="text-xs text-muted-foreground">Investor and admin access is by invitation.</p>
      )}
    </div>
  );
}
