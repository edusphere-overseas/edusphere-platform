#!/usr/bin/env node
/**
 * Collects UK master's courses (postgraduate taught) from the universities' own websites, for the
 * course finder. There is no open UK dataset of postgraduate courses, so each university's public
 * course pages are read the way a search engine would: through the site's sitemap.
 *
 * Run by .github/workflows/catalogue.yml after build.mjs; build.mjs then merges the result into
 * courses-uk.json. Reads the UK universities and their websites from data/catalogue/universities.json
 * and writes data/catalogue/uk-masters.json:
 *   { generatedAt, universities: { [id]: { site, at, pages, courses: [[title, level, months, fee, url]], note } } }
 *
 * Polite by design: follows each site's robots.txt (its rules and Crawl-delay), reads one page at a
 * time per site with a pause between pages, says who it is in its user agent, and stops at sites that
 * block automated visitors (it never tries to get past a bot check). It keeps facts only: the course
 * name, award, length, international tuition fee and a link to the university's own page.
 * A university that can't be read this time keeps its previous list.
 *
 * Usage: node scripts/catalogue/uk-masters.mjs [name filter, e.g. "leeds,coventry"]
 * Environment: MAX_PAGES (per university, default 400), DELAY_MS (default 1000), CONCURRENCY (default 16),
 *              MINUTES (time budget, default 110)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";

const OUT = path.resolve("data/catalogue");
const FILE = path.join(OUT, "uk-masters.json");
const BOT = "EdusphereCourseFinder";
const UA = `Mozilla/5.0 (compatible; ${BOT}/1.0; +https://edusphere-platform-orcin.vercel.app/course-finder; edusphereoverseastech@gmail.com)`;
const MAX_PAGES = Number(process.env.MAX_PAGES || 400);
const DELAY = Number(process.env.DELAY_MS || 1000);
const CONCURRENCY = Number(process.env.CONCURRENCY || 16);
const DEADLINE = Date.now() + Number(process.env.MINUTES || 110) * 60_000;
const filter = (process.argv[2] || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
const log = (...a) => console.log("[uk-masters]", ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Fetching, one request at a time per host, following robots.txt
// ---------------------------------------------------------------------------

class Blocked extends Error {}

const hosts = new Map(); // host -> { robots, next, chain }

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
  return { status: res.status, url: res.url, type: res.headers.get("content-type") || "", text: buf.toString("utf8") };
}

async function hostState(host, protocol) {
  let h = hosts.get(host);
  if (h) return h;
  h = { robots: { sitemaps: [], rules: [], delay: 0 }, next: 0, chain: Promise.resolve(), blocked: false, ready: null };
  hosts.set(host, h);
  h.ready = (async () => {
    try {
      const r = await rawGet(`${protocol}//${host}/robots.txt`, "text/plain,*/*");
      if (isChallenge(r.status, r.text)) h.blocked = "bot check";
      else if (r.status === 200 && !/<html/i.test(r.text.slice(0, 500))) h.robots = parseRobots(r.text);
      else if (r.status >= 500) h.blocked = `robots.txt ${r.status}`; // can't read the rules: stay away
    } catch (e) {
      h.blocked = `robots.txt: ${e.message}`;
    }
  })();
  await h.ready;
  return h;
}

/** GET a page politely: robots rules, pause between requests to the same host, stop at bot checks. */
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

