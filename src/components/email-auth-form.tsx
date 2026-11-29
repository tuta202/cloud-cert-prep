"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { IconEye, IconEyeOff } from "@/components/ui/icons";
import { Field, Input } from "@/components/ui/input";
import { MIN_PASSWORD, authErrorMessage, confirmError, emailError, normalizeEmail, passwordError, type Mode } from "@/lib/auth-validation";

type FieldName = "email" | "password" | "confirm";

function FieldError({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <span id={id} className="block text-label text-danger-fg">
      {message}
    </span>
  );
}

export function EmailAuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const problems: Record<FieldName, string | null> = {
    email: emailError(email),
    password: passwordError(password, mode),
    confirm: mode === "signup" ? confirmError(password, confirm) : null,
  };
  // A message shows once the person has left the field (or tried to submit), never while they are still typing the first time.
  const shown = (f: FieldName) => (touched[f] || submitted ? problems[f] : null);
  const touch = (f: FieldName) => setTouched((t) => (t[f] ? t : { ...t, [f]: true }));
  const aria = (f: FieldName) => ({ "aria-invalid": shown(f) ? true : undefined, "aria-describedby": shown(f) ? `${f}-error` : undefined });

  function switchMode() {
    setMode(mode === "signin" ? "signup" : "signin");
    setConfirm("");
    setTouched({});
    setSubmitted(false);
    setError(null);
    setNotice(null);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setError(null);
    setNotice(null);
    const firstBad = (["email", "password", "confirm"] as FieldName[]).find((f) => problems[f]);
    if (firstBad) {
      ({ email: emailRef, password: passwordRef, confirm: confirmRef })[firstBad].current?.focus();
      return;
    }

    setBusy(true);
    const supabase = createClient();
    const address = normalizeEmail(email);

    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email: address, password });
      if (error) {
        setError(authErrorMessage(error));
        setPassword("");
        setBusy(false);
        passwordRef.current?.focus();
        return;
      }
      router.replace("/dashboard");
      router.refresh();
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email: address,
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setError(authErrorMessage(error));
      setBusy(false);
      return;
    }
    if (data.session) {
      router.replace("/dashboard");
      router.refresh();
      return;
    }
    // Email confirmation is enabled: no session until the link in the email is opened.
    setNotice("Check your inbox and click the confirmation link, then sign in.");
    setMode("signin");
    setPassword("");
    setConfirm("");
    setTouched({});
    setSubmitted(false);
    setBusy(false);
  }

  const passwordType = showPassword ? "text" : "password";

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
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
          {...aria("email")}
        />
        <FieldError id="email-error" message={shown("email")} />
      </Field>

      <Field label="Password" hint={mode === "signup" && !shown("password") ? `At least ${MIN_PASSWORD} characters.` : undefined}>
        <div className="relative">
          <Input
            ref={passwordRef}
            type={passwordType}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => touch("password")}
            className="pr-11"
            {...aria("password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
          >
            {showPassword ? <IconEyeOff className="size-4" /> : <IconEye className="size-4" />}
          </button>
        </div>
        <FieldError id="password-error" message={shown("password")} />
      </Field>

      {mode === "signup" && (
        <Field label="Confirm password">
          <Input
            ref={confirmRef}
            type={passwordType}
            autoComplete="new-password"
            maxLength={128}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            onBlur={() => touch("confirm")}
            {...aria("confirm")}
          />
          <FieldError id="confirm-error" message={shown("confirm")} />
        </Field>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-success-subtle px-3 py-2 text-meta text-success-fg">
          {notice}
        </p>
      )}

      <Button size="lg" disabled={busy} className="w-full">
        {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
      </Button>

      <button type="button" onClick={switchMode} className="w-full text-center text-meta text-fg-muted transition-colors hover:text-fg">
        {mode === "signin" ? (
          <>
            New here? <span className="font-medium text-brand-fg">Create an account</span>
          </>
        ) : (
          <>
            Already have an account? <span className="font-medium text-brand-fg">Sign in</span>
          </>
        )}
      </button>
    </form>
  );
}
