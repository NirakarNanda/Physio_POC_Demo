// PT Report — shared constants + pure helpers (ported from HealingHere_POC).
//
// Differences from HealingHere: the clinic header comes from the Clinic
// record (name, doctor, phone, address, reg no., Google review link) —
// never hard-coded — and the report fields live under patient.ptReport
// (plus patient.problem for the PROBLEM section).

import type { Clinic, Patient, PtReportFields, TreatmentEntry } from "./api";

/** All fields present (blank = "") — what the report editor works with. */
export type PatientReportValues = Required<PtReportFields>;

export const REVIEW_REQUEST_TEXT = "Happy with your treatment? Rate us 5 stars on Google";

/** Standard PT modality lists (from the clinic's handwritten note).
 *  These are suggestions only — the editor also accepts free text. */
export const ELECTROTHERAPY_TREATMENTS = [
  "IFT",
  "TENS",
  "Ultrasound",
  "IR",
  "Traction (Cervical)",
  "Traction (Lumbar)",
  "Laser",
  "MS (Muscle Stimulator)",
  "VMS",
  "Micro",
  "Ultra Raiz",
  "Russian Current",
  "Diadynamic",
] as const;

export const EXERCISE_THERAPY_TREATMENTS = [
  "Resisted Exercise",
  "Muscle Strengthening Exercise",
  "MET",
  "PNF",
  "Flexibility and Stretching",
  "Balance and Neuromuscular Training",
] as const;

/**
 * Stored text can contain literal "\n" characters (typed as backslash-n
 * instead of a real line break) — that showed up as a literal "\n" in the
 * WhatsApp message. Convert literal \n / \r\n sequences and real CRLF
 * into real newlines so every renderer shows actual line breaks.
 */
export function normalizeLineBreaks(value: string): string {
  return (value ?? "")
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n?/g, "\n");
}

/** Trim + drop blank rows so saved/printed reports never carry empty entries. */
export function cleanTreatments(entries?: TreatmentEntry[] | null): TreatmentEntry[] {
  if (!Array.isArray(entries)) return [];
  return entries
    .map((e) => ({
      treatment: (e?.treatment ?? "").trim(),
      instructions: normalizeLineBreaks(e?.instructions ?? "").trim(),
    }))
    .filter((e) => e.treatment.length > 0);
}

/** Empty PT Report section, for a brand-new patient. */
export function blankReportValues(): PatientReportValues {
  return {
    height: "",
    weight: "",
    observation: "",
    advice: "",
    electrotherapy: [],
    exerciseTherapy: [],
  };
}

/** Report section values prefilled from a saved record (missing = empty). */
export function reportValuesFromPatient(patient: Patient): PatientReportValues {
  const r = patient.ptReport ?? {};
  return {
    height: r.height ?? "",
    weight: r.weight ?? "",
    observation: r.observation ?? "",
    advice: r.advice ?? "",
    electrotherapy: cleanTreatments(r.electrotherapy),
    exerciseTherapy: cleanTreatments(r.exerciseTherapy),
  };
}

/** Trim + drop blank treatment rows before saving / sending. */
export function cleanReportValues(values: PatientReportValues): PatientReportValues {
  return {
    height: values.height.trim(),
    weight: values.weight.trim(),
    observation: normalizeLineBreaks(values.observation).trim(),
    advice: normalizeLineBreaks(values.advice).trim(),
    electrotherapy: cleanTreatments(values.electrotherapy),
    exerciseTherapy: cleanTreatments(values.exerciseTherapy),
  };
}

/** True when the whole report section is empty (nothing worth printing). */
export function isReportEmpty(values: PatientReportValues): boolean {
  return (
    !values.height &&
    !values.weight &&
    !values.observation &&
    !values.advice &&
    values.electrotherapy.length === 0 &&
    values.exerciseTherapy.length === 0
  );
}

/** "TENS (8 MIN); IFT" — readable one-line form used for Sheets + summaries. */
export function serializeTreatments(entries?: TreatmentEntry[] | null): string {
  return cleanTreatments(entries)
    .map((e) => (e.instructions ? `${e.treatment} (${e.instructions})` : e.treatment))
    .join("; ");
}

/** Date joined, as printed on the report (dd/mm/yyyy, en-IN). */
export function formatReportDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/**
 * Normalise a stored phone number for wa.me (digits only, with country code).
 * Clinic numbers are Indian: a bare 10-digit mobile gets the 91 prefix, a
 * leading 0 trunk prefix is dropped, and an explicit +<country> is honoured.
 */
