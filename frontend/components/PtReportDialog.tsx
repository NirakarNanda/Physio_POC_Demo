"use client";

// PT Report dialog: edit the plan, preview the A4 sheet, print / WhatsApp / PDF.
// Ported from HealingHere_POC's pt-report.tsx, adapted to MoveWell: the
// save goes through the API (server-first, syncState re-queues the patient
// for Sheets), the clinic header comes from the Clinic record, and toasts
// use MoveWell's useToast. No lucide/sonner — inline SVG + glass styling.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { fraunces } from "@/lib/fonts";
import {
  api,
  type Clinic,
  type Patient,
  type TreatmentEntry,
} from "@/lib/api";
import {
  REVIEW_REQUEST_TEXT,
  buildWhatsappUrl,
  cleanReportValues,
  cleanTreatments,
  clinicAddressLine,
  downloadBlob,
  formatReportDate,
  generateReportPdf,
  isReportEmpty,
  normalizeLineBreaks,
  reportFileName,
  reportValuesFromPatient,
  shareReportOnWhatsapp,
  whatsappPhoneError,
  type PatientReportValues,
} from "@/lib/report";
import { useToast } from "@/components/Toast";
import PtReportFields from "./PtReportFields";

/* ------------------------------------------------------------------ */
/* Printable A4 report sheet (black on white, theme-independent)       */
/* ------------------------------------------------------------------ */

function ReportSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="border-b-2 border-black pb-0.5 text-[14px] font-bold uppercase tracking-wide">
        {title}
      </h3>
      <div className="mt-1.5">{children}</div>
    </section>
  );
}

