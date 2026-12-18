import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Terms of Service — MoveWell",
  description:
    "Terms for clinics using MoveWell, the physiotherapy clinic software: 7-day free trial, Basic ₹399/month, manual UPI payment, your data stays yours.",
};

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="MoveWell · Legal"
      title="Terms of Service"
      updated="18 December 2026"
      intro={
        <p>
          MoveWell is software for physiotherapy clinics in India — patients,
          appointments, PT reports, WhatsApp report sending and public booking,
          in one account per clinic. These terms are between your clinic
          (&ldquo;you&rdquo;) and MoveWell (&ldquo;we&rdquo;, operated by Nirakar
          Nanda). They are written in plain language on purpose. By registering
          a clinic or using MoveWell, you agree to them.
        </p>
      }
      sections={[
        {
          heading: "Your account",
          body: (
            <>
              <p>
                One account belongs to one clinic. The doctor who registers is the
                account owner; the owner can add assistant logins for staff who
                feed data day to day. Assistants cannot change clinic settings,
                team members, plan or billing.
              </p>
              <p>
                Every registration is reviewed before activation. We may decline a
                registration that does not look like a genuine physiotherapy
                practice. You are responsible for keeping your login details safe
                and for everything done under your clinic&rsquo;s logins — tell us
                immediately if you think an account has been compromised.
              </p>
            </>
          ),
        },
        {
          heading: "Free trial and plans",
          body: (
            <>
              <p>
                Approved clinics get a <strong>7-day free trial</strong> with every
                feature unlocked. The trial starts when we approve your clinic,
                not when you register, so waiting for approval costs you nothing.
              </p>
              <p>
                After the trial there is one paid plan: <strong>MoveWell Basic at
                ₹399 per month</strong>, also with every feature. There are no
                per-patient charges and no feature tiers.
              </p>
            </>
          ),
        },
        {
          heading: "Payment",
          body: (
            <p>
              Payment is manual for now: you pay by <strong>UPI</strong> (or bank
              transfer) and we activate or extend your Basic plan for 30 days from
              the payment date. We do not store card or UPI credentials. Prices
              are in Indian rupees and may change in future; if they do, the new
              price applies only from your next renewal and we will tell you
              before it does. Fees already paid are not refundable, except where
              the law requires it — if something goes wrong on our side, talk to
              us and we will make it right.
            </p>
          ),
        },
        {
          heading: "When a trial or plan ends",
          body: (
            <p>
              If your trial ends or a paid month lapses without renewal, your
              clinic becomes <strong>read-only</strong>: you can still sign in and
              see all your patients, appointments and reports, but adding or
              editing records pauses until you renew. <strong>Your data is never
              deleted because a plan lapsed.</strong> We email you before your
              trial ends and when it lapses.
            </p>
          ),
        },
        {
          heading: "Cancellation",
          body: (
            <p>
              You can stop using MoveWell at any time — simply do not renew, or
              ask us to cancel your clinic. On cancellation, sign-in is switched
              off. You may ask us for an export of your clinic&rsquo;s data, and
              for deletion of your clinic&rsquo;s data from our systems; we will
              complete deletion within 30 days of a confirmed request, except
              records we must keep by law (for example payment records).
            </p>
          ),
        },
        {
          heading: "Your data is yours",
          body: (
            <p>
              Patient records, appointments, reports and everything else your
              clinic enters belong to <strong>your clinic</strong>. We do not sell
              data, we do not use your patient data for advertising, and we do
              not contact your patients except through features you trigger
              (such as a WhatsApp report you choose to send, or a booking
              confirmation for a visit booked on your public page). How we handle
              personal data is described in our{" "}
              <a href="/privacy">Privacy Policy</a>.
            </p>
          ),
        },
        {
          heading: "Your responsibilities as a clinic",
          body: (
            <>
              <p>
                MoveWell is a record-keeping and clinic-management tool. It does
                not diagnose, prescribe or replace clinical judgement — treatment
                decisions remain entirely yours.
              </p>
              <ul>
                <li>
                  Obtain your patients&rsquo; consent to store their information in
                  MoveWell, as required by India&rsquo;s Digital Personal Data
                  Protection Act, 2023 (see the Privacy Policy for how roles are
                  divided).
                </li>
                <li>Enter accurate information and keep your clinic profile current.</li>
                <li>
                  Only give logins to your own staff, and remove access when staff
                  leave.
                </li>
              </ul>
            </>
          ),
        },
        {
          heading: "Acceptable use",
          body: (
            <ul>
              <li>Use MoveWell only for running your own physiotherapy practice.</li>
              <li>
                Do not attempt to access another clinic&rsquo;s data, probe or
                overload the service, or use it to send spam.
              </li>
              <li>
                Do not upload content that is unlawful or that you have no right
                to store.
              </li>
            </ul>
          ),
        },
        {
          heading: "Availability and changes",
          body: (
            <p>
              We work to keep MoveWell available and your data safe, but like any
              online service it may occasionally be down for maintenance or
              because of factors outside our control. We may improve, change or
              retire features; if a change materially reduces what your plan
              includes, we will tell you in advance. These terms may be updated —
              the current version always lives on this page with its date, and
              continuing to use MoveWell after an update means you accept it.
            </p>
          ),
        },
        {
          heading: "Liability",
          body: (
            <p>
              MoveWell is provided &ldquo;as is&rdquo;. To the extent the law
              allows, our total liability to your clinic is limited to the fees
              you paid us in the three months before the claim arose, and we are
              not liable for indirect losses such as lost profits or lost
              appointments. Nothing in these terms limits liability that cannot
              be limited by law.
            </p>
          ),
        },
        {
          heading: "Governing law and contact",
          body: (
            <p>
              These terms are governed by the laws of India. Questions, data
              requests or anything else: email us at{" "}
              <a href="mailto:support@movewell.example">support@movewell.example</a>.
            </p>
          ),
        },
      ]}
    />
  );
}
