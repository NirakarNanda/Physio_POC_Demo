"use client";

// Shared PT Report editor fields — used by the PT Report dialog AND
// embedded in the Add/Edit Patient form, so the checklists and suggestion
// chips exist exactly once.
//
// Controlled by PatientReportValues: a ticked treatment is an entry in the
// array (instructions may still be blank), custom exercises are the
// exerciseTherapy entries that aren't presets (blank rows are kept while
// editing and cleaned out on save).

import type { TreatmentEntry } from "@/lib/api";
import {
  ELECTROTHERAPY_TREATMENTS,
  EXERCISE_THERAPY_TREATMENTS,
  type PatientReportValues,
} from "@/lib/report";
import SuggestionChips from "./SuggestionChips";

/* Suggestion chips: common wording, tap instead of typing. */
const OBSERVATION_SUGGESTIONS = [
  "Tenderness present",
  "Swelling present",
  "No swelling",
  "ROM restricted",
  "Muscle weakness",
  "Muscle spasm",
  "Stiffness present",
  "Gait abnormal",
  "Posture abnormal",
  "Numbness / tingling",
] as const;
const PAIN_SCORE_SUGGESTIONS = ["Pain 3/10", "Pain 5/10", "Pain 7/10"] as const;
const ADVICE_SUGGESTIONS = [
  "Icing after therapy",
  "Hot pack",
  "Rest",
  "Avoid heavy lifting",
  "Avoid prolonged sitting",
  "Home exercises daily",
  "Posture correction",
  "Drink plenty of water",
  "Wear knee support / belt",
  "Come for next session",
] as const;
const ELECTRO_INSTRUCTION_SUGGESTIONS = ["5 min", "8 min", "10 min", "15 min", "20 min"] as const;
const EXERCISE_REP_SUGGESTIONS = ["3 sets × 10 reps", "3 sets × 15 reps", "Hold 5 sec"] as const;
const EXERCISE_EXTRA_SUGGESTIONS = ["Twice daily", "Pain-free range"] as const;
const CUSTOM_EXERCISE_SUGGESTIONS = [
  "SLR",
  "Static Quads",
  "Dynamic Quads",
  "Heel Slides",
  "Quadriceps Sets",
  "CPM",
  "Gait Training",
  "Cycling",
  "Hamstring Stretch",
  "Calf Stretch",
] as const;

type Selection = Record<string, string>; // treatment -> instructions (present = ticked)

function toSelection(entries: TreatmentEntry[], presets: readonly string[]): Selection {
  const selection: Selection = {};
  for (const entry of entries) {
    if (presets.includes(entry.treatment)) selection[entry.treatment] = entry.instructions;
  }
  return selection;
}

function fromSelection(selection: Selection, presets: readonly string[]): TreatmentEntry[] {
  return presets
    .filter((treatment) => treatment in selection)
    .map((treatment) => ({ treatment, instructions: selection[treatment] }));
}

const inputCls =
  "w-full rounded-xl border border-white/60 bg-white/55 px-3.5 py-2.5 text-sm text-ink backdrop-blur-md placeholder:text-ink/35 outline-none transition-all focus:border-ink/40 focus:bg-white/85 focus:ring-4 focus:ring-ink/5 dark:border-white/10 dark:bg-white/[0.06] dark:text-[#edf7f5] dark:placeholder:text-white/30 dark:focus:border-white/40 dark:focus:bg-white/[0.09] dark:focus:ring-white/5";
const labelCls =
  "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/50 dark:text-white/45";
const sectionCls =
  "text-[10px] font-semibold uppercase tracking-[0.22em] text-ink/50 dark:text-white/45";