export function whatsappPhone(phone: string): string {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  return digits;
}

/**
 * Can this registered number receive a WhatsApp message via wa.me?
 * Returns an error message to show on the phone field, or null when usable.
 * Indian mobiles are 10 digits starting 6–9 (91 prefix added by
 * whatsappPhone); an explicit +<country> number is honoured as entered.
 */
export function whatsappPhoneError(phone: string): string | null {
  const trimmed = (phone ?? "").trim();
  if (!trimmed) return "Enter the patient's WhatsApp number to send the report.";
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+") && !digits.startsWith("91")) {
    return digits.length >= 8 && digits.length <= 15
      ? null
      : "This number doesn't look like a valid WhatsApp number.";
  }
  const normalised = whatsappPhone(trimmed);
  return /^91[6-9]\d{9}$/.test(normalised)
    ? null
    : "Enter a valid 10-digit mobile number for WhatsApp.";
}

/** Clinic address as printed on the report (address + city, one line). */
export function clinicAddressLine(clinic: Clinic): string {
  return [clinic.address, clinic.city].filter(Boolean).join(", ");
}

/**
 * Short WhatsApp caption — patient name first, no report dump, no long
 * URL. The full report travels as the PDF (attached via the share sheet
 * on touch devices, downloaded to attach on desktop); the Google review
 * link lives inside the PDF footer, never in the chat text.
 */
export function buildWhatsappCaption(patient: Patient, clinic: Clinic): string {
  return [
    `*${clinic.name}*`,
    `PT Report — ${patient.name}`,
    "Your one-page PT report PDF — please open it.",
    `— ${clinic.doctorName}`,
    "",
    "⭐⭐⭐⭐⭐",
    "Happy with your treatment? Please give us a 5-star review on Google — the link is inside your PDF.",
  ].join("\n");
}

