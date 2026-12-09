"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/** Off while the action runs: a second click would run it twice. Must sit inside the <form>. */
export function SubmitButton({ pendingLabel, children, ...props }: React.ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" {...props} disabled={pending || props.disabled} aria-busy={pending || undefined}>
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