/** Duration / reps chips under a treatment instructions input. */
function InstructionChips({
  kind,
  value,
  onChange,
}: {
  kind: "electro" | "exercise";
  value: string;
  onChange: (next: string) => void;
}) {
  if (kind === "electro") {
    return (
      <SuggestionChips
        label="Duration"
        suggestions={[...ELECTRO_INSTRUCTION_SUGGESTIONS]}
        value={value}
        onChange={onChange}
        exclusive
      />
    );
  }
  return (
    <div className="space-y-1">
      <SuggestionChips
        label="Sets & reps"
        suggestions={[...EXERCISE_REP_SUGGESTIONS]}
        value={value}
        onChange={onChange}
        exclusive
      />
      <SuggestionChips
        label="Also"
        suggestions={[...EXERCISE_EXTRA_SUGGESTIONS]}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}

function TreatmentChecklist({
  title,
  presets,
  selection,
  onChange,
  idPrefix,
  instructionKind,
  compact,
}: {
  title: string;
  presets: readonly string[];
  selection: Selection;
  onChange: (next: Selection) => void;
  idPrefix: string;
  instructionKind: "electro" | "exercise";
  compact: boolean;
}) {
  return (
    <fieldset>
      <legend className={sectionCls}>{title}</legend>
      <div className={`mt-2 grid gap-2 ${compact ? "" : "sm:grid-cols-2"}`}>
        {presets.map((treatment) => {
          const checked = treatment in selection;
          const id = `${idPrefix}-${treatment.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;
          return (
            <div
              key={treatment}
              className={`rounded-xl border p-3 transition-colors ${
                checked
                  ? "border-teal-500/50 bg-teal-50/60 dark:border-teal-400/40 dark:bg-teal-950/40"
                  : "border-ink/10 bg-white/40 dark:border-white/10 dark:bg-white/[0.03]"
              }`}
            >
              <label htmlFor={id} className="flex cursor-pointer items-center gap-2.5">
                <input
                  id={id}
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    const next = { ...selection };
                    if (e.target.checked) next[treatment] = "";
                    else delete next[treatment];
                    onChange(next);
                  }}
                  className="h-4.5 w-4.5 shrink-0 accent-teal-600"
                />
                <span className="text-sm font-medium text-ink dark:text-white/90">{treatment}</span>
              </label>
              {checked && (
                <div className="mt-2">
                  <input
                    aria-label={`Instructions for ${treatment}`}
                    placeholder={
                      instructionKind === "electro"
                        ? "Instructions, e.g. 8 min"
                        : "Instructions, e.g. 3 sets × 10 reps"
                    }
                    value={selection[treatment]}
                    onChange={(e) => onChange({ ...selection, [treatment]: e.target.value })}
                    className={inputCls}
                  />
                  <div className="mt-1">
                    <InstructionChips
                      kind={instructionKind}
                      value={selection[treatment]}
                      onChange={(next) => onChange({ ...selection, [treatment]: next })}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function PtReportFields({
  values,
  onChange,
  idPrefix = "report",
  compact = false,
}: {
  values: PatientReportValues;
  onChange: (next: PatientReportValues) => void;
  /** Keeps input ids unique when the form and the dialog are both mounted. */
  idPrefix?: string;
  /** Tighter spacing + single-column checklists (for the patient modal). */
  compact?: boolean;
}) {
  const set = (patch: Partial<PatientReportValues>) => onChange({ ...values, ...patch });

  const electro = toSelection(values.electrotherapy, ELECTROTHERAPY_TREATMENTS);
  const exercise = toSelection(values.exerciseTherapy, EXERCISE_THERAPY_TREATMENTS);
  const custom = values.exerciseTherapy.filter(
    (e) => !(EXERCISE_THERAPY_TREATMENTS as readonly string[]).includes(e.treatment),
  );
  const setCustom = (next: TreatmentEntry[]) =>
    set({
      exerciseTherapy: [...fromSelection(exercise, EXERCISE_THERAPY_TREATMENTS), ...next],
    });

  return (
    <div className={compact ? "space-y-4" : "space-y-6"}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls} htmlFor={`${idPrefix}-height`}>
            Height
          </label>
          <input
            id={`${idPrefix}-height`}
            placeholder="e.g. 5.2 ft"
            value={values.height}
            onChange={(e) => set({ height: e.target.value })}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls} htmlFor={`${idPrefix}-weight`}>
            Weight
          </label>
          <input
            id={`${idPrefix}-weight`}
            placeholder="e.g. 65 kg"
            value={values.weight}
            onChange={(e) => set({ weight: e.target.value })}
            className={inputCls}
          />
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls} htmlFor={`${idPrefix}-observation`}>
            On observation
          </label>
          <textarea
            id={`${idPrefix}-observation`}
            placeholder={"e.g. ROM both knee flexion 95 degree · Pain score 5/10"}
            value={values.observation}
            onChange={(e) => set({ observation: e.target.value })}
            rows={3}
            className={`${inputCls} resize-none`}
          />
          <SuggestionChips
            label="Pain score"
            suggestions={[...PAIN_SCORE_SUGGESTIONS]}
            value={values.observation}
            onChange={(observation) => set({ observation })}
            exclusive
          />
          <SuggestionChips
            label="Findings"
            suggestions={[...OBSERVATION_SUGGESTIONS]}
            value={values.observation}
            onChange={(observation) => set({ observation })}
          />
        </div>
      </div>

      <TreatmentChecklist
        title="Electrotherapy"
        presets={ELECTROTHERAPY_TREATMENTS}
        selection={electro}
        onChange={(selection) =>
          set({ electrotherapy: fromSelection(selection, ELECTROTHERAPY_TREATMENTS) })
        }
        idPrefix={`${idPrefix}-electro`}
        instructionKind="electro"
        compact={compact}
      />

      <TreatmentChecklist
        title="Exercise therapy"
        presets={EXERCISE_THERAPY_TREATMENTS}
        selection={exercise}
        onChange={(selection) =>
          set({
            exerciseTherapy: [...fromSelection(selection, EXERCISE_THERAPY_TREATMENTS), ...custom],
          })
        }
        idPrefix={`${idPrefix}-exercise`}
        instructionKind="exercise"
        compact={compact}
      />

      <fieldset>
        <legend className={sectionCls}>Custom exercises</legend>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Common exercise suggestions">
          {CUSTOM_EXERCISE_SUGGESTIONS.map((name) => {
            const added = custom.some(
              (c) => c.treatment.trim().toLowerCase() === name.toLowerCase(),
            );
            return (
              <button
                key={name}
                type="button"
                onClick={() =>
                  setCustom(
                    added
                      ? custom.filter(
                          (c) => c.treatment.trim().toLowerCase() !== name.toLowerCase(),
                        )
                      : [...custom, { treatment: name, instructions: "" }],
                  )
                }
                className={
                  added
                    ? "rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:bg-teal-950/50 dark:hover:text-teal-300"
                }
              >
                {added ? `✓ ${name}` : `+ ${name}`}
              </button>
            );
          })}
        </div>
        {custom.map((entry, i) => (
          <div
            key={i}
            className="mt-2 rounded-xl border border-ink/10 bg-white/40 p-3 dark:border-white/10 dark:bg-white/[0.03]"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                aria-label={`Custom exercise ${i + 1}`}
                placeholder="Exercise, e.g. SLR"
                value={entry.treatment}
                onChange={(e) =>
                  setCustom(custom.map((c, j) => (j === i ? { ...c, treatment: e.target.value } : c)))
                }
                className={`${inputCls} sm:flex-1`}
              />
              <input
                aria-label={`Instructions for custom exercise ${i + 1}`}
                placeholder="Instructions"
                value={entry.instructions}
                onChange={(e) =>
                  setCustom(
                    custom.map((c, j) => (j === i ? { ...c, instructions: e.target.value } : c)),
                  )
                }
                className={`${inputCls} sm:flex-1`}
              />
              <button
                type="button"
                aria-label={`Remove custom exercise ${i + 1}`}
                className="shrink-0 rounded-lg border border-red-900/15 px-2.5 py-2 text-sm text-red-700 transition hover:bg-red-50 dark:border-red-400/20 dark:text-red-300 dark:hover:bg-red-950/40"
                onClick={() => setCustom(custom.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            </div>
            <div className="mt-1">
              <InstructionChips
                kind="exercise"
                value={entry.instructions}
                onChange={(next) =>
                  setCustom(custom.map((c, j) => (j === i ? { ...c, instructions: next } : c)))
                }
              />
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setCustom([...custom, { treatment: "", instructions: "" }])}
          className="mt-2 rounded-full border border-ink/15 px-3.5 py-2 text-xs font-semibold text-ink/70 transition-colors hover:border-ink/40 hover:text-ink dark:border-white/15 dark:text-white/60 dark:hover:border-white/40 dark:hover:text-white"
        >
          + Add custom exercise
        </button>
      </fieldset>

      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-advice`}>
          Advice
        </label>
        <textarea
          id={`${idPrefix}-advice`}
          placeholder="e.g. Icing after therapy"
          value={values.advice}
          onChange={(e) => set({ advice: e.target.value })}
          rows={3}
          className={`${inputCls} resize-none`}
        />
        <SuggestionChips
          label="Advice"
          suggestions={[...ADVICE_SUGGESTIONS]}
          value={values.advice}
          onChange={(advice) => set({ advice })}
        />
      </div>
    </div>
  );
}
