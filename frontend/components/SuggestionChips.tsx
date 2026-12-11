"use client";

// Suggestion chips — tap to add a value to a field (problem cases,
// observation, advice, treatment instructions). Already-added values
// can't be added twice; some groups are exclusive (only one pain score,
// one duration, one reps per row).

interface SuggestionChipsProps {
  label: string;
  suggestions: string[];
  /** Current text; chips already present in it are shown as added. */
  value: string;
  onChange: (next: string) => void;
  /** When set, chips in this group replace each other instead of adding. */
  exclusive?: boolean;
  /** Custom "add" text input placeholder. Empty = no custom input. */
  customPlaceholder?: string;
}

export default function SuggestionChips({
  label,
  suggestions,
  value,
  onChange,
  exclusive = false,
  customPlaceholder,
}: SuggestionChipsProps) {
  const lower = ` ${value.toLowerCase()} `;
  const isPresent = (s: string) => lower.includes(` ${s.toLowerCase()} `);

  const add = (suggestion: string) => {
    const trimmed = suggestion.trim();
    if (!trimmed) return;
    if (isPresent(trimmed)) return;
    if (exclusive) {
      // Replace any other chip from this group that is already present.
      const group = new Set(suggestions.map((s) => s.toLowerCase()));
      const kept = value
        .split(" · ")
        .map((p) => p.trim())
        .filter((p) => p && !group.has(p.toLowerCase()));
      onChange([...kept, trimmed].join(" · "));
      return;
    }
    onChange(value.trim() ? `${value.trim()} · ${trimmed}` : trimmed);
  };

  return (
    <div className="mt-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</span>
        {suggestions.map((s) => {
          const present = isPresent(s);
          return (
            <button
              key={s}
              type="button"
              disabled={present}
              onClick={() => add(s)}
              className={
                present
                  ? "rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:bg-teal-950/50 dark:hover:text-teal-300"
              }
            >
              {present ? `✓ ${s}` : `+ ${s}`}
            </button>
          );
        })}
      </div>
      {customPlaceholder ? (
        <CustomChipInput placeholder={customPlaceholder} onAdd={add} />
      ) : null}
    </div>
  );
}

function CustomChipInput({
  placeholder,
  onAdd,
}: {
  placeholder: string;
  onAdd: (value: string) => void;
}) {
  return (
    <form
      className="mt-1.5 flex gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        const input = e.currentTarget.querySelector("input");
        if (!input) return;
        onAdd(input.value);
        input.value = "";
      }}
    >
      <input
        type="text"
        placeholder={placeholder}
        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-teal-600 dark:focus:ring-teal-900/50"
      />
      <button
        type="submit"
        className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
      >
        Add
      </button>
    </form>
  );
}
