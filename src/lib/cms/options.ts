/** Pick-lists used by several content types. Safe in the browser. */
import { EUROPE_AZ } from "@/lib/destinations";

export type Option = { value: string; label: string };

export const flagOptions: Option[] = [
  { label: "United Kingdom", value: "gb" },
  { label: "Europe (EU flag)", value: "eu" },
  { label: "Australia", value: "au" },
  { label: "New Zealand", value: "nz" },
  { label: "United States", value: "us" },
  { label: "Canada", value: "ca" },
  { label: "India", value: "in" },
  { label: "United Arab Emirates", value: "ae" },
  ...EUROPE_AZ.map((c) => ({ label: c.name, value: c.flag })),
];

export const timeZoneOptions: Option[] = [
  { label: "India (Asia/Kolkata)", value: "Asia/Kolkata" },
  { label: "United Kingdom (Europe/London)", value: "Europe/London" },
  { label: "UAE (Asia/Dubai)", value: "Asia/Dubai" },
];

export const serviceIconOptions: Option[] = [
  { label: "Conversation (counselling)", value: "messages" },
  { label: "Graduation cap (applications)", value: "graduation" },
  { label: "Document check (visa)", value: "file-check" },
  { label: "Award (scholarships)", value: "award" },
  { label: "Bed (accommodation)", value: "bed" },
  { label: "Plane (airport pickup)", value: "plane" },
  { label: "Briefcase (work visa)", value: "briefcase" },
  { label: "Landmark (UK onshore)", value: "landmark" },
  { label: "Globe", value: "globe" },
  { label: "Wallet (finance)", value: "wallet" },
];
