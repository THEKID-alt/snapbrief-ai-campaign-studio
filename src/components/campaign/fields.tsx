import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";
import type { ReactNode } from "react";

/** Reusable, accessible form primitives shared across the wizard and settings. */

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  hint?: string | undefined;
  error?: string | undefined;
  required?: boolean | undefined;
  children: ReactNode;
  className?: string | undefined;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  id,
  value,
  onChange,
  placeholder,
  hint,
  error,
  required,
  className,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string | undefined;
  hint?: string | undefined;
  error?: string | undefined;
  required?: boolean | undefined;
  className?: string | undefined;
}) {
  return (
    <Field
      label={label}
      htmlFor={id}
      hint={hint}
      error={error}
      required={required}
      className={className}
    >
      <Input
        id={id}
        value={value}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

export function TextAreaField({
  label,
  id,
  value,
  onChange,
  placeholder,
  hint,
  error,
  required,
  rows = 4,
  className,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string | undefined;
  hint?: string | undefined;
  error?: string | undefined;
  required?: boolean | undefined;
  rows?: number | undefined;
  className?: string | undefined;
}) {
  return (
    <Field
      label={label}
      htmlFor={id}
      hint={hint}
      error={error}
      required={required}
      className={className}
    >
      <Textarea
        id={id}
        rows={rows}
        value={value}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

export function OptionGrid({
  options,
  value,
  onChange,
  columns = 3,
  descriptions,
}: {
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  columns?: number;
  descriptions?: Record<string, string>;
}) {
  return (
    <div
      role="radiogroup"
      className={cn(
        "grid gap-3",
        columns === 2
          ? "sm:grid-cols-2"
          : columns === 4
            ? "sm:grid-cols-2 lg:grid-cols-4"
            : "sm:grid-cols-2 lg:grid-cols-3",
      )}
    >
      {options.map((option) => {
        const selected = value === option;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option)}
            className={cn(
              "group relative rounded-xl border p-4 text-left transition-all",
              selected
                ? "border-primary bg-secondary shadow-card"
                : "border-border bg-card hover:border-ring hover:shadow-card",
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{option}</span>
              <span
                className={cn(
                  "flex size-5 items-center justify-center rounded-full border transition-colors",
                  selected ? "border-primary bg-primary text-primary-foreground" : "border-input",
                )}
              >
                {selected && <Check className="size-3" />}
              </span>
            </span>
            {descriptions?.[option] && (
              <span className="mt-1 block text-xs text-muted-foreground">
                {descriptions[option]}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