export function buildWhatsappUrl(patient: Patient, clinic: Clinic): string {
  const phone = whatsappPhone(patient.phone);
  const text = encodeURIComponent(buildWhatsappCaption(patient, clinic));
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

/** Safe PDF filename, e.g. "PT-Report-Priya-Sharma.pdf". */
export function reportFileName(patient: Pick<Patient, "name">): string {
  const safe = patient.name
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return safe ? `PT-Report-${safe}.pdf` : "PT-Report.pdf";
}

/* ------------------------------------------------------------------ */
/* One-page A4 PDF (jsPDF, no html2canvas). Mirrors the print view:    */
/* header, patient details, problem, observation, PT management        */
/* tables, advice, signature. Black on white, always exactly ONE       */
/* page: the layout is measured first at natural size, then redrawn    */
/* scaled down if it would overflow — shrunk, never truncated and      */
/* never split across pages.                                           */
/* ------------------------------------------------------------------ */

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 12;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM = PAGE_H - 12;

type JsPdfDoc = InstanceType<(typeof import("jspdf"))["jsPDF"]>;

/**
 * Lay out the whole report on `doc` at the given scale (1 = natural size).
 * When `draw` is false nothing is painted — the pass only measures, and
 * the returned y is the total content height. No page breaks are ever added.
 */
function layoutReport(
  doc: JsPdfDoc,
  patient: Patient,
  clinic: Clinic,
  scale: number,
  draw: boolean,
): number {
  const s = scale;
  let y = MARGIN;
  const report = patient.ptReport ?? {};

  const setFont = (size: number, style: "normal" | "bold" = "normal") => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size * s);
    doc.setTextColor(0, 0, 0);
  };
  const text = (value: string, x: number, ty: number, opts?: { align: "right" }) => {
    if (draw) doc.text(value, x, ty, opts);
  };
  const line = (x1: number, x2: number, ly: number, grey: number, width: number) => {
    if (!draw) return;
    doc.setDrawColor(grey, grey, grey);
    doc.setLineWidth(width);
    doc.line(x1, ly, x2, ly);
  };

  /** Wrapped paragraph; advances y past it. */
  const paragraph = (value: string, size = 10.5, lineHeight = 5) => {
    setFont(size);
    const lines = doc.splitTextToSize(value, CONTENT_W) as string[];
    for (const l of lines) {
      text(l, MARGIN, y);
      y += lineHeight * s;
    }
  };

  /** Gold 5-point star (drawn polygons — jsPDF Helvetica has no ★ glyph). */
  const drawStar = (cx: number, cy: number, r: number) => {
    if (!draw) return;
    const inner = r * 0.382;
    const points: Array<[number, number]> = [];
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r : inner;
      points.push([cx + rad * Math.cos(angle), cy + rad * Math.sin(angle)]);
    }
    const segments = points.map((p, i) => {
      const next = points[(i + 1) % points.length];
      return [next[0] - p[0], next[1] - p[1]] as [number, number];
    });
    doc.setFillColor(212, 175, 55); // gold
    doc.setDrawColor(212, 175, 55);
    doc.lines(segments, points[0][0], points[0][1], [1, 1], "FD", true);
  };

  const sectionHeading = (title: string) => {
    y += 3.5 * s;
    setFont(11.5, "bold");
    text(title, MARGIN, y);
    y += 2 * s;
    line(MARGIN, MARGIN + CONTENT_W, y, 0, 0.35);
    y += 5 * s;
  };

  const treatmentTable = (title: string, entries: TreatmentEntry[]) => {
    if (entries.length === 0) return;
    y += 2 * s;
    setFont(10.5, "bold");
    text(title, MARGIN, y);
    y += 4.6 * s;

    const treatmentW = CONTENT_W * 0.55;
    const instructionsX = MARGIN + treatmentW + 4;
    const instructionsW = CONTENT_W - treatmentW - 4;

    setFont(9.5, "bold");
    text("Treatments", MARGIN, y);
    text("Instructions", instructionsX, y);
    y += 1.8 * s;
    line(MARGIN, MARGIN + CONTENT_W, y, 120, 0.25);
    y += 4.4 * s;

    for (const entry of entries) {
      setFont(10.5);
      const tLines = doc.splitTextToSize(entry.treatment, treatmentW) as string[];
      const iLines = entry.instructions
        ? (doc.splitTextToSize(entry.instructions, instructionsW) as string[])
        : [];
      const rowLines = Math.max(tLines.length, iLines.length, 1);
      tLines.forEach((l, i) => text(l, MARGIN, y + i * 4.8 * s));
      iLines.forEach((l, i) => text(l, instructionsX, y + i * 4.8 * s));
      y += (rowLines * 4.8 + 2.2) * s;
      line(MARGIN, MARGIN + CONTENT_W, y - 1.2 * s, 200, 0.2);
      y += 2.2 * s;
    }
  };

  /* ---------------- Header: clinic / doctor, right-aligned ---------------- */
  const headerTop = y;
  const headerRight = PAGE_W - MARGIN;
  let headerY = headerTop + 6 * s;
  setFont(14, "bold");
  const clinicLines = doc.splitTextToSize(clinic.name, CONTENT_W) as string[];
  clinicLines.forEach((l) => {
    text(l, headerRight, headerY, { align: "right" });
    headerY += 6 * s;
  });
  headerY += 1 * s;
  setFont(11.5, "bold");
  text(clinic.doctorName, headerRight, headerY, { align: "right" });
  headerY += 5 * s;
  if (clinic.registrationNo) {
    setFont(10);
    text(clinic.registrationNo, headerRight, headerY, { align: "right" });
    headerY += 4.6 * s;
  }
  const address = clinicAddressLine(clinic);
  if (address) {
    setFont(10);
    const addressLines = doc.splitTextToSize(address, CONTENT_W) as string[];
    addressLines.forEach((l) => {
      text(l, headerRight, headerY, { align: "right" });
      headerY += 4.6 * s;
    });
  }
  if (clinic.phone) {
    setFont(10);
    text(clinic.phone, headerRight, headerY, { align: "right" });
    headerY += 4.6 * s;
  }
  y = Math.max(headerTop + 19 * s, headerY + 2.5 * s);
  line(MARGIN, MARGIN + CONTENT_W, y, 0, 0.5);
  y += 6.5 * s;

  /* ---------------- Patient details ---------------- */
  setFont(11.5, "bold");
  text("PATIENT DETAILS", MARGIN, y);
  y += 6 * s;

  const leftDetails: Array<[string, string]> = [
    ["Name", patient.name],
    ["Phone", patient.phone],
    ["Date Joined", formatReportDate(patient.createdAt)],
  ];
  const rightDetails: Array<[string, string]> = [
    ["Age", patient.age ? String(patient.age) : ""],
    ["Height", report.height?.trim() ?? ""],
    ["Weight", report.weight?.trim() ?? ""],
  ];
  const detailRow = (x: number, width: number, label: string, value: string, rowY: number) => {
    if (!value) return;
    setFont(10.5, "bold");
    const labelText = `${label}: `;
    text(labelText, x, rowY);
    setFont(10.5);
    const labelW = doc.getTextWidth(labelText);
    const valueLines = doc.splitTextToSize(value, width - labelW) as string[];
    valueLines.forEach((l, i) => text(l, x + labelW, rowY + i * 4.8 * s));
  };
  const rows = Math.max(leftDetails.length, rightDetails.length);
  for (let i = 0; i < rows; i++) {
    if (leftDetails[i]) detailRow(MARGIN, CONTENT_W * 0.58, leftDetails[i][0], leftDetails[i][1], y);
    if (rightDetails[i])
      detailRow(MARGIN + CONTENT_W * 0.62, CONTENT_W * 0.38, rightDetails[i][0], rightDetails[i][1], y);
    y += 5.4 * s;
  }

  /* ---------------- Clinical sections ---------------- */
  if (patient.problem?.trim()) {
    sectionHeading("PROBLEM");
    paragraph(normalizeLineBreaks(patient.problem.trim()));
  }
  if (report.observation?.trim()) {
    sectionHeading("ON OBSERVATION");
    paragraph(normalizeLineBreaks(report.observation.trim()));
  }

  const electro = cleanTreatments(report.electrotherapy);
  const exercise = cleanTreatments(report.exerciseTherapy);
  if (electro.length || exercise.length) {
    sectionHeading("PT MANAGEMENT");
    treatmentTable("ELECTROTHERAPY", electro);
    treatmentTable("EXERCISE THERAPY", exercise);
  }

  if (report.advice?.trim()) {
    sectionHeading("ADVICE");
    paragraph(normalizeLineBreaks(report.advice.trim()));
  }

  /* ---------------- Signature ---------------- */
  y += 12 * s;
  const sigX = PAGE_W - MARGIN - 55;
  line(sigX, PAGE_W - MARGIN, y, 0, 0.35);
  y += 5.5 * s;
  setFont(10.5, "bold");
  text(clinic.doctorName.toUpperCase(), PAGE_W - MARGIN, y, { align: "right" });
  if (clinic.registrationNo) {
    y += 4.6 * s;
    setFont(9.5);
    text(clinic.registrationNo, PAGE_W - MARGIN, y, { align: "right" });
  }

  /* ---------------- Footer: Google review block (only when set) ----------------
   * Centred block: Google "G" mark (white circle, blue G — drawn, no
   * trademark image), review request text, then 5 gold stars below it.
   * Only "Click here" is the link (blue + underlined) — the long URL
   * itself is never printed. jsPDF Helvetica has no ★ glyph, so the
   * stars are drawn polygons, never a ★ character. */
  const reviewUrl = clinic.settings?.googleReviewUrl;
  if (reviewUrl) {
    y += 9 * s;
    const footerTop = y - 5 * s;
    line(MARGIN, MARGIN + CONTENT_W, footerTop, 200, 0.2);
    const cx = PAGE_W / 2;
    const circleR = 3.6 * s;
    const circleCy = y + 4.2 * s;
    if (draw) {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(180, 180, 180);
      doc.setLineWidth(0.25);
      doc.circle(cx, circleCy, circleR, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11 * s);
      doc.setTextColor(66, 133, 244);
      doc.text("G", cx, circleCy, { align: "center", baseline: "middle" });
      doc.setTextColor(0, 0, 0);
    }
    const reviewY = circleCy + circleR + 4.6 * s;
    setFont(10.5);
    const clickText = "Click here";
    const reviewLine = `${REVIEW_REQUEST_TEXT} — ${clickText}`;
    const reviewW = doc.getTextWidth(reviewLine);
    const reviewX = (PAGE_W - reviewW) / 2;
    const clickW = doc.getTextWidth(clickText);
    const clickX = reviewX + reviewW - clickW;
    text(REVIEW_REQUEST_TEXT + " — ", reviewX, reviewY);
    if (draw) {
      doc.setTextColor(21, 101, 192);
      doc.text(clickText, clickX, reviewY);
      doc.setDrawColor(21, 101, 192);
      doc.setLineWidth(0.2);
      doc.line(clickX, reviewY + 0.8 * s, clickX + clickW, reviewY + 0.8 * s);
      doc.setTextColor(0, 0, 0);
      // Link annotation covers only the "Click here" text.
      doc.link(clickX, reviewY - 3.6 * s, clickW, 5.2 * s, { url: reviewUrl });
    }
    const starR = 2.3 * s;
    const starCy = reviewY + 5.2 * s;
    const starGap = 6.4 * s;
    const starStartX = cx - 2 * starGap;
    for (let i = 0; i < 5; i++) drawStar(starStartX + i * starGap, starCy, starR);
    y = starCy + starR + 1.5 * s;
  }

  return y;
}

