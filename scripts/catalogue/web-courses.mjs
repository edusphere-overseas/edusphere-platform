#!/usr/bin/env node
/**
 * Collects courses for Canada, New Zealand and Europe from the institutions' own websites, for the
 * course finder. None of these countries publishes one open list of the courses international students
 * can apply to, so each institution's public course pages are read the way a search engine reads them:
 * through the site's sitemap (and, when that has few course pages, the links from its home page).
 *
 * Run by .github/workflows/web-courses.yml, one shard per job; build.mjs ("web") then merges the
 * results into courses-canada.json, courses-new-zealand.json and courses-europe.json.
 * Reads institutions and websites from data/catalogue/universities.json (Canadian websites come from
 * scripts/catalogue/ca-websites.json, because the IRCC list has none) and writes
 * data/catalogue/web/<canada | new-zealand | europe-germany …>.json:
 *   { generatedAt, universities: { [id]: { name, site, at, via, pages, courses: [[title, level, months, fee, url, currency?]], note } } }
 *
 * Polite by design, like uk-masters.mjs: follows robots.txt (rules and Crawl-delay), one page at a time
 * per site with a pause between pages, names itself in its user agent, and stops at sites that block
 * automated visitors (it never tries to get past a bot check). It keeps facts only: the course name,
 * level, length, the international tuition fee when the page states it, and the link to the page.
 * In Europe only English-language pages are read (courses taught in English). An institution that
 * can't be read this time keeps its previous list.
 *
 * Usage: node scripts/catalogue/web-courses.mjs <shard> [name filter]
 *   shards: canada, new-zealand, eu-de, eu-south, eu-west, eu-north, eu-east, or europe:<Country>[,<Country>]
 * Environment: MAX_PAGES (per institution, default 160), DELAY_MS (1000), CONCURRENCY (16), MINUTES (120),
 *              WEB_OUT (folder to write to; previous results are always read from data/catalogue/web)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";

const OUT = path.resolve("data/catalogue");
const WEB = path.join(OUT, "web");
// where this run writes its files (the workflow uploads only these): default, next to the previous ones
const WEB_OUT = path.resolve(process.env.WEB_OUT || WEB);
const BOT = "EdusphereCourseFinder";
const UA = `Mozilla/5.0 (compatible; ${BOT}/1.0; +https://edusphere-platform-orcin.vercel.app/course-finder; edusphereoverseastech@gmail.com)`;
const MAX_PAGES = Number(process.env.MAX_PAGES || 160);
const DELAY = Number(process.env.DELAY_MS || 1000);
const CONCURRENCY = Number(process.env.CONCURRENCY || 16);
const DEADLINE = Date.now() + Number(process.env.MINUTES || 120) * 60_000;
const log = (...a) => console.log("[web-courses]", ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const SHARDS = {
  canada: { country: "canada" },
  "new-zealand": { country: "new-zealand" },
  "eu-de": { country: "europe", places: ["Germany"] },
  "eu-south": { country: "europe", places: ["Italy", "Spain", "Portugal", "Greece", "Malta", "Cyprus"] },
  "eu-west": { country: "europe", places: ["France", "Belgium", "Netherlands", "Luxembourg", "Ireland", "Switzerland", "Austria"] },
  "eu-north": { country: "europe", places: ["Sweden", "Finland", "Denmark", "Norway", "Iceland", "Estonia", "Latvia", "Lithuania"] },
  "eu-east": { country: "europe", places: ["Poland", "Czech Republic", "Slovakia", "Hungary", "Romania", "Bulgaria", "Croatia", "Slovenia"] },
};

/** "Czech Republic" -> "czech-republic" */
export const slug = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** The output file for an institution: canada, new-zealand, europe-germany… */
export const fileKey = (u) => (u.c === "europe" ? `europe-${slug(u.r || "other")}` : u.c);

// countries where pages are in English by default
const ENGLISH_DEFAULT = new Set(["Ireland", "Malta", "Cyprus"]);

// ---------------------------------------------------------------------------
// Fetching, one request at a time per host, following robots.txt (as in uk-masters.mjs)
// ---------------------------------------------------------------------------

class Blocked extends Error {}

const hosts = new Map();

function ruleRe(p) {
  const anchored = p.endsWith("$");
  const body = (anchored ? p.slice(0, -1) : p)
    .split("*")
    .map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

export function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let cur = null;
  let lastWasAgent = false;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "sitemap") {
      if (val) sitemaps.push(val);
      continue;
    }
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) groups.push((cur = { agents: [], rules: [], delay: 0 }));
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if ((key === "allow" || key === "disallow") && val) cur.rules.push({ allow: key === "allow", path: val, re: ruleRe(val) });
    if (key === "crawl-delay") cur.delay = Number(val) || 0;
  }
  const bot = BOT.toLowerCase();
  const mine = groups.find((g) => g.agents.some((a) => a !== "*" && bot.includes(a))) ?? groups.find((g) => g.agents.includes("*"));
  return { sitemaps, rules: mine?.rules ?? [], delay: mine?.delay ?? 0 };
}

export function allowed(rules, pathAndQuery) {
  let best = null;
  for (const r of rules) {
    if (!r.re.test(pathAndQuery)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return !best || best.allow;
}

const isChallenge = (status, text) =>
  (status === 403 || status === 429 || status === 503) && /just a moment|cf-chl|challenge-platform|attention required|captcha|access denied|incapsula|perimeterx/i.test(text.slice(0, 20000));

async function rawGet(url, accept) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: { "user-agent": UA, accept, "accept-language": "en-GB,en;q=0.8" },
    signal: AbortSignal.timeout(30_000),
  });
  let buf = Buffer.from(await res.arrayBuffer());
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    try {
      buf = gunzipSync(buf);
    } catch {
      /* not gzip after all */
    }
  }
  if (buf.length > 4_000_000) buf = buf.subarray(0, 4_000_000);
  return { status: res.status, url: res.url, type: res.headers.get("content-type") || "", text: buf.toString("utf8") };
}