const AWARDS = ["msc", "ma", "mba", "llm", "mres", "mph", "march", "mfa", "med", "mpa", "mdes", "mmus", "mlitt", "mst", "mfin", "mpp", "mth", "pgcert", "pgdip", "pgce"];
const PG_SECTION = /(^|[/_-])(postgraduate|postgrad|pg|pgt|masters?|taught|graduate)([/_-]|$)/;
const COURSE_SECTION = /(^|[/_-])(courses?|programmes?|programs?|degrees?|study|subjects?)([/_-]|$)/;
const SKIP =
  /(^|[/_-])(news|events?|blogs?|stories|staff|people|profiles?|research-degrees?|undergraduate|ug|clearing|apprenticeships?|short-courses?|cpd|online|online-learning|distance(-learning)?|executive|phd|mphil|doctoral|alumni|search|tags?|category|fees|funding|scholarships?|open-days?|how-to-apply|apply|applicants|offer-holders?|entry-requirements|student-life|accommodation|countries|country|modules?|webinars?|video|podcasts?|jobs|vacancies|press|media|campaigns?|meet-our-students|our-students|student-stories|student-profiles|student-experience|testimonials?|case-studies|ambassadors?|info|contact|dubai|singapore|malaysia|china|india|mauritius|sri-lanka|kazakhstan|egypt|greece|cyprus|hong-kong|vietnam|uzbekistan|qatar|bahrain|oman|nigeria|ghana|kenya)([/_-]|$)/;
const INDEX_WORDS = /^(courses?|programmes?|index|a-z|az|list|taught|postgraduate|masters?|search|all|find-a-course|course-finder|subjects?|study|basic)$/;
// pages about studying rather than a course: "how to apply", "why Manchester", "meet us"
const GENERIC = /^(how|when|what|why|where|who|after|before|applying|apply|support|admissions?|meet|contact|childcare|health|wellbeing|references|receiving|teaching|student|research|aims|structure|tuition|overview|entry|careers?|funding|faq|faqs|life|living|visit|open|choosing|information|guide|international|english|language|pathways?|subject|subjects|degree-types|types)\b/;

function slugTokens(pathname) {
  const segs = pathname.toLowerCase().split("/").filter(Boolean);
  const last = (segs[segs.length - 1] || "").replace(/\.(html?|aspx|php)$/, "");
  return { segs, last, tokens: last.split(/[-_.]+/).filter(Boolean) };
}

