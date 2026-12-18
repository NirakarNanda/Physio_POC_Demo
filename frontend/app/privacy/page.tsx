import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy — MoveWell",
  description:
    "How MoveWell handles clinic and patient data: your clinic owns its patient data, MoveWell processes it only to run the service, DPDP Act 2023 roles explained plainly.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="MoveWell · Legal"
      title="Privacy Policy"
      updated="18 December 2026"
      intro={
        <p>
          MoveWell is software physiotherapy clinics in India use to manage
          patients, appointments and PT reports. This policy explains, in plain
          language, what personal data we hold, why, and the choices clinics and
          patients have. It follows India&rsquo;s{" "}
          <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong>.
        </p>
      }
      sections={[
        {
          heading: "Who is responsible for what",
          body: (
            <>
              <p>
                Under the DPDP Act, roles matter, so here they are clearly:
              </p>
              <ul>
                <li>
                  <strong>Your clinic is the Data Fiduciary</strong> for your
                  patients&rsquo; data. You decide why patient information is
                  collected, you obtain each patient&rsquo;s consent, and you
                  answer patients&rsquo; questions about their data.
                </li>
                <li>
                  <strong>MoveWell is a Data Processor</strong> for patient data.
                  We store and process it only on your clinic&rsquo;s instructions,
                  to provide the service — never for our own purposes, never for
                  advertising, and we never sell it.
                </li>
                <li>
                  For your clinic&rsquo;s own account data (owner name, login
                  email, phone, billing records), MoveWell is the Data Fiduciary.
                </li>
              </ul>
            </>
          ),
        },
        {
          heading: "What data we hold",
          body: (
            <>
              <p><strong>Clinic account data</strong> — clinic name, owner doctor&rsquo;s
              name, login email, mobile number, city, address and registration
              number if you add them, plan and payment records (amount, date,
              method, reference — never card or UPI credentials), and assistant
              login details your clinic creates.</p>
              <p><strong>Patient data your clinic enters</strong> — patient name, age,
              phone, email if provided, condition/problem, treatment, session and
              appointment history, fees, and PT report details (height, weight,
              observations, advice, therapy plan). This is health-related data,
              and we treat it accordingly.</p>
              <p><strong>Public booking data</strong> — when a visitor books on a
              clinic&rsquo;s public page: name, phone, optional email, chosen
              treatment, date and time, and any message they write. It goes to
              that clinic only.</p>
              <p><strong>Technical data</strong> — sign-in sessions (a cookie that
              keeps you logged in), and audit logs of administrative actions
              (approvals, plan changes, support access) so there is always a
              record of who did what. We do not use advertising trackers.</p>
            </>
          ),
        },
        {
          heading: "Why we process it (purpose limitation)",
          body: (
            <ul>
              <li>To run your clinic account: sign-in, patients, appointments, reports, revenue.</li>
              <li>To send reports the way you choose — print, PDF, or a WhatsApp message you trigger to your patient&rsquo;s number.</li>
              <li>To run your public booking page and notify your clinic of new bookings.</li>
              <li>To email you about your account: registration, approval, trial ending, password resets.</li>
              <li>To keep the service secure and to meet legal obligations.</li>
            </ul>
          ),
        },
        {
          heading: "Consent",
          body: (
            <p>
              Because the clinic is the Data Fiduciary for patient data,{" "}
              <strong>the clinic obtains each patient&rsquo;s consent</strong> to
              store their information in MoveWell — for example at intake, in
              plain language, for the purpose of managing their treatment. A
              patient may withdraw consent through the clinic at any time; the
              clinic then deletes or stops processing that patient&rsquo;s record
              in MoveWell, and we support that through the product&rsquo;s delete
              controls and, where needed, manual assistance.
            </p>
          ),
        },
        {
          heading: "Who can see the data",
          body: (
            <>
              <ul>
                <li>
                  <strong>Your clinic&rsquo;s logins only.</strong> Every record is
                  scoped to your clinic; another clinic cannot see, search or
                  guess its way into your data.
                </li>
                <li>
                  <strong>MoveWell support (the developer)</strong> can view clinic
                  data from an admin dashboard to approve registrations, record
                  payments and help with problems. Every such access is
                  audit-logged.
                </li>
                <li>
                  <strong>Service providers</strong> that host the product (cloud
                  database and hosting, email delivery). They process data only to
                  provide that infrastructure. If your clinic enables the optional
                  Google Sheets sync, the patient rows you sync go to{" "}
                  <em>your own</em> Google Sheet under your control.
                </li>
                <li>
                  <strong>WhatsApp</strong>, only when your clinic taps send on a
                  report — the message then travels under WhatsApp&rsquo;s own
                  terms, to the number your clinic entered.
                </li>
              </ul>
              <p>We disclose data beyond this only if the law requires it.</p>
            </>
          ),
        },
        {
          heading: "Security",
          body: (
            <ul>
              <li>Passwords are stored only as strong one-way hashes (bcrypt) — we cannot read them.</li>
              <li>Password-reset and email-verification links are single-use, expire quickly, and only their hashes are stored.</li>
              <li>Clinic-scoped access on every record; assistant logins cannot reach settings, team or billing.</li>
              <li>Audit logs for administrative actions; sessions are httpOnly cookies.</li>
              <li>Patient deletion is a soft delete first, so a misclick never destroys a record.</li>
            </ul>
          ),
        },
        {
          heading: "How long we keep data",
          body: (
            <p>
              Clinic and patient data is kept while your clinic&rsquo;s account
              exists — including through trial expiry or a lapsed plan, when the
              account becomes read-only but nothing is deleted. If your clinic
              cancels and asks for deletion, we delete the clinic&rsquo;s data
              within <strong>30 days</strong> of a confirmed request, except
              records we must retain by law (such as payment records). Backups,
              where they exist, age out on their normal cycle after deletion.
            </p>
          ),
        },
        {
          heading: "Your rights",
          body: (
            <>
              <p>
                Under the DPDP Act, individuals can ask for access to their
                personal data, correction, erasure, and grievance redressal.
              </p>
              <ul>
                <li>
                  <strong>Patients:</strong> contact your clinic first — it is the
                  Data Fiduciary for your treatment data and can act directly in
                  MoveWell. If you cannot reach the clinic, write to us and we
                  will route your request.
                </li>
                <li>
                  <strong>Clinics:</strong> you can view and edit your data in the
                  product at any time, ask us for an export, or ask for deletion
                  as described above.
                </li>
              </ul>
            </>
          ),
        },
        {
          heading: "Children",
          body: (
            <p>
              MoveWell accounts are for clinics, not patients. Where a clinic
              treats a minor, the clinic is responsible for obtaining consent
              from the parent or lawful guardian, as the DPDP Act requires.
            </p>
          ),
        },
        {
          heading: "Changes and contact",
          body: (
            <p>
              If this policy changes materially, we will update this page with a
              new date and email clinic owners. Questions or grievances:{" "}
              <a href="mailto:support@movewell.example">support@movewell.example</a>.
              MoveWell is operated by Nirakar Nanda, India.
            </p>
          ),
        },
      ]}
    />
  );
}
