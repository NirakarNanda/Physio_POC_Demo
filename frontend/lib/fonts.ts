import { Fraunces, Instrument_Serif } from "next/font/google";

/**
 * Shared editorial serif used across the POC (landing, login, dashboard,
 * patients). Fraunces light with optical sizing — the "premium" voice of
 * the product.
 */
export const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  display: "swap",
});

/**
 * Cinematic display serif for the landing hero (Velorah-style).
 * Instrument Serif only ships in 400.
 */
export const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-display",
});
