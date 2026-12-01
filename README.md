# Edusphere Overseas — website and portal

The new Edusphere Overseas site, built to the **Website Plan, Version 1**.

**Stack:** Next.js 16 (App Router, TypeScript) · Tailwind CSS 4 · Motion · Supabase (portal, content panel) · Cloudflare R2 (documents, website photos) · Turnstile · Resend · Vercel.

**Live preview:** on Vercel (project `edusphere-platform`); search engines are kept out until launch.
**Content panel:** `/eduspherepanel` (admins and content editors: website content, reviews, vacancies, course finder universities and courses, eligibility rules)
**Staff area:** `/edusphereuser` (counsellors and admins: enquiries, students, job applications for admins)

## Run it on your computer

You need Node.js 22 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build, the same one Vercel runs
```

## Where things live

| What | Where |
| --- | --- |
| Banners, ticker, offices, contact details, social links, destinations, services, "Open now", UK onshore programmes, team, reviews, vacancies, section switches, hero text | **Content panel** (`/eduspherepanel`) |
| Built-in fallback content (used until the panel has Website settings) | `src/config/site.ts`, `src/lib/content.ts` |
| Content types (what fields the team can edit) | `src/lib/cms/schema.ts` |
| How the site reads content | `src/lib/cms/store.ts`, `src/lib/content.ts` |
| Course finder edits and eligibility rules | `src/lib/catalogue.ts`, `src/lib/cms/rules.ts` |
| Brand colours, animations | `src/app/globals.css` |
| Logo (vector) and loading animation | `src/components/brand/` |
| Home page sections | `src/components/home/` |
| Header, footer, ticker, WhatsApp button | `src/components/layout/` |
| Country flags (MIT licence) | `public/flags/` |

Saved changes are live straight away. To let a team member edit content, give their portal account the **Editor** role (staff area → Team). The old Sanity content area is only read once, by **Copy from old content area** in the panel.

## Logo loading animation

Plays once per browser session (about 1.6 seconds), then glides into the header logo. Tap to skip. It is skipped for visitors who have "reduce motion" turned on, and it hides itself even if JavaScript is slow.

## Deploy (Vercel)

1. Vercel is connected to this GitHub repository (project `edusphere-platform`). Every push to `main` deploys production; other branches get preview deployments.
2. Keys go in Vercel under **Project Settings → Environment Variables** (see `.env.example`), then redeploy.
3. Commits that only add files under `updates/` (update-bundle parts) are not built (`vercel.json` → `ignoreCommand`).

`netlify.toml` is kept only for the earlier Netlify project and can be removed once Netlify is switched off.

The site is set to `noindex` until launch; switch `robots` in `src/app/layout.tsx` at go-live (Step 8).

## Build plan progress

- [x] Step 1 — Foundations: project, brand theme, logo and loading animation, header, news ticker, hero with interactive flags, destinations, services, journey, UK onshore, contact with maps, footer, WhatsApp button
- [x] Step 2 (part 1) — Sanity Content area embedded in the admin portal; banners, ticker, offices, contacts, social links, destinations, services, "Open now", UK onshore programmes, team, office photos, section switches (incl. course finder), About page
- [ ] Step 2 (part 2) — Google reviews, destination and service pages
- [ ] Step 3 — Student and parent portal (Supabase sign-up with email or Google, documents, tracker)
- [ ] Step 4 — Counselling appointments and email
- [ ] Steps 5–8 — per the plan