async function hostState(host, protocol) {
  let h = hosts.get(host);
  if (h) {
    await h.ready;
    return h;
  }
  h = { robots: { sitemaps: [], rules: [], delay: 0 }, next: 0, chain: Promise.resolve(), blocked: false, ready: null };
  hosts.set(host, h);
  h.ready = (async () => {
    try {
      const r = await rawGet(`${protocol}//${host}/robots.txt`, "text/plain,*/*");
      if (isChallenge(r.status, r.text)) h.blocked = "bot check";
      else if (r.status === 200 && !/<html/i.test(r.text.slice(0, 500))) h.robots = parseRobots(r.text);
      else if (r.status >= 500) h.blocked = `robots.txt ${r.status}`;
    } catch (e) {
      h.blocked = `robots.txt: ${e.message}`;
    }
  })();
  await h.ready;
  return h;
}

async function get(url, accept = "text/html,application/xhtml+xml") {
  const u = new URL(url);
  const h = await hostState(u.host, u.protocol);
  if (h.blocked) throw new Blocked(`${u.host}: ${h.blocked}`);
  if (!allowed(h.robots.rules, u.pathname + u.search)) return null;
  const run = h.chain.then(async () => {
    const wait = h.next - Date.now();
    if (wait > 0) await sleep(wait);
    try {
      const r = await rawGet(url, accept);
      if (isChallenge(r.status, r.text)) {
        h.blocked = "bot check";
        throw new Blocked(`${u.host}: bot check`);
      }
      return r;
    } finally {
      h.next = Date.now() + Math.max(DELAY, Math.min(h.robots.delay, 10) * 1000);
    }
  });
  h.chain = run.catch(() => {});
  return run;
}

// ---------------------------------------------------------------------------
// Finding course pages
// ---------------------------------------------------------------------------

const AWARD_TOKENS = new Set([
  "msc", "ma", "mba", "meng", "llm", "mph", "mfa", "med", "mdes", "masc", "march", "mres", "mcs", "mpp", "mfin", "macc", "msw", "mim",
  "bsc", "ba", "bba", "beng", "bcom", "bcomm", "bfa", "bdes", "llb", "bed", "bscn", "bn", "bhsc", "bas", "bcs", "bmus", "bit",
  "bachelor", "bachelors", "master", "masters", "diploma", "pgdip", "gdip", "certificate",
]);
const COURSE_SECTION =
  /(^|[/_.-])(courses?|programmes?|programs?|degrees?|study|studies|studying|education|academics?|majors?|future-students?|prospective-students?|qualifications?|subjects?|offerings?|program-finder|programme-finder|catalogue|fulltime|full-time-programs?|explore-programs|programs-of-study|areas-of-study|program-search)([/_.-]|$)/;
const LEVEL_SECTION =
  /(^|[/_.-])(undergraduate|undergrad|graduate|postgraduate|postgrad|masters?|bachelors?|msc|diplomas?|certificates?|graduate-certificates?|degree-programmes?|degree-programs?|full-time|ug|pg|international-masters?)([/_.-]|$)/;
const SKIP =
  /(^|[/_-])(news|releases|press-releases|announcements|events?|blogs?|stories|staff|people|profiles?|faculty-members?|directory|research|phd|doctoral|doctorate|alumni|search|tags?|category|fees?|tuition|funding|scholarships?|bursar(y|ies)|open-days?|open-house|how-to-apply|applicants|offer-holders?|entry-requirements|admission-requirements|requirements|deadlines|student-life|campus-life|accommodation|housing|residence|countries|country|modules?|courses?-descriptions?|course-outlines?|webinars?|video|podcasts?|jobs|careers-services|vacancies|press|media-releases|campaigns?|testimonials?|ambassadors?|contact|continuing-education|continuing-studies|ce|part-time|online|online-learning|distance(-learning)?|e-learning|micro-?credentials?|short-courses?|summer(-school)?|winter-school|exchange|erasmus|study-abroad|language-courses?|executive(-education)?|corporate|apprenticeships?|login|cart|calendar|timetables?|sitemap|privacy|cookies?|legal|library|policies)([/_-]|$)/;
const OTHER_LANGUAGE = /^\/(de|fr|it|es|nl|sv|se|fi|da|dk|no|nb|nn|pl|cs|cz|sk|hu|ro|bg|hr|sl|si|pt|el|gr|et|ee|lv|lt|is|ca|eu|gl|ru|uk|ar|zh|cn|ja|ko|tr)(?:[-_][a-z]{2})?(\/|$)/i;
const ENGLISH_PATH = /(^\/en(?:[-_][a-z]{2})?(\/|$)|\/english\/|\/en\/)/i;
// addresses about something other than a programme someone can apply to
const NOT_PROGRAMME_PATH =
  /(^|[-_/])(pre-?masters?|premaster|thesis|theses|prize|winners?|intro|days?|tools?|comparison|career-tracks?|enrol|enroll|enrolment|minors?|electives?|orientation|preparing|portal|writing|coaching|tours?|practical-matters|\d(st|nd|rd|th)-year|year-\d|contract-education|post-academic|professionals?|engd|testimonials?|stories|blog|news|alumni|ambassadors?|faq|requirements|deadlines|scholarships?|fees|tuition|funding|visa|housing|accommodation|webinars?|open-days?|events?|exchange|summer|winter|short|online|part-time|distance)([-_/]|$)/;
const INDEX_WORDS = /^(courses?|programmes?|programs?|index|a-z|az|list|all|search|find-a-course|course-finder|program-finder|subjects?|study|studies|undergraduate|graduate|postgraduate|masters?|bachelors?|diplomas?|certificates?|degrees?|overview|home|default)$/;
const GENERIC =
  /^(how|when|what|why|where|who|after|before|applying|apply|support|admissions?|meet|contact|health|wellbeing|teaching|student|students|research|aims|structure|overview|entry|careers?|funding|faq|faqs|life|living|visit|open|choosing|information|guide|international|english|language|pathways?|subject|subjects|degree-types|types|our|explore|discover|why-study|study-at|studying-at|future|prospective|tuition|costs?|fees?|financial|scholarships?|housing|campus|events?|news|admission)\b/;

