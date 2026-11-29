/**
 * Where students can study: the five main destinations, and Europe divided into its countries.
 * Safe to import in the browser.
 *
 * A destination id is either a main destination (uk, australia, usa, canada, new-zealand) or a
 * European country (germany, ireland, france…). "europe" on its own means "Europe, country not
 * chosen yet". Forms show Europe as one choice and then ask which country (field "europe_country");
 * the portal, the staff dashboard and the enquiry inbox store the country itself.
 */
import { CATALOGUE_COUNTRIES } from "./catalogue-shared";

/** In the order students from India most often ask about them */
export const EUROPE_COUNTRIES = [
  { id: "germany", name: "Germany", flag: "de" },
  { id: "ireland", name: "Ireland", flag: "ie" },
  { id: "france", name: "France", flag: "fr" },
  { id: "netherlands", name: "Netherlands", flag: "nl" },
  { id: "italy", name: "Italy", flag: "it" },
  { id: "spain", name: "Spain", flag: "es" },
  { id: "sweden", name: "Sweden", flag: "se" },
  { id: "finland", name: "Finland", flag: "fi" },
  { id: "denmark", name: "Denmark", flag: "dk" },
  { id: "poland", name: "Poland", flag: "pl" },
  { id: "latvia", name: "Latvia", flag: "lv" },
  { id: "lithuania", name: "Lithuania", flag: "lt" },
  { id: "malta", name: "Malta", flag: "mt" },
  { id: "cyprus", name: "Cyprus", flag: "cy" },
  { id: "hungary", name: "Hungary", flag: "hu" },
  { id: "austria", name: "Austria", flag: "at" },
  { id: "switzerland", name: "Switzerland", flag: "ch" },
  { id: "belgium", name: "Belgium", flag: "be" },
  { id: "norway", name: "Norway", flag: "no" },
  { id: "portugal", name: "Portugal", flag: "pt" },
  { id: "czech-republic", name: "Czech Republic", flag: "cz" },
  { id: "estonia", name: "Estonia", flag: "ee" },
  { id: "greece", name: "Greece", flag: "gr" },
  { id: "slovakia", name: "Slovakia", flag: "sk" },
  { id: "slovenia", name: "Slovenia", flag: "si" },
  { id: "croatia", name: "Croatia", flag: "hr" },
  { id: "romania", name: "Romania", flag: "ro" },
  { id: "bulgaria", name: "Bulgaria", flag: "bg" },
  { id: "luxembourg", name: "Luxembourg", flag: "lu" },
  { id: "iceland", name: "Iceland", flag: "is" },
] as const;

export type EuropeCountry = (typeof EUROPE_COUNTRIES)[number];
export const EUROPE_IDS = EUROPE_COUNTRIES.map((c) => c.id) as string[];

/** A–Z, for drop-down lists */
export const EUROPE_AZ = [...EUROPE_COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));

export const europeCountry = (id?: string | null) => EUROPE_COUNTRIES.find((c) => c.id === id);
export const europeByName = (name?: string | null) => EUROPE_COUNTRIES.find((c) => c.name.toLowerCase() === String(name ?? "").toLowerCase());
export const isEuropeCountry = (id?: string | null) => !!europeCountry(id);

export type Destination = { id: string; name: string; flag: string; parent?: "europe" };

/** Every destination: the six course-finder countries (Europe as a whole too), then each European country */
export const ALL_DESTINATIONS: Destination[] = [
  ...CATALOGUE_COUNTRIES.map(({ id, name, flag }) => ({ id, name, flag })),
  ...EUROPE_COUNTRIES.map((c) => ({ id: c.id, name: c.name, flag: c.flag, parent: "europe" as const })),
];

export const destination = (id?: string | null) => ALL_DESTINATIONS.find((d) => d.id === id);
export const isDestination = (id?: string | null) => !!destination(id);
export const destinationName = (id?: string | null) => destination(id)?.name ?? id ?? "";
/** "the UK", "the USA", "Germany" */
export const destinationShort = (id?: string | null) =>
  ({ uk: "the UK", usa: "the USA", australia: "Australia", canada: "Canada", "new-zealand": "New Zealand", europe: "Europe" })[String(id)] ?? destinationName(id);

/** The course-finder country (and, for Europe, the country as a place filter) of a destination */
export function catalogueOf(id?: string | null): { country: string; place: string } {
  const eu = europeCountry(id);
  if (eu) return { country: "europe", place: eu.name };
  return { country: String(id ?? ""), place: "" };
}

/** The destination a form chose: "europe" plus europe_country=germany -> "germany" */
export function chosenDestination(country: string, europeCountryId?: string | null) {
  if (country === "europe" && isEuropeCountry(europeCountryId)) return String(europeCountryId);
  return country;
}

/** Destination pages: /destinations/uk, /destinations/germany */
export const destinationHref = (id: string) => `/destinations/${id}`;
