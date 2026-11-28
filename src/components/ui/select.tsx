"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IconCheck, IconChevronDown } from "@/components/ui/icons";
import { inputClass } from "@/components/ui/input";
import { cn } from "@/lib/cn";

export type SelectOption = {
  value: string;
  label: string;
  /** muted text on the right, e.g. a count */ meta?: string;
  disabled?: boolean;
};

type Props = {
  name?: string;
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  "aria-label"?: string;
  className?: string;
};

/**
 * Styled replacement for the native <select>, whose open list is drawn by the OS and cannot be themed.
 * Follows the ARIA select-only combobox pattern (arrow keys, Home/End, Enter/Space, Esc, type-ahead).
 * Submits its value through a hidden input, so it works inside a plain <form action>.
 */
export function Select({
  name,
  options,
  value,
  defaultValue,
  onValueChange,
  className,
  "aria-label": ariaLabel,
}: Props) {
  const id = useId();
  const [inner, setInner] = useState(
    defaultValue ?? options.find((o) => !o.disabled)?.value ?? "",
  );
  const current = value ?? inner;
  const selected = options.find((o) => o.value === current);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });

  const enabled = (i: number) => !options[i]?.disabled;
  const step = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < options.length; i += dir)
      if (enabled(i)) return i;
    return from;
  };

  const show = () => {
    const rect = trigger.current?.getBoundingClientRect();
    setUp(
      !!rect &&
        window.innerHeight - rect.bottom <
          Math.min(options.length * 44 + 16, 320) &&
        rect.top > window.innerHeight - rect.bottom,
    );
    const i = options.findIndex((o) => o.value === current);
    setActive(i >= 0 ? i : step(-1, 1));
    setOpen(true);
  };

  const choose = (i: number) => {
    if (!enabled(i)) return;
    setInner(options[i].value);
    onValueChange?.(options[i].value);
    setOpen(false);
    trigger.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    if (open)
      list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((a) => step(a, 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((a) => step(a, -1));
        break;
      case "Home":
        e.preventDefault();
        setActive(step(-1, 1));
        break;
      case "End":
        e.preventDefault();
        setActive(step(options.length, -1));
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        choose(active);
        break;
      case "Escape":
        e.preventDefault();
        setOpen(false);
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
          const now = Date.now();
          typed.current.text =
            (now - typed.current.at < 600 ? typed.current.text : "") +
            e.key.toLowerCase();
          typed.current.at = now;
          const hit = options.findIndex(
            (o, i) =>
              enabled(i) &&
              o.label.toLowerCase().startsWith(typed.current.text),
          );
          if (hit >= 0) setActive(hit);
        }
    }
  };

  return (
    <div ref={root} className={cn("relative", className)}>
      {name && <input type="hidden" name={name} value={current} />}
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className={cn(
          inputClass,
          "flex items-center justify-between gap-2 pr-3 text-left",
          open && "border-brand",
        )}
      >
        <span className="truncate">{selected?.label ?? "Select…"}</span>
        <IconChevronDown
          className={cn(
            "size-4 shrink-0 text-fg-muted transition-transform duration-150",
            open && "rotate-180",
          )}
        />
      </button>

      {open && (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          className={cn(
            "absolute left-0 right-0 z-40 max-h-72 overflow-y-auto rounded-xl border border-border bg-surface p-1.5 shadow-xl shadow-slate-900/10 animate-fade-in",
            up ? "bottom-full mb-1.5" : "top-full mt-1.5",
          )}
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.value === current}
              aria-disabled={o.disabled || undefined}
              onPointerMove={() => enabled(i) && setActive(i)}
              onClick={() => choose(i)}
              className={cn(
                "flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 text-meta transition-colors",
                i === active && !o.disabled && "bg-surface-2",
                o.value === current && "font-semibold",
                o.disabled && "cursor-not-allowed text-fg-subtle opacity-60",
              )}
            >
              <span className="flex-1 truncate">{o.label}</span>
              {o.meta && (
                <span className="text-label tabular-nums text-fg-muted">
                  {o.meta}
                </span>
              )}
              <span className="flex size-4 shrink-0 items-center justify-center">
                {o.value === current && <IconCheck className="size-4" />}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