function slugTokens(pathname) {
  const segs = pathname.toLowerCase().split("/").filter(Boolean);
  const last = (segs[segs.length - 1] || "").replace(/\.(html?|aspx|php|jsp)$/, "");
  return { segs, last, tokens: last.split(/[-_.]+/).filter(Boolean) };
}

/** 2 = course page with an award in its address, 1 = looks like a course page, 0 = not a course */
export function candidateScore(url, europe = false) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return 0;
  }
  if (u.search || /\.(pdf|jpe?g|png|gif|svg|webp|docx?|xlsx?|pptx?|zip|mp4|mp3|xml|json|ics|css|js)$/i.test(u.pathname)) return 0;
  const p = u.pathname.toLowerCase();
  if (SKIP.test(p) || NOT_PROGRAMME_PATH.test(p)) return 0;
  if (europe && OTHER_LANGUAGE.test(p)) return 0;
  const { segs, last, tokens } = slugTokens(u.pathname);
  if (!last || INDEX_WORDS.test(last) || /^\d+$/.test(last) || segs.length > 7) return 0;
  const award = tokens.some((t) => AWARD_TOKENS.has(t)) || /^(masters?|bachelors?)-(of|in|programme|program|degree)/.test(last);
  const where = `/${u.host.toLowerCase().split(".").slice(0, -2).join("/")}${p}`;
  const level = LEVEL_SECTION.test(where);
  const course = COURSE_SECTION.test(where);
  const named = tokens.length >= 2 && !GENERIC.test(last) && !segs.some((x, i) => i > 0 && i < segs.length - 1 && GENERIC.test(x) && !COURSE_SECTION.test(`/${x}/`));
  if (award && (level || course) && tokens.length >= 2) return 2 + (level && course ? 0.3 : 0);
  if ((course || level) && named && segs.length >= 2) return 1 + (level && course ? 0.3 : 0);
  return 0;
}