export async function generateReportPdf(patient: Patient, clinic: Clinic): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const newDoc = () => new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

  // Pass 1: measure at natural size. Pass 2: redraw scaled to fit one page.
  // Text wrapping depends on font size, so a scaled redraw can only get
  // shorter than the linear estimate — the 0.98 factor covers rounding.
  const naturalHeight = layoutReport(newDoc(), patient, clinic, 1, false);
  const scale = Math.min(1, ((BOTTOM - MARGIN) / (naturalHeight - MARGIN)) * 0.98);

  const doc = newDoc();
  layoutReport(doc, patient, clinic, scale, true);
  return doc.output("blob");
}

/* ------------------------------------------------------------------ */
/* WhatsApp sending — free Save & Send flow only (no Business API).    */
/* There is no auto-send: the doctor always confirms inside WhatsApp.  */
/* - Preferred (mobile/iPad): generate the PDF and open the native      */
/*   share sheet with the file attached — the doctor picks WhatsApp +   */
/*   patient.                                                          */
/* - Fallback: download the PDF and open a wa.me link to the patient's  */
/*   number with a prefilled text summary, so the PDF can be attached   */
/*   manually in the chat that opens.                                  */
/* ------------------------------------------------------------------ */

export type WhatsappShareOutcome =
  | "shared" // share sheet completed
  | "cancelled" // doctor dismissed the share sheet — do nothing more
  | "fallback" // PDF downloaded + wa.me opened
  | "fallback-blocked"; // PDF downloaded, but the browser blocked wa.me

