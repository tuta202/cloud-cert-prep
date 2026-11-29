"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { IconEye, IconEyeOff } from "@/components/ui/icons";
import { Field, Input } from "@/components/ui/input";
import { authErrorMessage, emailError, normalizeEmail, passwordError } from "@/lib/auth-validation";

type FieldName = "email" | "password";

function FieldError({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <span id={id} className="block text-label text-danger-fg">
      {message}
    </span>
  );
}

/** Email + password sign-in. There is no sign-up here: an administrator creates the accounts. */
export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const problems: Record<FieldName, string | null> = {
    email: emailError(email),
    password: passwordError(password, "signin"),
  };
  // A message shows once the person has left the field (or tried to submit), never while they are still typing the first time.
  const shown = (f: FieldName) => (touched[f] || submitted ? problems[f] : null);
  const touch = (f: FieldName) => setTouched((t) => (t[f] ? t : { ...t, [f]: true }));
  const aria = (f: FieldName) => ({ "aria-invalid": shown(f) ? true : undefined, "aria-describedby": shown(f) ? `${f}-error` : undefined });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setError(null);
    const firstBad = (["email", "password"] as FieldName[]).find((f) => problems[f]);
    if (firstBad) {
      ({ email: emailRef, password: passwordRef })[firstBad].current?.focus();
      return;
    }

    setBusy(true);
    const { error } = await createClient().auth.signInWithPassword({ email: normalizeEmail(email), password });
    if (error) {
      setError(authErrorMessage(error));
      setPassword("");
      setBusy(false);
      passwordRef.current?.focus();
      return;
    }
    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <Field label="Email">
        <Input
          ref={emailRef}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => touch("email")}
          className="h-11"
          {...aria("email")}
        />
        <FieldError id="email-error" message={shown("email")} />
      </Field>

      <Field label="Password">
        <div className="relative">
          <Input
            ref={passwordRef}
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => touch("password")}
            className="h-11 pr-11"
            {...aria("password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
          >
            {showPassword ? <IconEyeOff className="size-4" /> : <IconEye className="size-4" />}
          </button>
        </div>
        <FieldError id="password-error" message={shown("password")} />
      </Field>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          {error}
        </p>
      )}

      <Button size="lg" disabled={busy} className="w-full">
        {busy ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
