"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

type Props = {
  children: React.ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  className?: string;
  disabled?: boolean;
};

/**
 * A submit button that asks first. It sits inside a <form>: the trigger opens a dialog and
 * "confirm" submits that form (server action included), "cancel" leaves everything untouched.
 */
export function ConfirmSubmit({ children, title, description, confirmLabel, variant = "primary", size, className, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // After "confirm" the server action runs for a moment: the trigger stays off meanwhile, or a second round of ask-and-confirm would run it twice.
  const { pending } = useFormStatus();

  return (
    <>
      <Button ref={trigger} type="button" variant={variant} size={size} className={className} disabled={disabled || pending} aria-busy={pending || undefined} onClick={() => setOpen(true)}>
        {children}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} label={title}>
        <div className="space-y-4 p-5">
          <h2 className="text-section font-semibold">{title}</h2>
          <p className="text-meta text-fg-muted">{description}</p>
          <div className="flex gap-2 pt-1">
            <Button type="button" variant="secondary" size="lg" onClick={() => setOpen(false)} className="flex-1">
              Cancel
            </Button>
            <Button
              type="button"
              variant={variant === "danger" ? "danger" : "primary"}
              size="lg"
              onClick={() => {
                setOpen(false);
                trigger.current?.closest("form")?.requestSubmit();
              }}
              className="flex-1"
            >
              {confirmLabel}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
