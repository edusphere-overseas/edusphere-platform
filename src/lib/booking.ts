import { EUROPE_COUNTRIES } from "./destinations";

/**
 * Online booking of the free consultation, run by Cal.com (account "edusphere-overseas",
 * event "free-counselling"). Safe to import in the browser.
 * Change the event with NEXT_PUBLIC_CAL_LINK (e.g. "edusphere-overseas/another-event").
 */
export const BOOKING = {
  calLink: process.env.NEXT_PUBLIC_CAL_LINK || "edusphere-overseas/free-counselling",
  origin: "https://app.cal.com",
  embedScript: "https://app.cal.com/embed/embed.js",
} as const;

/** The booking page on our site, optionally with the student's country chosen */
export const bookingHref = (country?: string) => `/book${country ? `?country=${encodeURIComponent(country)}` : ""}`;

/** The same booking page on Cal.com (used if the calendar can't load on our page) */
export const bookingUrl = `https://cal.com/${BOOKING.calLink}`;

/** Our destination ids -> the options of the "Which country do you want to study in?" question on Cal.com
 * (Europe's countries are options there too) */
export const BOOKING_COUNTRIES: Record<string, string> = {
  ...Object.fromEntries(EUROPE_COUNTRIES.map((c) => [c.id, c.name])),
  uk: "United Kingdom",
  europe: "Europe",
  australia: "Australia",
  "new-zealand": "New Zealand",
  usa: "United States",
  canada: "Canada",
};