/** 2 = course page with an award in its address, 1 = looks like a postgraduate course page, 0 = not a course */
export function candidateScore(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return 0;
  }
  if (u.search || /\.(pdf|jpe?g|png|gif|svg|docx?|xlsx?|zip|mp4|xml)$/i.test(u.pathname)) return 0;
  const p = u.pathname.toLowerCase();
  if (SKIP.test(p)) return 0;
  const { segs, last, tokens } = slugTokens(u.pathname);
  if (!last || INDEX_WORDS.test(last) || /^\d+$/.test(last)) return 0;
  const award = tokens.some((t) => AWARDS.includes(t));
  const where = `/${u.host.toLowerCase().split(".").slice(0, -2).join("/")}${p}`; // "courses.leeds.ac.uk/x" counts as a course section
  const pg = PG_SECTION.test(where);
  const course = COURSE_SECTION.test(where);
  if (award && (pg || course)) return 2;
  // no award in the address: a page in a postgraduate course section whose last part reads like a course name
  if (pg && course && segs.length >= 3 && !GENERIC.test(last) && (tokens.length >= 2 || /^\d/.test(last)) && !segs.some((x) => GENERIC.test(x) && x !== segs[0])) return 1;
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
    .replace(/&pound;|&#163;|&#xa3;/gi, "£")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n)));

async function sitemapUrls(origin, robots) {
  const queue = robots.sitemaps.length ? [...robots.sitemaps] : [`${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`];
  const score = (s) => (/course|postgrad|programme|study|masters|taught|\bpg/i.test(s) ? 2 : 0) - (/news|event|blog|staff|people|profile|research|image|video|media|archive|post-sitemap|author|tag/i.test(s) ? 2 : 0);
  const seen = new Set();
  const urls = new Set();
  let files = 0;
  while (queue.length && files < 60 && urls.size < 400_000 && Date.now() < DEADLINE) {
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

const FOLLOW = /postgraduate|master'?s|taught|course finder|course search|a-z|a to z|all courses|programmes|find a course|our courses/i;
const NO_FOLLOW = /research|undergraduate|phd|doctoral|news|events?|blog|online|distance|short courses?|cpd|alumni|staff|jobs|accommodation|scholarship|fees/i;

/** Also used when the sitemap has few course pages: follow "postgraduate"/"masters"/"courses" links from the home page, three levels deep. */
async function linkUrls(starts, base) {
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
        if (!href.search && FOLLOW.test(words) && !NO_FOLLOW.test(words) && candidateScore(h) < 2) {
          const score = (/a-z|a to z|all (postgraduate|masters|taught)|course (finder|search|list)|find a course/i.test(words) ? 3 : 0) + (/postgraduate taught|taught postgraduate|masters? (courses|degrees)/i.test(words) ? 2 : 0) + (/postgraduate|master/i.test(words) ? 1 : 0);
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

const AWARD_RE =
  /\b(MSc|M\.Sc\.?|MA|M\.A\.|MBA|LLM|LL\.M\.?|MRes|MPH|MArch|M\.Arch|MFA|MEd|MPA|MDes|MMus|MLitt|MSt|MFin|MPP|MTh|MIM|MCouns|MPlan|MSW|MEnt|MAcc|MSSc|MMed|MTeach|MLA|MPhil|PGCert|PgCert|PG ?Cert|PGDip|PgDip|PG ?Dip|PGCE|Postgraduate Certificate|Postgraduate Diploma|Master of [A-Z][a-z]+(?: [A-Z][a-z]+)?)(?![A-Za-z])/;
const AWARD_SLUG = { msc: "MSc", ma: "MA", mba: "MBA", llm: "LLM", mres: "MRes", mph: "MPH", march: "MArch", mfa: "MFA", med: "MEd", mpa: "MPA", mdes: "MDes", mmus: "MMus", mlitt: "MLitt", mst: "MSt", mfin: "MFin", mpp: "MPP", mth: "MTh", pgcert: "PGCert", pgdip: "PGDip", pgce: "PGCE" };
const NOT_TAUGHT = /\b(PhD|DPhil|Doctor(ate)?|DBA|EdD|DClinPsy|MD\b|research degrees?|BSc|BA \(Hons\)|BEng|LLB|undergraduate|foundation year|apprenticeship|integrated master)/i;
const ONLINE = /\b(online|distance learning|distance-learning|by distance|blended online)\b/i;
export const PART_TIME = /^(?!.*full[- ]time).*(\bpart[- ]time\b|\(DL\)|\bdistance\b)/i;

const stripTags = (html) =>
  decode(
    html
      .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ")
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

const SITE_WORDS = /universit|college|school of|institute|\bLSE\b|\bUCL\b|\bKCL\b|study|postgraduate|courses?$|course finder|\bac\.uk/i;

export function cleanTitle(raw) {
  let t = decode(String(raw || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  // "Data Science MSc | Postgraduate taught | University of X" -> keep the part that names the course
  const parts = t.split(/\s+[|–—]\s+|\s+-\s+|\s+::\s+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length > 1) t = parts.find((s) => AWARD_RE.test(s) && !SITE_WORDS.test(s.replace(AWARD_RE, ""))) || parts.find((s) => !SITE_WORDS.test(s)) || parts[0];
  // "MSc Biomedical Science, MVLS Graduate School, University of Glasgow, Programmes"
  const commas = t.split(/,\s+/);
  if (commas.length > 2 && commas.slice(1).some((x) => SITE_WORDS.test(x) || /school|programmes|faculty/i.test(x))) t = commas[0];
  return t
    .replace(/\(?\b(20\d\d(\/\d{2,4})?|september|january|february|october)\s*(entry|start|intake)\)?/gi, " ")
    .replace(/\b(postgraduate taught|taught postgraduate|postgraduate (courses?|study|degrees?)|masters? (course|degree|programme)|course details|course overview)\b\s*:?/gi, " ")
    .replace(/(\S)\((?=[A-Z])/g, "$1 (") // "History(MA)"
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/,\s*(?=(MSc|MA|MBA|LLM|MRes|MPH|MArch|MFA|MEd|MDes|MMus|MLitt|PGCert|PgCert|PGDip|PgDip|PGCE)$)/, " ") // "Data Science, MSc"
    .replace(/\b(\w+) \1\b/g, "$1") // "PGCE PGCE Physics"
    .replace(/\s+(course|degree|programme)$/i, "")
    .replace(/\s*\/\s*overview$/i, "")
    .replace(/^\W+|[\s,:;–-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const INTL = /international|overseas|non-uk|outside (of )?the uk|rest of (the )?world/i;
const LABEL = /international|overseas|non-uk|outside (?:of )?the uk|rest of (?:the )?world|\buk\b|home|ireland|irish|scottish|scotland|\beu\b|england|english|wales|welsh|islands|domestic/gi;

/** The international tuition fee: a £ amount whose nearest label before it says international or overseas */
export function fees(text) {
  const out = [];
  for (const f of text.matchAll(/£\s?(\d{1,2},\d{3}|\d{5})(?:\.\d\d)?/g)) {
    const v = Number(f[1].replace(/,/g, ""));
    if (v < 10_500 || v > 70_000) continue; // below this it's a UK fee, a deposit or a part-time fee
    const before = text.slice(Math.max(0, f.index - 90), f.index);
    const labels = [...before.matchAll(LABEL)];
    if (!labels.length || !INTL.test(labels[labels.length - 1][0])) continue;
    const near = text.slice(Math.max(0, f.index - 50), f.index);
    const after = text.slice(f.index + f[0].length, f.index + f[0].length + 22);
    if (/scholarship|discount|bursary|deposit|award|save|reduction|worth|living|maintenance|bench fee|additional|up to/i.test(near)) continue;
    if (/^\s*(per month|a month|monthly|per module|per credit|per 1?\d* ?credits|deposit|off\b|discount)/i.test(after)) continue;
    out.push(v);
  }
  return out.length ? Math.max(...out) : 0;
}

function months(text) {
  const t = text.slice(0, 60_000);
  let m = t.match(/(\d{1,2})\s*months?\s*(?:\(|,|–|-)?\s*full[- ]?time/i) || t.match(/full[- ]?time[^.£]{0,40}?(\d{1,2})\s*months?/i);
  if (m && Number(m[1]) >= 6 && Number(m[1]) <= 36) return Number(m[1]);
  m = t.match(/\b(one|1|two|2)\s*years?\s*(?:\(|,|–|-)?\s*full[- ]?time/i) || t.match(/full[- ]?time[^.£]{0,40}?\b(one|1|two|2)\s*years?/i);
  if (m) return /one|1/i.test(m[1]) ? 12 : 24;
  return 0;
}

/** -> [title, level, months, fee, url] or null when the page isn't a taught postgraduate course */
export function readCourse(html, url) {
  const ld = jsonLdCourse(html);
  const h1 = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "";
  const titleTag = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "";
  const options = [ld?.name, h1, meta(html, "og:title"), titleTag].map(cleanTitle).filter((t) => t.length >= 3 && t.length <= 140);
  if (!options.length) return null;
  const { tokens } = slugTokens(new URL(url).pathname);
  const slugAward = tokens.map((t) => AWARD_SLUG[t]).find(Boolean);
  let title = options.find((t) => AWARD_RE.test(t)) || options[0];
  const allTitles = options.join(" ");
  if (!AWARD_RE.test(title)) {
    const a = (allTitles.match(AWARD_RE) || [])[1] || slugAward;
    if (!a) return null;
    title = `${title} ${a}`;
  }
  if (NOT_TAUGHT.test(title) && !/\b(MSc|MA|MRes|LLM|MBA)\b/.test(title)) return null;
  if (/\bMPhil\b/.test(title) && !/\b(MSc|MA|MRes|LLM|MBA|MSt)\b/.test(title)) return null; // research degree
  if (ONLINE.test(title) || ONLINE.test(new URL(url).pathname.replace(/[-_/]/g, " "))) return null;
  if (PART_TIME.test(title)) return null; // part-time or distance-learning only: no student visa
  const subject = title.replace(new RegExp(AWARD_RE.source, "g"), " ").replace(/[()/,&+]|\band\b|\bwith\b/gi, " ").trim();
  if (!/[a-z]{3}/i.test(subject) || /^(courses?|degrees?|programmes?|study|postgraduate|taught|masters?|search|our|all|find|explore|apply)\b/i.test(subject)) return null;
  if (/\b(scholarships?|funding|fees|open days?|webinars?|events?|alumni|news|applicants|offer holders?|how to apply|meet|stories|profiles?|ambassadors?|testimonials?|credits?|modules?|course maps?|charitable|trust|dubai|singapore|malaysia|online|handbooks?|specifications?|application|regulations)\b/i.test(subject)) return null;
  // a person's profile page: "Jane Smith (MA Theatre Design)"
  if (/^[A-Z][a-z'-]+(?: [A-Z][a-z'-]+){1,2} \((?:MA|MSc|MFA|MMus|MRes|LLM|MBA)\b/.test(title)) return null;
  // "ENGINEERING MANAGEMENT MSc" -> "Engineering Management MSc"
  title = title.replace(/\b[A-Z]{4,}(?:\s+(?:AND|OF|IN|WITH|FOR|THE|[A-Z]{2,}))*\b/g, (w) =>
    w.split(/\s+/).map((x) => (/^(AND|OF|IN|WITH|FOR|THE)$/.test(x) ? x.toLowerCase() : AWARD_SLUG[x.toLowerCase()] || (/^(MBA|LLM|PGCE|MPH|UK|AI|IT|HRM|TESOL|BIM)$/.test(x) ? x : x[0] + x.slice(1).toLowerCase()))).join(" "),
  );
  const awards = title.match(new RegExp(AWARD_RE.source, "g")) || [];
  const level = awards.some((a) => /^(M|LL|Master)/.test(a)) ? "master" : "pgcert";
  const text = stripTags(html);
  return [title.slice(0, 140), level, months(text), fees(text), url];
}

// ---------------------------------------------------------------------------
// One university
// ---------------------------------------------------------------------------

/** "www.leeds.ac.uk" -> "leeds.ac.uk"; "www.london.edu" -> "london.edu" */
const baseDomain = (host) => {
  const parts = host.toLowerCase().replace(/^www\./, "").split(".");
  return parts.slice(/\.(ac|co|org)\.uk$/.test(host) ? -3 : -2).join(".");
};
const sameSite = (host, base) => {
  const h = host.toLowerCase();
  return h === base || h.endsWith(`.${base}`);
};

async function crawl(u) {
  const started = Date.now();
  let origin = new URL(u.w).origin;
  // follow the home page's redirect (http -> https, www, a new domain)
  try {
    const home = await get(origin + "/");
    if (home?.url) origin = new URL(home.url).origin;
  } catch (e) {
    if (e instanceof Blocked) return { note: e.message };
  }
  const host = new URL(origin).host;
  const base = baseDomain(host);
  const h = await hostState(host, "https:");
  if (h.blocked) return { note: `blocked: ${h.blocked}` };
  // course pages often live on their own subdomain (courses.leeds.ac.uk, study.ed.ac.uk)
  const sites = [origin];
  for (const sub of ["courses", "study"]) {
    const other = `${sub}.${base}`;
    if (other === host) continue;
    const o = await hostState(other, "https:");
    if (!o.blocked) sites.push(`https://${other}`);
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
  let cands = urls.map((x) => [x, candidateScore(x)]).filter(([, s]) => s > 0);
  let via = "sitemap";
  if (cands.length < 30) {
    via = cands.length ? "sitemap+links" : "links";
    const links = await linkUrls(sites, base);
    cands = [...new Set([...cands.map(([x]) => x), ...links])].map((x) => [x, candidateScore(x)]).filter(([, s]) => s > 0);
  }
  // one address per course: ignore http/https, trailing slashes and entry years (keep the newest year)
  const byKey = new Map();
  for (const [x, s] of cands) {
    const key = x
      .toLowerCase()
      .replace(/^http:/, "https:")
      .replace(/\/+$/, "")
      .replace(/(^|[/_-])20\d\d([/_-]\d{2,4})?(?=[/_-]|$)/g, "$1");
    const prev = byKey.get(key);
    if (!prev || x > prev[0]) byKey.set(key, [x.replace(/^http:/, "https:"), s]);
  }
  cands = [...byKey.values()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length);
  // plenty of addresses with an award in them: skip the guesses
  if (cands.filter(([, sc]) => sc === 2).length >= 30) cands = cands.filter(([, sc]) => sc === 2);
  cands = cands.slice(0, MAX_PAGES);
  const courses = [];
  const seen = new Set();
  let pages = 0;
  for (const [x] of cands) {
    if (Date.now() > DEADLINE) break;
    let r;
    try {
      r = await get(x);
    } catch (e) {
      if (e instanceof Blocked) break;
      continue;
    }
    if (!r || r.status !== 200 || !/html/i.test(r.type)) continue;
    pages++;
    const c = readCourse(r.text, r.url);
    if (process.env.DEBUG) log(`  ${c ? "yes" : "no "} ${r.url} ${c ? c.slice(0, 4).join(" | ") : (r.text.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) ?? ""}`);
    if (!c) continue;
    const key = c[0].toLowerCase().replace(/[^a-z0-9]/g, "");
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
  const all = JSON.parse(readFileSync(path.join(OUT, "universities.json"), "utf8")).items;
  // Universities (and specialist institutions) licensed to sponsor students, with a website
  const list = all
    .filter((u) => u.c === "uk" && u.w && (u.k ?? 0) >= 3000)
    .filter((u) => !filter.length || filter.some((f) => u.n.toLowerCase().includes(f)));
  const previous = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : { universities: {} };
  const result = { generatedAt: new Date().toISOString(), universities: { ...previous.universities } };
  log(`${list.length} universities; ${MAX_PAGES} pages each at most; ${DELAY} ms between pages; ${CONCURRENCY} at a time`);
  let i = 0;
  const worker = async () => {
    while (i < list.length && Date.now() < DEADLINE) {
      const u = list[i++];
      let r;
      try {
        r = await crawl(u);
      } catch (e) {
        r = { note: String(e.message || e).slice(0, 200) };
      }
      const prev = previous.universities[u.i];
      const n = r.courses?.length ?? 0;
      // keep the previous list if this run found much less (site down, redesign, bot check)
      if (prev?.courses?.length && n < prev.courses.length * 0.5) {
        result.universities[u.i] = { ...prev, note: `kept previous list (${n} found now${r.note ? `: ${r.note}` : ""})`, checked: result.generatedAt };
      } else {
        result.universities[u.i] = { name: u.n, site: r.site || u.w, at: result.generatedAt, ...r };
      }
      log(`${u.n}: ${n} courses (${r.via ?? "-"}, ${r.candidates ?? 0} candidate pages, ${r.pages ?? 0} read, ${r.seconds ?? 0}s)${r.note ? ` – ${r.note}` : ""}`);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const total = Object.values(result.universities).reduce((s, x) => s + (x.courses?.length ?? 0), 0);
  result.total = total;
  writeFileSync(FILE, JSON.stringify(result) + "\n");
  log(`done: ${total} courses at ${Object.values(result.universities).filter((x) => x.courses?.length).length} universities`);
}
