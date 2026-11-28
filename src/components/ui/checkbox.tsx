import { IconCheck } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

type Props = Omit<React.ComponentProps<"input">, "type"> & { label: string };

/** Styled checkbox. The real input stays in the DOM (visually hidden) so forms and keyboards keep working. */
export function Checkbox({ label, className, ...props }: Props) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2.5 text-meta",
        className,
      )}
    >
      <span className="relative flex size-5 shrink-0">
        <input
          type="checkbox"
          className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-md border border-border bg-surface transition-colors checked:border-brand checked:bg-brand hover:border-fg-subtle focus-visible:outline-2 focus-visible:outline-offset-2"
          {...props}
        />
        <IconCheck className="pointer-events-none absolute inset-0 m-auto size-3.5 text-on-brand opacity-0 peer-checked:opacity-100" />
      </span>
      {label}
    </label>
  );
}
