import localFont from "next/font/local";

/**
 * Shared editorial serif used across the POC (landing, login, dashboard,
 * patients). Fraunces light with optical sizing — the "premium" voice of
 * the product.
 *
 * Self-hosted (variable woff2, latin subset) so the production build works
 * offline / behind proxies — next/font/google fetches at build time and
 * fails without network, as it did on the premium clinic site.
 */
export const fraunces = localFont({
  src: [
    { path: "../app/fonts/Fraunces-var.woff2", style: "normal" },
    { path: "../app/fonts/Fraunces-var-italic.woff2", style: "italic" },
  ],
  weight: "300 700",
  display: "swap",
});

/**
 * Cinematic display serif for the landing hero (Velorah-style).
 * Instrument Serif only ships in 400. Self-hosted, same reason as above.
 */
export const instrumentSerif = localFont({
  src: [
    { path: "../app/fonts/InstrumentSerif-Regular.woff2", style: "normal" },
    { path: "../app/fonts/InstrumentSerif-Italic.woff2", style: "italic" },
  ],
  weight: "400",
  display: "swap",
  variable: "--font-display",
});