function TreatmentTable({ title, entries }: { title: string; entries: TreatmentEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <div className="mt-3 first:mt-0">
      <h4 className="text-[12px] font-bold uppercase tracking-wide">{title}</h4>
      <table className="mt-1 w-full border-collapse text-left text-[13px] leading-snug">
        <thead>
          <tr className="border-b border-neutral-500">
            <th className="w-[55%] py-1 pr-4 font-semibold">Treatments</th>
            <th className="py-1 font-semibold">Instructions</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, i) => (
            <tr key={`${entry.treatment}-${i}`} className="border-b border-neutral-300">
              <td className="py-1 pr-4 align-top">{entry.treatment}</td>
              <td className="py-1 align-top">{entry.instructions}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DetailLine({ label, value }: { label: string; value?: string }) {
  if (!value?.trim()) return null;
  return (
    <p className="text-[13px] leading-snug">
      <span className="font-semibold">{label}: </span>
      {value}
    </p>
  );
}

/**
 * The report exactly as it prints / appears in the PDF.
 * Rendered in the preview tab and, hidden on screen, as the print root.
 */
export function PtReportSheet({
  patient,
  clinic,
  className,
}: {
  patient: Patient;
  clinic: Clinic;
  className?: string;
}) {
  const report = patient.ptReport ?? {};
  const electro = cleanTreatments(report.electrotherapy);
  const exercise = cleanTreatments(report.exerciseTherapy);
  const address = clinicAddressLine(clinic);
  const reviewUrl = clinic.settings?.googleReviewUrl;

  return (
    <div className={`bg-white p-6 text-black sm:p-8 ${className ?? ""}`}>
      <header className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
        <div className="min-w-0">
          <p className="text-base font-bold leading-tight sm:text-lg">{clinic.name}</p>
          <p className="mt-0.5 text-[14px] font-semibold">{clinic.doctorName}</p>
          {clinic.registrationNo ? (
            <p className="text-[12px] leading-snug">{clinic.registrationNo}</p>
          ) : null}
          {address ? (
            <p className="mt-1 max-w-[340px] text-[12px] leading-snug">{address}</p>
          ) : null}
          {clinic.phone ? <p className="text-[12px] leading-snug">{clinic.phone}</p> : null}
        </div>
        <p className="shrink-0 text-right text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-500">
          PT Report
        </p>
      </header>

      <h2 className="mt-4 text-[14px] font-bold uppercase tracking-wide">Patient Details</h2>
      <div className="mt-1.5 grid grid-cols-[1.4fr_1fr] gap-x-8">
        <div>
          <DetailLine label="Name" value={patient.name} />
          <DetailLine label="Phone" value={patient.phone} />
          <DetailLine label="Date Joined" value={formatReportDate(patient.createdAt)} />
        </div>
        <div>
          <DetailLine label="Age" value={patient.age ? String(patient.age) : ""} />
          <DetailLine label="Height" value={report.height} />
          <DetailLine label="Weight" value={report.weight} />
        </div>
      </div>

      {patient.problem?.trim() && (
        <ReportSection title="Problem">
          <p className="whitespace-pre-line text-[13px] leading-snug">
            {normalizeLineBreaks(patient.problem.trim())}
          </p>
        </ReportSection>
      )}

      {report.observation?.trim() && (
        <ReportSection title="On Observation">
          <p className="whitespace-pre-line text-[13px] leading-snug">
            {normalizeLineBreaks(report.observation.trim())}
          </p>
        </ReportSection>
      )}

      {(electro.length > 0 || exercise.length > 0) && (
        <ReportSection title="PT Management">
          <TreatmentTable title="Electrotherapy" entries={electro} />
          <TreatmentTable title="Exercise Therapy" entries={exercise} />
        </ReportSection>
      )}

      {report.advice?.trim() && (
        <ReportSection title="Advice">
          <p className="whitespace-pre-line text-[13px] leading-snug">
            {normalizeLineBreaks(report.advice.trim())}
          </p>
        </ReportSection>
      )}

      <div className="mt-10 text-right">
        <div className="ml-auto w-52 border-t border-black" aria-hidden />
        <p className="mt-1.5 text-[13px] font-bold uppercase">{clinic.doctorName}</p>
        {clinic.registrationNo ? (
          <p className="text-[11px] leading-snug">{clinic.registrationNo}</p>
        ) : null}
      </div>

      {reviewUrl ? (
        <footer className="mt-6 border-t border-neutral-300 pt-3 text-center">
          <div className="inline-flex flex-col items-center gap-1.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-neutral-300 bg-white text-[15px] font-bold text-[#4285F4]">
              G
            </span>
            <p className="text-[13px]">
              {REVIEW_REQUEST_TEXT} —{" "}
              <a
                href={reviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-blue-700 underline"
              >
                Click here
              </a>
            </p>
            <span className="text-[15px] leading-none tracking-[2px] text-[#D4AF37]" aria-label="5 stars">
              ★★★★★
            </span>
          </div>
        </footer>
      ) : null}
    </div>
  );
}

/**
 * Print-only copy of the sheet, guaranteed to fit exactly one A4 page.
 *
 * On screen it sits offscreen (but laid out at true A4 width) so it can
 * measure its own height; if the content is taller than one page it is
 * scaled down with a transform — shrunk, never truncated. Print CSS in
 * globals.css hides everything else with display:none (visibility:hidden
 * kept the app layout alive and produced blank extra pages) and pins this
 * root to a single 210mm x 296mm page with @page margin 0.
 */
export function PtReportPrintRoot({
  patient,
  clinic,
}: {
  patient: Patient;
  clinic: Clinic;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const measure = () => {
      // offsetHeight is layout height, unaffected by the parent transform.
      const heightPx = el.offsetHeight;
      if (!heightPx) return;
      const pageHeightPx = 295 * (96 / 25.4); // usable A4 height, safety margin
      setScale(Math.min(1, pageHeightPx / heightPx));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [patient, clinic]);

  return (
    <div className="pt-report-print-root" aria-hidden>
      <div
        className="pt-report-print-scale"
        style={{ transform: `scale(${scale})`, transformOrigin: "top center" }}
      >
        <div ref={sheetRef}>
          <PtReportSheet patient={patient} clinic={clinic} className="p-8" />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dialog                                                              */
/* ------------------------------------------------------------------ */

interface PtReportDialogProps {
  patientId: string | null;
  open: boolean;
  onClose: () => void;
  onSaved?: (patient: Patient) => void;
  initialTab?: "edit" | "preview";
}

export default function PtReportDialog({
  patientId,
  open,
  onClose,
  onSaved,
  initialTab = "edit",
}: PtReportDialogProps) {
  const toast = useToast();
  const [tab, setTab] = useState<"edit" | "preview">(initialTab);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [values, setValues] = useState<PatientReportValues>(() => ({
    height: "",
    weight: "",
    observation: "",
    advice: "",
    electrotherapy: [],
    exerciseTherapy: [],
  }));
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!open || !patientId) return;
    setTab(initialTab);
    setLoading(true);
    setLoadError("");
    setPatient(null);
    setClinic(null);
    api
      .getPatientReport(patientId)
      .then(({ patient: p, clinic: c }) => {
        setPatient(p);
        setClinic(c);
        setValues(reportValuesFromPatient(p));
      })
      .catch((err: Error) => setLoadError(err.message || "Could not load the report"))
      .finally(() => setLoading(false));
  }, [open, patientId, initialTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !patientId) return null;

  const draft: PatientReportValues = cleanReportValues(values);
  const dirty =
    patient !== null &&
    JSON.stringify(draft) !== JSON.stringify(reportValuesFromPatient(patient));
  // What you see is what prints / sends: preview + print root + PDF all
  // use the draft, not just the saved record.
  const draftPatient: Patient | null = patient ? { ...patient, ptReport: draft } : null;
  const phoneError = draftPatient ? whatsappPhoneError(draftPatient.phone) : null;
  const reportEmpty = isReportEmpty(draft);

  async function handleSave() {
    if (!patient) return;
    setSaving(true);
    try {
      const { patient: updated } = await api.updatePatient(patient.id, { ptReport: draft });
      setPatient(updated);
      setValues(reportValuesFromPatient(updated));
      toast("PT report saved — will sync to Sheets", "success");
      onSaved?.(updated);
      setTab("preview");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save the report", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleWhatsapp() {
    if (!draftPatient || !clinic || phoneError) return;
    setSending(true);
    try {
      const outcome = await shareReportOnWhatsapp(draftPatient, clinic);
      if (outcome === "shared") {
        toast("Report shared — confirm the patient in WhatsApp to send", "success");
      } else if (outcome === "fallback") {
        toast("PDF downloaded · WhatsApp opened — attach the PDF in the chat", "success");
      } else if (outcome === "fallback-blocked") {
        toast("PDF downloaded. Use “WhatsApp text only” to open the patient's chat.", "info");
      }
      // "cancelled": doctor dismissed the share sheet — stay silent.
    } catch {
      toast("Could not generate the report PDF. Please try again.", "error");
    } finally {
      setSending(false);
    }
  }

  async function handleDownloadPdf() {
    if (!draftPatient || !clinic) return;
    setDownloading(true);
    try {
      const blob = await generateReportPdf(draftPatient, clinic);
      downloadBlob(blob, reportFileName(draftPatient));
      toast("Report PDF downloaded", "success");
    } catch {
      toast("Could not generate the report PDF. Please try again.", "error");
    } finally {
      setDownloading(false);
    }
  }

  const tabBtn = (active: boolean) =>
    `flex-1 rounded-full px-4 py-2 text-sm font-semibold transition-colors sm:flex-none ${
      active
        ? "bg-ink text-ivory dark:bg-mint-300 dark:text-abyss-950"
        : "text-ink/60 hover:text-ink dark:text-white/50 dark:hover:text-white"
    }`;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/40 p-4 backdrop-blur-sm dark:bg-black/60 sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="PT Report"
    >
      <div
        className="animate-fade-up slim-scroll glass-deep max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-[1.75rem] p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-ink/45 dark:text-white/40">
              Clinic records
            </p>
            <h2 className={`${fraunces.className} mt-1 text-[1.7rem] font-light tracking-tight`}>
              PT Report{patient ? ` — ${patient.name}` : ""}
            </h2>
            <p className="mt-1 text-sm text-ink/55 dark:text-white/50">
              Fill the PT management plan, then print it or send it to the patient on WhatsApp.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-ink/40 transition-colors hover:bg-ink/5 hover:text-ink dark:text-white/40 dark:hover:bg-white/5 dark:hover:text-white"
            aria-label="Close"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {loading ? (
          <p className="mt-8 text-center text-sm text-ink/50 dark:text-white/50">Loading report…</p>
        ) : loadError || !patient || !clinic ? (
          <div className="mt-6 rounded-xl border border-red-900/15 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-800 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200" role="alert">
            {loadError || "Report could not be loaded."}
          </div>
        ) : (
          <>
            <div className="mt-6 flex rounded-full border border-ink/10 bg-white/40 p-1 dark:border-white/10 dark:bg-white/[0.04]">
              <button type="button" className={tabBtn(tab === "edit")} onClick={() => setTab("edit")}>
                Edit report
              </button>
              <button type="button" className={tabBtn(tab === "preview")} onClick={() => setTab("preview")}>
                Preview &amp; send
              </button>
            </div>

            {tab === "edit" ? (
              <div className="mt-6 space-y-6">
                <PtReportFields values={values} onChange={setValues} idPrefix="dlg-report" />
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="w-full rounded-full bg-ink py-3 text-sm font-semibold text-ivory shadow-soft transition-all hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-60 dark:bg-mint-300 dark:text-abyss-950 sm:w-auto sm:min-w-44 sm:px-8"
                >
                  {saving ? "Saving…" : "Save report"}
                </button>
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                {dirty && (
                  <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                    You have unsaved changes — print and WhatsApp use the version on screen;
                    save to keep them for next time.
                  </p>
                )}
                {reportEmpty && (
                  <p className="rounded-xl bg-slate-50 px-4 py-2.5 text-sm text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                    This report is empty — switch to Edit report and fill the plan first.
                  </p>
                )}
                <div className="overflow-hidden rounded-2xl border border-ink/10 shadow-soft dark:border-white/10">
                  {draftPatient && <PtReportSheet patient={draftPatient} clinic={clinic} />}
                </div>
                {phoneError && (
                  <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                    WhatsApp is unavailable: {phoneError} Fix the number in Edit patient first.
                  </p>
                )}
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-ivory transition-all hover:-translate-y-0.5 dark:bg-mint-300 dark:text-abyss-950"
                  >
                    Print report
                  </button>
                  <button
                    type="button"
                    disabled={sending || !!phoneError}
                    onClick={handleWhatsapp}
                    className="rounded-full border border-ink/15 px-5 py-2.5 text-sm font-semibold text-ink/70 transition-colors hover:border-ink/40 hover:text-ink disabled:opacity-50 dark:border-white/15 dark:text-white/60 dark:hover:border-white/40 dark:hover:text-white"
                  >
                    {sending ? "Preparing…" : "Send on WhatsApp"}
                  </button>
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={handleDownloadPdf}
                    className="rounded-full border border-ink/15 px-5 py-2.5 text-sm font-semibold text-ink/70 transition-colors hover:border-ink/40 hover:text-ink disabled:opacity-50 dark:border-white/15 dark:text-white/60 dark:hover:border-white/40 dark:hover:text-white"
                  >
                    {downloading ? "Preparing…" : "Download PDF"}
                  </button>
                  <a
                    href={draftPatient ? buildWhatsappUrl(draftPatient, clinic) : "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (phoneError) e.preventDefault();
                    }}
                    className={`rounded-full border border-ink/15 px-5 py-2.5 text-center text-sm font-semibold transition-colors dark:border-white/15 ${
                      phoneError
                        ? "cursor-not-allowed text-ink/30 dark:text-white/25"
                        : "text-ink/70 hover:border-ink/40 hover:text-ink dark:text-white/60 dark:hover:border-white/40 dark:hover:text-white"
                    }`}
                  >
                    WhatsApp text only
                  </a>
                </div>
                <p className="text-[13px] leading-relaxed text-ink/50 dark:text-white/45">
                  “Send on WhatsApp” creates a PDF of this report and opens the share sheet —
                  pick WhatsApp and the patient, then confirm sending inside WhatsApp. If
                  sharing isn’t available, the PDF downloads and the patient’s WhatsApp chat
                  opens with a text summary to attach it to.
                </p>
              </div>
            )}

            {/* Print-only copy (offscreen on screen, the only thing printed). */}
            {draftPatient && <PtReportPrintRoot patient={draftPatient} clinic={clinic} />}
          </>
        )}
      </div>
    </div>
  );
}