export type WhatsappDirectOutcome =
  | "opened" // wa.me chat opened in the pre-opened window + PDF downloaded
  | "blocked" // browser blocked the window; caller shows a tappable fallback
  | "opened-no-pdf"; // chat opened, but PDF generation failed

/**
 * Open a blank window synchronously inside the click handler, BEFORE any
 * async save/PDF work — otherwise popup blockers eat the wa.me window.
 * Returns null when blocked. The caller later navigates it with
 * sendReportToWhatsappChat(), or closes it if saving fails / offline.
 */
export function openWhatsappChatWindow(): Window | null {
  const chatWindow = window.open("about:blank", "_blank");
  if (chatWindow) {
    try {
      chatWindow.document.write(
        "<title>Opening WhatsApp…</title>" +
          '<p style="font-family:system-ui,sans-serif;padding:2rem">Saving the patient… ' +
          "WhatsApp will open here in a moment.</p>",
      );
      chatWindow.document.close();
    } catch {
      // Placeholder text is best-effort; navigation below is what matters.
    }
  }
  return chatWindow;
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Free Save & Send flow: download the one-page PDF to attach, then navigate
 * the pre-opened window straight into the registered number's WhatsApp chat
 * with the report summary prefilled. The doctor taps Send inside WhatsApp —
 * this is not auto-send, and wa.me cannot attach the PDF itself.
 */
export async function sendReportToWhatsappChat(
  patient: Patient,
  clinic: Clinic,
  chatWindow: Window | null,
): Promise<WhatsappDirectOutcome> {
  let pdfOk = true;
  try {
    const blob = await generateReportPdf(patient, clinic);
    downloadBlob(blob, reportFileName(patient));
  } catch {
    pdfOk = false;
  }

  const url = buildWhatsappUrl(patient, clinic);
  if (chatWindow && !chatWindow.closed) {
    chatWindow.location.href = url;
    return pdfOk ? "opened" : "opened-no-pdf";
  }
  // No pre-opened window (blocked, or closed during save): try once more —
  // usually still blocked outside a click, caller shows a fallback link.
  const opened = window.open(url, "_blank", "noopener,noreferrer");
  if (!opened) return "blocked";
  return pdfOk ? "opened" : "opened-no-pdf";
}

export async function shareReportOnWhatsapp(
  patient: Patient,
  clinic: Clinic,
): Promise<WhatsappShareOutcome> {
  const blob = await generateReportPdf(patient, clinic);
  const fileName = reportFileName(patient);
  const file = new File([blob], fileName, { type: "application/pdf" });

  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
  };
  if (typeof nav.share === "function" && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: `PT Report — ${patient.name}`,
        text: `PT Report for ${patient.name}`,
      });
      return "shared";
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return "cancelled";
      // Any other share failure falls through to download + wa.me.
    }
  }

  downloadBlob(blob, fileName);
  const opened = window.open(buildWhatsappUrl(patient, clinic), "_blank", "noopener,noreferrer");
  return opened ? "fallback" : "fallback-blocked";
}
