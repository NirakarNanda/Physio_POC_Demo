// Calendar dates for Indian clinics. Appointment dates are yyyy-mm-dd
// strings in the clinic's timezone (Asia/Kolkata); deriving "today" from
// the server clock breaks when the backend is deployed in UTC — between
// 00:00 and 05:30 IST the server still thinks it is yesterday, so
// "today's appointments" shows the wrong day and public booking accepts
// yesterday. Always derive clinic calendar dates in IST.

const IST = "Asia/Kolkata";

/** yyyy-mm-dd for the given instant in Asia/Kolkata. */
export function istDateKey(d: Date = new Date()): string {
  // en-CA formats as yyyy-mm-dd.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: IST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** yyyy-mm for the given instant in Asia/Kolkata. */
export function istMonthKey(d: Date = new Date()): string {
  return istDateKey(d).slice(0, 7);
}