const decode = (s) =>
  String(s || "")
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&nbsp;|&#160;|&#xa0;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&#x27;|&rsquo;|&lsquo;|&#8217;|&#8216;|&apos;/g, "'")
    .replace(/&quot;|&ldquo;|&rdquo;|&#8220;|&#8221;/g, '"')
    .replace(/&ndash;|&#8211;|&mdash;|&#8212;/g, "–")
    .replace(/&euro;|&#8364;|&#x20ac;/gi, "€")
    .replace(/&pound;|&#163;/gi, "£")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)));

async function sitemapUrls(origin, robots) {
  const queue = robots.sitemaps.length ? [...robots.sitemaps] : [`${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`];
  const score = (s) =>
    (/course|program|degree|study|master|bachelor|undergrad|graduate|education|\/en[/_-]|english/i.test(s) ? 2 : 0) -
    (/news|event|blog|staff|people|profile|research|image|video|media|archive|post-sitemap|author|tag|\/(de|fr|it|es|nl|sv|fi|da|pl)[/_-]/i.test(s) ? 2 : 0);
  const seen = new Set();
  const urls = new Set();
  let files = 0;
  while (queue.length && files < 50 && urls.size < 300_000 && Date.now() < DEADLINE) {
    queue.sort((a, b) => score(b) - score(a));
    const sm = queue.shift();
    if (seen.has(sm)) continue;
    seen.add(sm);
    if (score(sm) < 0 && files > 5) continue;
    let r;
    try {
      r = await get(sm, "application/xml,text/xml,*/*");
    } catch (e) {
      if (e instanceof Blocked) throw e;
      continue;
    }
    if (!r || r.status !== 200) continue;
    files++;
    const locs = [...r.text.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map((m) => decode(m[1]).trim());
    if (/<sitemapindex/i.test(r.text)) queue.push(...locs);
    else locs.forEach((l) => urls.add(l));
  }
  return { urls: [...urls], files };
}

const FOLLOW = /programs?|programmes?|courses?|degrees?|study|master'?s|bachelor'?s|undergraduate|graduate|postgraduate|diplomas?|certificates?|a-z|find a (course|program)|explore|english/i;
const NO_FOLLOW = /research|phd|doctoral|news|events?|blog|online|distance|continuing|short courses?|summer|exchange|alumni|staff|jobs|careers? services|accommodation|housing|scholarship|fees|tuition|library|login|apply now/i;

async function linkUrls(starts, base, europe) {
  const found = new Set();
  const visited = new Set();
  let budget = 40;
  let level = starts.map((u) => [u, 10]);
  for (let depth = 0; depth < 4 && level.length && budget > 0; depth++) {
    const next = [];
    level.sort((a, b) => b[1] - a[1]);
    for (const [url] of level) {
      if (budget <= 0 || Date.now() > DEADLINE) break;
      if (visited.has(url)) continue;
      visited.add(url);
      budget--;
      let r;
      try {
        r = await get(url);
      } catch (e) {
        if (e instanceof Blocked && url === starts[0]) throw e;
        continue;
      }
      if (!r || r.status !== 200 || !/html/i.test(r.type)) continue;
      for (const m of r.text.matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,300}?)<\/a>/gi)) {
        let href;
        try {
          href = new URL(decode(m[1]), r.url);
        } catch {
          continue;
        }
        if (!/^https?:$/.test(href.protocol) || !sameSite(href.host, base)) continue;
        href.hash = "";
        const h = href.toString();
        found.add(h);
        const text = decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
        const words = `${text} ${href.pathname.replace(/[-_/]/g, " ")}`;
        if (europe && OTHER_LANGUAGE.test(href.pathname)) continue;
        if (!href.search && FOLLOW.test(words) && !NO_FOLLOW.test(words) && candidateScore(h, europe) < 2) {
          const score =
            (/a-z|a to z|all (programs|programmes|courses|degrees)|find a (course|program)|program finder|programme finder|degree programmes|study programmes/i.test(words) ? 3 : 0) +
            (/master'?s|bachelor'?s|undergraduate|graduate|postgraduate|diplomas?/i.test(words) ? 2 : 0) +
            (europe && /english|\/en\b|international/i.test(words) ? 2 : 0) +
            (/programs?|programmes?|courses?/i.test(words) ? 1 : 0);
          next.push([h, score]);
        }
      }
    }
    level = [...new Map(next.map((x) => [x[0], x])).values()].filter(([u]) => !visited.has(u)).slice(0, 60);
  }
  return [...found];
}

// ---------------------------------------------------------------------------
// Reading a course page
// ---------------------------------------------------------------------------

/** Awards in a title or a credential line, strongest first. Each returns [level, short label]. */
const CREDENTIALS = [
  [/\b(Ph\.?\s?D\.?|Doctor of Philosophy|Doctorate|Doctoral (programme|program|degree)|DPhil)\b/i, "doctorate"],
  [/\b(Ontario College Graduate Certificate|Graduate Certificate|Graduate Diploma|Post[- ]?graduate (Certificate|Diploma)|Post[- ]?baccalaureate (Certificate|Diploma)|Post[- ]?degree (Certificate|Diploma)|PG ?Dip(loma)?|PG ?Cert(ificate)?|PGDip|PGCert)\b/i, "pgcert"],
  [/(\bMaster(?:'s|s)?(?= of\b| in\b| programme| program| degree| \(|$)|\bMaster's\b|\bM\.\s?Sc\.?|\bMSc\b|\bM\.A\.|\bMA\b(?![a-z])|\bMBA\b|\bM\.\s?Eng\.?|\bMEng\b|\bLL\.?M\.?(?![a-z])|\bMPH\b|\bMArch\b|\bMFA\b|\bMEd\b|\bMPA\b|\bMDes\b|\bMASc\b|\bMCS\b|\bMPP\b|\bMFin\b|\bMAcc\b|\bMSW\b|\bMScN\b|\bMiM\b|\bMIM\b|\bMRes\b|\bMMus\b)/, "master"],
  [/(\bBachelor(?:'s|s)?(?= of\b| in\b| programme| program| degree| \(|$)|\bBachelor's\b|\bHonours Bachelor\b|\bB\.\s?Sc\.?|\bBSc\b|\bB\.A\.|\bBA\b(?![a-z])|\bBBA\b|\bB\.\s?Eng\.?|\bBEng\b|\bBCom\b|\bBComm\b|\bBBus\b|\bBFA\b|\bBDes\b|\bBEd\b|\bLL\.?B\.?(?![a-z])|\bBScN\b|\bBHSc\b|\bBArch\b|\bBMus\b|\bBCS\b|\bBAS\b|\bBaccalaureate\b)/, "bachelor"],
  [/\b(Ontario College Advanced Diploma|Advanced Diploma|Ontario College Diploma|Ontario College Certificate|New Zealand Diploma|Associate Degree|Associate of (Arts|Science)|Diploma)\b/i, "diploma"],
];

const CRED_ALL = new RegExp(CREDENTIALS.map(([re]) => re.source).join("|"), "gi");
/** What's left of a title without its award words: "Master of Science (M.Sc.)" -> "" */
export const subjectOf = (t) =>
  String(t)
    .replace(CRED_ALL, " ")
    .replace(/[()/,&+:.'’-]|\b(and|with|of|in|science|sciences|arts|programme|programmes|program|programs|degree|honours|hons|joint|double|dual|international)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
const hasSubject = (t) => /[a-z]{3}/i.test(subjectOf(t));

export function credential(text) {
  for (const [re, level] of CREDENTIALS) {
    const m = String(text).match(re);
    if (m) return { level, label: m[0].replace(/\s+/g, " ").trim() };
  }
  return null;
}

const NOT_A_PROGRAMME =
  /\b(scholarships?|funding|fees|tuition|open days?|open house|webinars?|events?|alumni|news|applicants|offer holders?|how to apply|apply now|meet|stories|profiles?|ambassadors?|testimonials?|credits?|modules?|course maps?|handbooks?|regulations|requirements|deadlines|exchange|erasmus|summer school|winter school|short courses?|micro-?credentials?|continuing (education|studies)|online|distance|part[- ]time only|apprenticeships?|language courses?|preparatory|foundation year|pathway|transfer|faq|overview of|list of|all (programs|programmes|courses)|our (programs|programmes|courses)|search|explore|application|applying|instructions|proposed|new program|plan|planning|practicum|placement|minors?|electives?|licen[cs]es?|limited|at a glance|info session|information session|orientation|handbook|policy|report|award winners?|convocation|graduation|graduates|thesis|theses|topics|days?|level|why|chose|choose|choosing|studying|guide|authentication|introducing|introduces|launch(es|ed)?|team|pass rate|students? (story|stories|blog)|from .{2,30} to .{2,30}|post-master|alumni|ranking|rankings|webinar|tour|fair|to degree|degree completion|bridging|common first year|first year)\b/i;
/** Most programme pages talk about several of these; news stories, blogs and guides rarely do. */
const SIGNALS = [
  /\b(duration|length of (study|the programme|the program)|years? full[- ]time|semesters?|full[- ]time)\b/i,
  /\b(entry|admission|admissions) requirements|\beligibility\b|\brequirements\b/i,
  /\b(tuition|fees?)\b/i,
  /\b(ects|credits?|credit points|study points)\b/i,
  /\b(apply|application deadline|how to apply|intakes?|start dates?|starts in|admission)\b/i,
  /\b(curriculum|programme structure|program structure|courses|modules|study plan|what you('ll| will) (study|learn)|specialisations?|specializations?)\b/i,
  /\b(careers?|job prospects|graduates go on|employment|career opportunities)\b/i,
];
const ONLINE = /\b(online|distance learning|distance-learning|by distance|e-learning|blended online|fully online)\b/i;
export const PART_TIME = /^(?!.*full[- ]time).*(\bpart[- ]time\b|\(DL\)|\bdistance\b)/i;

const stripTags = (html) =>
  decode(
    html
      .replace(/<(script|style|noscript|svg|template|nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();

function meta(html, prop) {
  const m =
    html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`, "i")) ||
    html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`, "i"));
  return m ? decode(m[1]) : "";
}

function jsonLdCourse(html) {
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try {
      data = JSON.parse(m[1].trim());
    } catch {
      continue;
    }
    const stack = [data];
    while (stack.length) {
      const x = stack.pop();
      if (!x || typeof x !== "object") continue;
      if (Array.isArray(x)) {
        stack.push(...x);
        continue;
      }
      const t = [].concat(x["@type"] || []).join(" ");
      if (/Course|EducationalOccupationalProgram/i.test(t) && typeof x.name === "string") return x;
      if (x["@graph"]) stack.push(x["@graph"]);
    }
  }
  return null;
}

const SITE_WORDS = /universit|college|polytechnic|institute|hochschule|école|ecole|school of|faculty|^study\b|^studies\b|^programmes?$|^programs?$|^courses?$|course finder|program finder|\.ca\b|\.nz\b|\.de\b|\.edu\b|^[A-Z]{2,6}$/i;

export function cleanTitle(raw) {
  let t = decode(String(raw || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  const parts = t.split(/\s+[|–—]\s+|\s+-\s+|\s+::\s+|\s+»\s+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length > 1) {
    // "Informatics - Master of Science (M.Sc.) - TUM" -> "Informatics (Master of Science)"
    const both = parts.find((x) => credential(x) && hasSubject(x) && !SITE_WORDS.test(subjectOf(x)));
    const credOnly = parts.find((x) => credential(x) && !hasSubject(x));
    const subj = parts.find((x) => !credential(x) && !SITE_WORDS.test(x));
    t = both || (credOnly && subj ? `${subj} (${credOnly.replace(/\s*\([^)]*\)/g, "").trim()})` : "") || subj || parts[0];
  }
  const commas = t.split(/,\s+/);
  if (commas.length > 2 && commas.slice(1).some((x) => SITE_WORDS.test(x) || /school|programmes|faculty|department/i.test(x))) t = commas[0];
  return t
    .replace(/\(?\b(20\d\d([/-]\d{2,4})?|fall|winter|spring|september|january|february|october)\s*(entry|start|intake|admission)\)?/gi, " ")
    .replace(/\b(program|programme|course) (details|overview|information)\b\s*:?/gi, " ")
    .replace(/(\S)\((?=[A-Z])/g, "$1 (")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\b(\w+) \1\b/g, "$1")
    .replace(/\s*\/\s*overview$/i, "")
    .replace(/\s+(at a glance|overview|program overview|programme overview)$/i, "")
    .replace(/^\W+|[\s,:;–-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const CURRENCIES = [
  ["EUR", /€\s?(\d{1,3}(?:[.,\s]\d{3})+|\d{3,6})(?:[.,]\d\d)?|(\d{1,3}(?:[.,\s]\d{3})+|\d{3,6})(?:[.,]\d\d)?\s?(?:€|EUR\b|euros?\b)|EUR\s?(\d{1,3}(?:[.,\s]\d{3})+|\d{3,6})/gi],
  ["CHF", /CHF\s?(\d{1,3}(?:[.,'\s]\d{3})+|\d{3,6})|(\d{1,3}(?:[.,'\s]\d{3})+|\d{3,6})\s?CHF\b/gi],
  ["SEK", /SEK\s?(\d{1,3}(?:[.,\s]\d{3})+|\d{4,7})|(\d{1,3}(?:[.,\s]\d{3})+|\d{4,7})\s?(?:SEK\b|kr\b|kronor\b)/gi],
  ["NOK", /NOK\s?(\d{1,3}(?:[.,\s]\d{3})+|\d{4,7})|(\d{1,3}(?:[.,\s]\d{3})+|\d{4,7})\s?NOK\b/gi],
  ["DKK", /DKK\s?(\d{1,3}(?:[.,\s]\d{3})+|\d{4,7})|(\d{1,3}(?:[.,\s]\d{3})+|\d{4,7})\s?DKK\b/gi],
  ["PLN", /PLN\s?(\d{1,3}(?:[.,\s]\d{3})+|\d{3,6})|(\d{1,3}(?:[.,\s]\d{3})+|\d{3,6})\s?(?:PLN\b|zł)/gi],
  ["CZK", /CZK\s?(\d{1,3}(?:[.,\s]\d{3})+|\d{4,7})|(\d{1,3}(?:[.,\s]\d{3})+|\d{4,7})\s?(?:CZK\b|Kč)/gi],
  ["HUF", /HUF\s?(\d{1,3}(?:[.,\s]\d{3})+|\d{5,8})|(\d{1,3}(?:[.,\s]\d{3})+|\d{5,8})\s?(?:HUF\b|Ft\b)/gi],
  ["RON", /RON\s?(\d{1,3}(?:[.,\s]\d{3})+|\d{3,6})|(\d{1,3}(?:[.,\s]\d{3})+|\d{3,6})\s?(?:RON\b|lei\b)/gi],
];
const DOLLARS = /(?:C\$|CA\$|CAD\s?|NZ\$|NZD\s?|\$)\s?(\d{1,3}(?:,\d{3})+|\d{4,6})(?:\.\d\d)?(?:\s?(?:CAD|NZD))?/g;

const PROFILE = {
  canada: {
    intl: /international|non-canadian|visa students?|study permit|out-of-country|foreign/i,
    label: /international|non-canadian|visa students?|study permit|out-of-country|foreign|domestic|canadian (students|citizens)|citizens|permanent residents?|ontario|quebec|out-of-province|in-province|residents?/gi,
    min: 7000,
    max: 95000,
  },
  "new-zealand": {
    intl: /international|overseas|foreign/i,
    label: /international|overseas|foreign|domestic|new zealand (citizens|residents|students)|nz (citizens|residents)|australian|residents?/gi,
    min: 9000,
    max: 95000,
  },
  europe: {
    intl: /non-eu|non-eea|non-european|third[- ]countr|outside (?:the )?(?:eu|eea|europe)|international|from outside|non eu|non eea|overseas/i,
    label: /non-eu|non-eea|non-european|third[- ]countr|outside (?:the )?(?:eu|eea|europe)|international|from outside|non eu|non eea|overseas|eu\/eea|eu\b|eea\b|european|domestic|national|swiss|nordic/gi,
    min: { EUR: 500, CHF: 500, SEK: 50000, NOK: 50000, DKK: 30000, PLN: 3000, CZK: 30000, HUF: 500000, RON: 3000 },
    max: { EUR: 60000, CHF: 80000, SEK: 600000, NOK: 600000, DKK: 450000, PLN: 120000, CZK: 1000000, HUF: 15000000, RON: 120000 },
  },
};

const toNumber = (s) => {
  const digits = String(s).replace(/[\s'.,]/g, "");
  return Number(digits);
};

/** The international tuition fee for a year, in the page's currency: [amount, currency] or null */
export function fees(text, country) {
  const prof = PROFILE[country];
  const out = [];
  const patterns = country === "europe" ? CURRENCIES : [["", DOLLARS]];
  for (const [cur, re] of patterns) {
    for (const f of text.matchAll(re)) {
      const raw = f[1] || f[2] || f[3];
      if (!raw) continue;
      let v = toNumber(raw);
      const min = typeof prof.min === "object" ? prof.min[cur] : prof.min;
      const max = typeof prof.max === "object" ? prof.max[cur] : prof.max;
      const before = text.slice(Math.max(0, f.index - 110), f.index);
      const labels = [...before.matchAll(prof.label)];
      if (!labels.length || !prof.intl.test(labels[labels.length - 1][0])) continue;
      const near = text.slice(Math.max(0, f.index - 60), f.index);
      const after = text.slice(f.index + f[0].length, f.index + f[0].length + 40);
      if (/scholarship|discount|bursary|deposit|award|save|reduction|worth|living|maintenance|application fee|registration|semester contribution|semester fee|student union|insurance|housing|accommodation|up to|minimum|funds|blocked account/i.test(near)) continue;
      if (/^\s*(per (month|module|credit|course|unit|hour)|a month|monthly|\/month|per 1?\d* ?credits|deposit|off\b|discount|application)/i.test(after)) continue;
      const unit = `${near.slice(-40)} ${after}`;
      if (/total|whole (programme|program|course)|entire|full (programme|program|course)|program cost|programme cost/i.test(unit)) continue;
      if (/^\W{0,3}(per|a|each|\/)\s?(semester|term)\b/i.test(after) || /(per|each) (semester|term)\W{0,4}$/i.test(near)) v *= 2;
      else if (!/^\W{0,3}(per|a|each|\/)\s?(year|annum|academic year|annual)|^\W{0,3}(annually|yearly)|annual|per year|a year|per annum|yearly|each year|per academic year/i.test(unit)) continue;
      if (v < min || v > max) continue;
      out.push([v, cur]);
    }
  }
  if (!out.length) return null;
  return out.sort((a, b) => b[0] - a[0])[0];
}

export function months(text) {
  const t = text.slice(0, 80_000);
  let m = t.match(/\b(60|90|120|180|210|240|300|360)\s*(?:ECTS|ECTS credits|credits \(ECTS\)|study points|credit points)/i);
  if (m) return (Number(m[1]) / 60) * 12;
  m = t.match(/(\d{1,2})\s*months?\s*(?:\(|,|–|-)?\s*full[- ]?time/i) || t.match(/full[- ]?time[^.$€]{0,40}?(\d{1,2})\s*months?/i);
  if (m && Number(m[1]) >= 6 && Number(m[1]) <= 60) return Number(m[1]);
  m = t.match(/\b(one|two|three|four|five|1|2|3|4|5|1\.5)\s*-?\s*years?\b(?:\s*(?:\(|,|–|-)?\s*(?:full[- ]?time|program|programme|degree|of study|duration))?/i);
  const words = { one: 1, two: 2, three: 3, four: 4, five: 5 };
  if (m && /duration|length|program|programme|full[- ]?time|study|years? (full|degree)/i.test(t.slice(Math.max(0, m.index - 60), m.index + m[0].length + 20))) {
    const y = words[m[1].toLowerCase()] ?? Number(m[1]);
    if (y >= 1 && y <= 5) return Math.round(y * 12);
  }
  m = t.match(/\b(two|three|four|2|3|4|6|8)\s*semesters?\b/i);
  if (m) {
    const s = { two: 2, three: 3, four: 4 }[m[1].toLowerCase()] ?? Number(m[1]);
    if (s >= 2 && s <= 8) return s * 6;
  }
  return 0;
}

function pageLanguage(html) {
  const m = html.slice(0, 5000).match(/<html[^>]*\slang=["']?([a-z]{2})/i);
  if (m) return m[1].toLowerCase();
  const og = meta(html, "og:locale");
  return og ? og.slice(0, 2).toLowerCase() : "";
}

/**
 * -> [title, level, months, fee, url, currency?] or null when the page isn't a full-time programme page.
 * `place` is the European country (for its default language).
 */
export function readCourse(html, url, country, place = "") {
  if (country === "europe") {
    const lang = pageLanguage(html);
    if (lang ? lang !== "en" : !ENGLISH_DEFAULT.has(place) && !ENGLISH_PATH.test(new URL(url).pathname)) return null;
  }
  const ld = jsonLdCourse(html);
  const h1 = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "";
  const titleTag = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "";
  const options = [ld?.name, h1, meta(html, "og:title"), titleTag].map(cleanTitle).filter((t) => t.length >= 3 && t.length <= 140);
  if (!options.length) return null;
  let title = options.find((t) => credential(t) && hasSubject(t)) || options.find((t) => credential(t)) || options[0];
  let cred = credential(title);
  // the award alone ("Master's programme"): put the subject from the heading in front of it
  if (cred && !hasSubject(title)) {
    const subj = options.find((t) => !credential(t) && hasSubject(t));
    if (!subj) return null;
    title = `${subj} (${title.replace(/\s*\([^)]*\)/g, "").trim()})`;
  }
  const text = stripTags(html);
  if (!cred) {
    // the credential in the page itself: "Credential: Ontario College Diploma", "Degree: Master of Science"
    const at = Math.max(0, text.indexOf(cleanTitle(h1).slice(0, 30)));
    const top = text.slice(at, at + 3500);
    const line = top.match(/(?:credential|award|degree|qualification|program type|programme type|type of (?:degree|programme|program)|level)\s*:?\s*([^.;|]{4,90})/i);
    cred = (line && credential(line[1])) || null;
    // college programme pages name their credential in the text: "Ontario College Advanced Diploma"
    if (!cred) {
      const named = top.match(/\b(Ontario College (?:Graduate Certificate|Advanced Diploma|Diploma|Certificate)|Graduate Certificate|Post-?graduate (?:Certificate|Diploma)|Post-?degree Diploma|Advanced Diploma|New Zealand Diploma in [A-Z][\w ]{2,40}|Graduate Diploma in [A-Z][\w ]{2,40}|Postgraduate Diploma in [A-Z][\w ]{2,40})\b/);
      if (named) cred = credential(named[1]);
    }
    if (!cred) {
      const c = credential(options.join(" "));
      if (c) cred = c;
    }
    if (!cred) return null;
    if (!new RegExp(cred.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(title)) title = `${title} (${cred.label})`;
  }
  if (cred.level === "doctorate") return null;
  if (SIGNALS.filter((re) => re.test(text)).length < 3) return null;
  if (ONLINE.test(title) || ONLINE.test(new URL(url).pathname.replace(/[-_/]/g, " "))) return null;
  if (PART_TIME.test(title)) return null;
  const subject = subjectOf(title);
  if (!/[a-z]{3}/i.test(subject)) return null;
  if (NOT_A_PROGRAMME.test(title)) return null;
  if (/^(courses?|degrees?|programmes?|programs?|study|studies|postgraduate|undergraduate|graduate|masters?|bachelors?|diplomas?|our|all|find|explore|apply)\b/i.test(subject)) return null;
  // a person's profile page: "Jane Smith (MSc Data Science)", "Jane Smith, alumna MSc …"
  if (/^[A-Z][a-z'-]+(?: [A-Z][a-z'-]+){1,3}(,| \((?:MA|MSc|MBA|BSc|BA)\b)/.test(title) || /\balumn(us|a|i|ae)\b/i.test(title)) return null;
  // a school, faculty or list page, not a programme
  if (/^(school|faculty|department|centre|center|division|college|institute) of\b|^new (programs|programmes)\b|\bdiploma to\b/i.test(title)) return null;
  // a list of programmes, not one
  if (/\b(master'?s|bachelor'?s|graduate|undergraduate) (programmes|programs|degrees|courses)\b|\b(programmes|programs|degrees) in\b/i.test(title)) return null;
  title = title.replace(/\b[A-Z]{4,}(?:\s+(?:AND|OF|IN|WITH|FOR|THE|[A-Z]{2,}))*\b/g, (w) =>
    w
      .split(/\s+/)
      .map((x) => (/^(AND|OF|IN|WITH|FOR|THE)$/.test(x) ? x.toLowerCase() : /^(MBA|LLM|LLB|MSC|BSC|MENG|BENG|BBA|MPH|AI|IT|HR|ICT|STEM)$/.test(x) ? x : x[0] + x.slice(1).toLowerCase()))
      .join(" "),
  );
  const fee = fees(text, country);
  const row = [title.slice(0, 140), cred.level, months(text), fee ? fee[0] : 0, url];
  if (fee && fee[1] && fee[1] !== "EUR" && country === "europe") row.push(fee[1]);
  return row;
}

// ---------------------------------------------------------------------------
// One institution
// ---------------------------------------------------------------------------

const baseDomain = (host) => {
  const parts = host.toLowerCase().replace(/^www\./, "").split(".");
  return parts.slice(/\.(ac|co|org|edu|gov)\.[a-z]{2}$/.test(host) ? -3 : -2).join(".");
};
const sameSite = (host, base) => {
  const h = host.toLowerCase();
  return h === base || h.endsWith(`.${base}`);
};

async function crawl(u) {
  const started = Date.now();
  const europe = u.c === "europe";
  let origin;
  try {
    origin = new URL(u.w).origin;
  } catch {
    return { note: "no website" };
  }
  try {
    const home = await get(origin + "/");
    if (home?.url) origin = new URL(home.url).origin;
  } catch (e) {
    if (e instanceof Blocked) return { note: e.message };
    return { note: `home page: ${String(e.message).slice(0, 80)}` };
  }
  const host = new URL(origin).host;
  const base = baseDomain(host);
  const h = await hostState(host, "https:");
  if (h.blocked) return { note: `blocked: ${h.blocked}` };
  const sites = [origin];
  for (const sub of ["programs", "programmes", "courses", "study", "admissions", "www"]) {
    const other = `${sub}.${base}`;
    if (other === host || (sub === "www" && host.startsWith("www."))) continue;
    try {
      const o = await hostState(other, "https:");
      if (!o.blocked && (o.robots.sitemaps.length || o.robots.rules.length)) sites.push(`https://${other}`);
    } catch {
      /* no such host */
    }
  }
  let urls = [];
  let files = 0;
  for (const site of sites) {
    const st = hosts.get(new URL(site).host);
    try {
      const r = await sitemapUrls(site, st.robots);
      urls.push(...r.urls);
      files += r.files;
    } catch (e) {
      if (site === origin) return { note: e.message };
    }
  }
  urls = urls.filter((x) => {
    try {
      return sameSite(new URL(x).host, base);
    } catch {
      return false;
    }
  });
  let cands = urls.map((x) => [x, candidateScore(x, europe)]).filter(([, s]) => s > 0);
  let via = "sitemap";
  if (cands.length < 30) {
    via = cands.length ? "sitemap+links" : "links";
    const starts = europe && !ENGLISH_DEFAULT.has(u.r) ? [...sites, `${origin}/en/`, `${origin}/en`] : sites;
    const links = await linkUrls(starts, base, europe).catch((e) => (e instanceof Blocked ? [] : []));
    cands = [...new Set([...cands.map(([x]) => x), ...links])].map((x) => [x, candidateScore(x, europe)]).filter(([, s]) => s > 0);
  }
  const byKey = new Map();
  for (const [x, s] of cands) {
    const key = x
      .toLowerCase()
      .replace(/^http:/, "https:")
      .replace(/\/+$/, "")
      .replace(/(^|[/_-])20\d\d([/_-]\d{2,4})?(?=[/_-]|$)/g, "$1");
    const prev = byKey.get(key);
    if (!prev || x > prev[0]) byKey.set(key, [x.replace(/^http:/, "https:"), s + (europe && ENGLISH_PATH.test(new URL(x).pathname) ? 0.5 : 0)]);
  }
  cands = [...byKey.values()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length);
  if (cands.filter(([, sc]) => sc >= 2).length >= 40) cands = cands.filter(([, sc]) => sc >= 2);
  // spread the reads over the site's sections, so one section full of look-alike pages can't use them all
  const perSection = new Map();
  const spread = [];
  const later = [];
  for (const c of cands) {
    const segs = new URL(c[0]).pathname.split("/").filter(Boolean);
    const section = segs.slice(0, Math.max(1, segs.length - 1)).join("/");
    const n = perSection.get(section) || 0;
    perSection.set(section, n + 1);
    (n < 25 ? spread : later).push(c);
  }
  cands = [...spread, ...later];
  cands = cands.slice(0, MAX_PAGES);
  const courses = [];
  const seen = new Set();
  let pages = 0;
  let misses = 0;
  for (const [x] of cands) {
    if (Date.now() > DEADLINE) break;
    // many pages read and almost nothing found: this site's addresses don't name courses
    if (pages >= 90 && courses.length <= 1 && misses >= 85) break;
    let r;
    try {
      r = await get(x);
    } catch (e) {
      if (e instanceof Blocked) break;
      continue;
    }
    if (!r || r.status !== 200 || !/html/i.test(r.type)) continue;
    pages++;
    let c = null;
    try {
      c = readCourse(r.text, r.url, u.c, u.r);
    } catch {
      c = null;
    }
    if (process.env.DEBUG) log(`  ${c ? "yes" : "no "} ${r.url} ${c ? c.slice(0, 4).join(" | ") : ""}`);
    if (!c) {
      misses++;
      continue;
    }
    const key = `${c[0]}|${c[1]}`.toLowerCase().replace(/[^a-z0-9|]/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    courses.push(c);
  }
  return { site: origin, via, sitemaps: files, candidates: cands.length, pages, courses, seconds: Math.round((Date.now() - started) / 1000) };
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const shardName = process.argv[2] || "";
  const filter = (process.argv[3] || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  let shard = SHARDS[shardName];
  if (!shard && shardName.startsWith("europe:")) shard = { country: "europe", places: shardName.slice(7).split(",") };
  if (!shard) {
    console.error(`Usage: web-courses.mjs <${Object.keys(SHARDS).join(" | ")} | europe:Country>`);
    process.exit(2);
  }
  const all = JSON.parse(readFileSync(path.join(OUT, "universities.json"), "utf8")).items;
  const caSites = shard.country === "canada" ? JSON.parse(readFileSync(path.resolve("scripts/catalogue/ca-websites.json"), "utf8")) : {};
  let list = all
    .filter((u) => u.c === shard.country && (!shard.places || shard.places.includes(u.r)))
    .map((u) => (u.c === "canada" ? { ...u, w: caSites[u.i] || "" } : u))
    .filter((u) => u.w)
    .filter((u) => !filter.length || filter.some((f) => u.n.toLowerCase().includes(f)));
  // one crawl per website (Canadian campuses share one)
  const bySite = new Map();
  for (const u of list) {
    const key = u.w.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
    if (!bySite.has(key)) bySite.set(key, { ...u, also: [] });
    else bySite.get(key).also.push(u.i);
  }
  list = [...bySite.values()];

  mkdirSync(WEB_OUT, { recursive: true });
  const files = new Map(); // fileKey -> { previous, result }
  for (const u of list) {
    const key = fileKey(u);
    if (files.has(key)) continue;
    const file = path.join(WEB, `${key}.json`);
    const previous = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { universities: {} };
    files.set(key, { file: path.join(WEB_OUT, `${key}.json`), previous, result: { generatedAt: new Date().toISOString(), universities: { ...previous.universities } } });
  }
  // institutions never read come first, then the biggest, then the ones read longest ago
  const lastRead = (u) => files.get(fileKey(u)).previous.universities[u.i]?.at || "";
  list.sort((a, b) => (lastRead(a) ? 1 : 0) - (lastRead(b) ? 1 : 0) || (b.k || 0) - (a.k || 0) || lastRead(a).localeCompare(lastRead(b)));
  log(`${shardName}: ${list.length} institutions; ${MAX_PAGES} pages each at most; ${DELAY} ms between pages; ${CONCURRENCY} at a time`);

  const save = () => {
    for (const { file, result } of files.values()) {
      result.total = Object.values(result.universities).reduce((s, x) => s + (x.courses?.length ?? 0), 0);
      writeFileSync(file, JSON.stringify(result) + "\n");
    }
  };
  let i = 0;
  let done = 0;
  const worker = async () => {
    while (i < list.length && Date.now() < DEADLINE - 60_000) {
      const u = list[i++];
      let r;
      try {
        r = await crawl(u);
      } catch (e) {
        r = { note: String(e.message || e).slice(0, 200) };
      }
      const { previous, result } = files.get(fileKey(u));
      const prev = previous.universities[u.i];
      const n = r.courses?.length ?? 0;
      const entry =
        prev?.courses?.length && n < prev.courses.length * 0.5
          ? { ...prev, note: `kept previous list (${n} found now${r.note ? `: ${r.note}` : ""})`, checked: result.generatedAt }
          : { name: u.n, place: u.r || "", site: r.site || u.w, at: result.generatedAt, ...r };
      result.universities[u.i] = entry;
      for (const id of u.also) result.universities[id] = { ...entry, sameAs: u.i, courses: [] };
      log(`${u.n}${u.r && u.c === "europe" ? ` (${u.r})` : ""}: ${n} courses (${r.via ?? "-"}, ${r.candidates ?? 0} candidate pages, ${r.pages ?? 0} read, ${r.seconds ?? 0}s)${r.note ? ` – ${r.note}` : ""}`);
      if (++done % 20 === 0) save();
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  save();
  const total = [...files.values()].reduce((s, f) => s + f.result.total, 0);
  log(`done: ${total} courses in ${files.size} file(s); ${done} of ${list.length} institutions read this run`);
}
