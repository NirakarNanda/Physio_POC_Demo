# Design references — saved for later, do NOT build yet

## Cura patient profile (saved 2026-12-11, user: "great UI, we can use it somewhere but not now")

Image: `cura-patient-profile.png` (screenshot of the "Cura" app patient profile).

### What makes it great — the pattern to reuse later
- **Patient profile page layout:** left column is a full-body anatomical visual
  (translucent body with highlighted organs) with organ callouts pinned to it
  (Lungs — SpO2 97%, Normal; Heart — BP 168/104, High; Kidneys — eGFR test
  due, Watch) + system tabs underneath (All systems / Heart / Kidneys / Lungs).
- **Top stat cards:** AI risk score (86/100, High badge, trend line), Blood
  group (B+ with "can receive" compatibility chips), Weight (82 kg, trend
  "↓ 2.2 kg in 12 wks").
- **Charts as soft gradient cards:** Resting heart rate (area chart, lavender),
  Blood pressure (waveform, blue) with target markers and day labels.
- **Medication adherence:** 86% of doses this week, per-drug rows with a
  weekly pill grid (✓/✗ per day).
- **Recent labs list:** eGFR, LDL cholesterol, HbA1c with values + units + dates.
- **Top nav:** Today / Patients / Alerts (badge 7) / Visits / Ask Cura +
  manager profile chip.
- **Style:** light, soft glass cards, pastel gradients (lavender, blue, mint),
  generous rounding, clean sans type, calm clinical feel — no harsh colours.

### Where it fits in MoveWell (later, on the user's cue)
- The **patient detail/profile view** — when opening a patient, show this style
  of profile: body visual with the treated areas highlighted (the physio
  equivalent of the organ callouts), vitals/progress stat cards, session
  charts, exercise adherence grid, recent assessments.
- Do NOT rebuild the current patients page into this now. This is a reference
  for a future patient-profile redesign.
