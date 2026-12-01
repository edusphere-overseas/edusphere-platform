/**
 * Cleaning the courses collected from institutions' own websites (web-courses.mjs), used by build.mjs
 * when it merges them into the course finder. Because it runs at every merge, it also cleans courses
 * collected before a rule was added, without reading the websites again.
 *  - tidyWebTitle: small fixes to a title (the institution's name after the course, "… Information for
 *    Employers", "Master'S", a level written twice)
 *  - isJunkWebTitle: pages about a programme or the institution (admission, documents, calendars,
 *    the university itself) rather than a programme someone applies to
 *  - dropPageTitles: one institution's titles that are page names with only a level added
 *    ("Barbara Pacini (Master's)", "Board of Auditors (Master's)"), when there are many of them
 *  - mainInstitution: when several catalogue entries share one website (a university and its faculty,
 *    a college on a university's site), the courses go to the university itself
 */
import { credential, subjectOf } from "./web-courses.mjs";

// the institution's name after the course: "… : Thompson Rivers University", "… | University Lübeck", "… / Media University"
// (a separator with spaces, or a colon; no brackets in the name, so "(BSc)" endings stay)
const INSTITUTION_TAIL = /(?:\s*:\s+|\s+(?:\/\/?|&vert;|\||<|–|—)\s+)[^:/|<–—()]*\b(universit\p{L}*|college|hochschule|faculty|TH|TU)\b[^:/|<–—()]*$/iu;

export function tidyWebTitle(title) {
  return String(title)
    .replace(/\s+(?:WEX\s+|Co-op\s+)?Information for Employers\b/gi, "")
    .replace(INSTITUTION_TAIL, "")
    .replace(/\s+[A-Z]{2,5} Faculty of [A-Z][a-z]+$/, "")
    .replace(/\s+The [A-Z][\p{L} ]*University[\p{L} ]*$/u, "")
    .replace(/(\p{L})'S\b/gu, "$1's")
    .replace(/\((Bachelors|Masters)\)\s*\(\1\)$/i, "($1)")
    .replace(/\s+/g, " ")
    .trim();
}

// A page about something around the programme, not the programme
const JUNK = [
  /\?/,
  /^(how|what|why|when|where|who|your|our|am i|advancing|discover|explore|find|browse|choose|apply|applying|admission|admissions|conditions|requirements|call for|about|advice|dr|prof|professor|deputy|disciplinary|rector|the italian|academic experience|certificates and|alphabetical|download|exam|cards of|cooperation|standalone|weekend|fall|spring|winter|summer)\b/i,
  /\b(admission|admissions|diploma supplement|final exam|examination|transcript|fellowship|academic year|board of|committees?|language centre|differences between|personal academic|calendari?|schedule|results|required courses)\b/i,
  // a language-test page: "TCF-TP Certification"
  /\b[A-Z]{2,5}(-[A-Z]{2,5})? [Cc]ertification\b/,
  /\bfaculty$/i,
  /\b(portfolio renewal|\d(st|nd|rd|th) cycle\))/i,
  // a news story: "MSc students brought their case studies to a wind farm"
  /\b(students|graduates|alumni)\s+(brought|visit\w*|won|win|took|present\w*|shar\w*|celebrat\w*|travel\w*|met|join\w*)\b/i,
  // a school's name, not a programme: "Donald J. Smith School of Building Technology and Design"
  /^(the\s+)?(\p{Lu}[\p{L}.']*\s+){1,4}School of\b/u,
  // a list of programmes: "MSc Geology Courses", "Bachelor of Social Work, Programs", "Bachelor's degree programmes"
  /\b(courses|programs|programmes)\s*(\(|,|$)/i,
];

const SUBJECT_ACRONYMS = new Set(["IT", "AI", "ICT", "HR", "MBA", "STEM", "UX", "UI", "GIS", "ECE", "BSN", "CPA", "EU", "MIM", "MSW", "VR", "AR", "ML", "CAD", "CNC", "HVAC", "ESL", "TESOL", "PR", "EMBA", "PPE"]);
const INSTITUTION_WORDS = /^(universit\p{L}*|college|hochschule|technische|school|the|of|de|der|di|du|la|le|and|for)$/iu;

export function isJunkWebTitle(title, uniName) {
  const t = String(title);
  if (JUNK.some((re) => re.test(t))) return true;
  const subject = subjectOf(t);
  if (!/\p{L}{3}/u.test(subject)) return true;
  // the institution itself: "University of Valencia (Masters)", "KIT (Master's)", "UAB Barcelona (Bachelors)", "Temple University (MFA)"
  const uniWords = new Set(String(uniName).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  const words = subject.split(/\s+/).filter(Boolean);
  const named = (w) => uniWords.has(w.toLowerCase()) || INSTITUTION_WORDS.test(w);
  const initials = (w) => /^[A-Z]{2,6}$/.test(w) && !SUBJECT_ACRONYMS.has(w);
  // (every word is the institution's, and it's its initials or "University"…, or the name with only a level added:
  // "KIT (Master's)", "Mount Allison (Bachelor of Arts)"; "Bachelor of Technology" at an institute of technology,
  // or "LLB in European Law" at a European law school, stays)
  const levelOnly = /^(.*?)\s*\(([^()]*)\)$/.exec(t);
  const nameWithLevel = !!levelOnly && !!credential(levelOnly[2]) && !credential(levelOnly[1]);
  if (words.every((w) => named(w) || initials(w)) && (words.some((w) => initials(w) || /^universit|^hochschule|^college$/iu.test(w)) || (nameWithLevel && words.length >= 2))) return true;
  return false;
}

const GENERIC_LEVEL = /^(master's|masters|master|bachelor's|bachelors|bachelor|diploma)$/i;

/** "Board of Auditors (Master's)" -> "Board of Auditors"; null when the title isn't a page name with only a level added */
export function pageNameWithLevel(title) {
  const m = String(title).match(/^(.*?)\s*\(([^()]*)\)$/);
  if (!m || !GENERIC_LEVEL.test(m[2].trim()) || credential(m[1])) return null;
  const before = m[1].trim();
  return before.split(/\s+/).length <= 3 ? before : null;
}

/**
 * One institution's rows ([title, …]): when at least 5 of its titles are short page names with only a
 * level added and no recognisable subject, and they're over a third of such titles, the site's people,
 * office and guide pages were read as courses: drop those.
 */
export function dropPageTitles(rows, subjectOfTitle) {
  const named = rows.filter((r) => pageNameWithLevel(r[0]) !== null);
  const odd = named.filter((r) => subjectOfTitle(pageNameWithLevel(r[0])) === "other");
  if (odd.length < 5 || odd.length / named.length < 0.35) return rows;
  const drop = new Set(odd);
  return rows.filter((r) => !drop.has(r));
}

const SUB_UNIT = /\b(faculty|school of|department|institute of|centre|center|campus|biozentrum|groupement)\b|\bat\b/i;

/** The main institution among entries that share a website: not a faculty or campus, the biggest, then the shortest name */
export function mainInstitution(members) {
  return [...members].sort(
    (a, b) => (SUB_UNIT.test(a.n) ? 1 : 0) - (SUB_UNIT.test(b.n) ? 1 : 0) || (b.k || 0) - (a.k || 0) || String(a.n).length - String(b.n).length,
  )[0];
}
