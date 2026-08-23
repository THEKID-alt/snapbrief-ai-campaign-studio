import { Field } from "@/components/campaign/fields";
import { Textarea } from "@/components/ui/textarea";

/**
 * Comma/newline separated list editor used across intelligence, persona,
 * brief and brand-kit editors. Keeps arrays editable without extra chrome.
 */
export function ListEditor({
  label,
  id,
  value,
  onChange,
  hint,
  rows = 3,
}: {
  label: string;
  id: string;
  value: string[];
  onChange: (next: string[]) => void;
  hint?: string;
  rows?: number;
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint ?? "One per line."}>
      <Textarea
        id={id}
        rows={rows}
        value={value.join("\n")}
        onChange={(event) =>
          onChange(
            event.target.value
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean),
          )
        }
      />
    </Field>
  );
}

export function Bullets({ items }: { items: string[] }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">—</p>;
  return (
    <ul className="space-y-1 text-sm">
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
