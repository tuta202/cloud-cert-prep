"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/**
 * The submit button of a form whose action runs on the server. While the action runs it is off: a second click would run the action twice
 * (two sessions started, two reports closed). It must sit inside the <form>.
 */
export function SubmitButton({ pendingLabel, children, ...props }: React.ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" {...props} disabled={pending || props.disabled} aria-busy={pending || undefined}>
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
