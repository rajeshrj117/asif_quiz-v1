# ASIF Learning & Examination Portal (production build)

React (Vite) front end + Express API + **Neon Postgres**. AI (Groq) runs **server-side only**.

## Why your Excel upload failed
`ASIF_20_Questions_Francais_Sans_Options.xlsx` only has `question_id` and `question_french` (no options, no
correct answer). The old demo silently dropped every row without options, so it reported "no valid questions".
Now such rows are imported into an **AI queue**: Groq writes 4 options, marks the correct one, translates to English
and adds explanations. Results are saved as **drafts** — you review/edit, then publish. Students only see published questions.

## Quick start (local)
```bash
npm install
cp .env.example .env        # fill DATABASE_URL, JWT_SECRET, ADMIN_PASSWORD, GROQ_API_KEY
npm run migrate             # creates tables + first admin + default categories (idempotent)
npm run dev                 # API on :3001, web on http://localhost:5173
```
Generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

## Environment variables
| Var | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | Neon **pooled** string (host has `-pooler`), keep `?sslmode=require` |
| `JWT_SECRET` | yes | ≥ 32 chars |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | first run | admin is created by migration if missing (password ≥ 10 chars) |
| `GROQ_API_KEY` | for AI | without it, option-less rows are imported as empty drafts to fill by hand |
| `GROQ_MODEL` | no | default `llama-3.3-70b-versatile` |
| `ALLOWED_ORIGINS` | no | extra trusted origins for cross-origin POSTs (normally not needed) |

## Deploy
**Render / Railway / any Node host (recommended):** build `npm install && npm run build`, start `npm start`, set the env vars
above. The server serves the built UI and the API from one origin and runs migrations on boot. Health check: `/api/health`.

**Vercel:** `vercel.json` + `api/index.js` are included. Run `npm run migrate` once locally against Neon first
(serverless functions don't auto-migrate). Import runs in short requests and AI generation is chunked (10 questions per call),
so the 60 s function limit is fine.

## What changed from the demo
- Real accounts in Postgres: bcrypt password hashes, JWT in an HttpOnly SameSite cookie, role checks on every route,
  login/registration rate limits, Origin check on writes, Helmet CSP. No hard-coded `admin/asif123` any more.
- **Server-side exams:** the browser never receives correct answers during an exam; the server scores, enforces the time
  limit (+60 s grace), makes submit idempotent, and stores a snapshot so old results survive question edits/deletes.
- Excel import: header aliases (accents ignored), duplicate-safe re-uploads (by `question_id` or question text),
  per-row skip reasons. Excel template + student export are generated on the server.
- Question bank: status tabs (published / to review / AI queue / failed), search, pagination, edit modal, bulk publish.
- Optional AI coaching on a student's result (`POST /api/exams/:id/coach`).
- The SheetJS browser dependency is gone (smaller bundle: ~640 KB → ~220 KB).

## Excel columns
`question_french` is the only required column. Optional: `question_id, question_english, option_a_french … option_d_french,
option_a_english …, correct_answer (A–D or 1–4), explanation_french, explanation_english, audio_url, difficulty, time, marks`.
Only `.xlsx` is accepted (re-save old `.xls` files as `.xlsx`).

## Tests
`DATABASE_URL_TEST=postgresql://…/some_throwaway_test_db npm test` — integration tests (auth, import of the real sheet,
mock-Groq enrichment, publish, scoring, permissions). **They drop the public schema**, so only use a throw-away database.

## Known limitations
- AI-written answers can be wrong — that is why they land as drafts. Review before publishing.
- A browser refresh during an exam loses the attempt (the server only scores submitted attempts).
- No email/password-reset flow yet (admin can create accounts; add an email provider to extend).

## UI kit (`src/kit`)

Reusable, accessible, animated components. Screens import them from `./ui.jsx`
(which re-exports the kit), so there is still one import path.

| Component | Use it for |
|---|---|
| `AnimatedButton` | Every button that should feel interactive: hover lift, press squish, click ripple, `loading` state. Variants: `primary secondary outline text danger gradient light`. |
| `GradientCard` | Premium hero/feature cards. Tones: `primary sunset ocean mint`. Pass `onClick` or `href` to make the whole card interactive. |
| `StatCard` | Dynamic statistics (`Stat` is kept as an alias). Counts up when scrolled into view; `loading` shows a skeleton. |
| `AnimatedProgressBar` | Progress / completion. Animates in and on change; omit `value` for indeterminate. |
| `SectionHeader` | Consistent section headings with optional icon, eyebrow and action. |
| `LoadingSkeleton` | Loading placeholders: `stat · card · row · table · text · rect`. Reuses the real grids so nothing jumps. |
| `EmptyState` | Friendly empty screens with icon, message and optional action (`Empty` is kept as a compact wrapper). |
| `NotificationToast` | `useToasts()` + `<ToastViewport>`. `toast('Saved')`, `toast.error(msg)`, `toast.warning(msg)`, `toast.info(msg)`. |
| `AchievementBadge` | Locked/unlocked medals with a progress ring. Tiers: `bronze silver gold special`. |

**Animation.** Framer Motion is not a dependency, so everything is CSS
transitions/keyframes (`src/motion.css`) driven by tokens in `tokens.css`
(`--ease-out`, `--ease-spring`, `--duration-enter`, `--stagger`). Small hooks in
`src/kit/motion.js` cover the rest: `stagger(i)`, `useInView`, `useCountUp`,
`useReducedMotion`. To animate your own element: add `anim-fade-up` (or
`anim-fade-in` / `anim-pop`) and `style={stagger(index)}`.

**Accessibility.** Native `<button>`s; keyboard focus ring everywhere; interactive
cards/badges respond to Enter and Space; toasts use `role="status"` / `role="alert"`,
pause while hovered or focused, and close with Esc; progress bars expose
`aria-valuenow`; skeletons announce "Loading…" once; and all motion is removed or
shortened under `prefers-reduced-motion`.

**Toasts.** Pass `setNotice` down as before. A plain string is still a success toast;
use `setNotice.error(err.message)` for failures so they look like failures.

## Celebrations (results page)
- **Confetti** (`kit/Confetti.jsx`): dependency-free canvas; plays for scores of 50%+ (bigger for 80%+ and new badges).
- **Animated score counter**: `useCountUp` drives the ring number; `kit/AnimatedNumber.jsx` counts up the result metrics.
- **Trophy** (`kit/Trophy.jsx`): inline SVG, gold (80%+), silver (50–79%) or bronze.
- **Badge unlock** (`kit/BadgeUnlock.jsx`): popup for each newly earned badge, plus a lock-opens reveal on the badge card.
- **Friendly messages** (`encouragement.js`): several wordings per score band (stable per result), badge messages, and a toast on submit.
- Celebrations play only the first time a result is viewed (`celebrate.js`, localStorage); "Celebrate again" replays them.
  Everything is off under `prefers-reduced-motion`, and the admin view never celebrates.

## Interactions & card animation (`src/interactions.css`)
Loaded last. Applies to plain `.btn`, `.btn-icon`, chips, segmented buttons, answer `.option`s, list rows and every `.card`,
so screens don't need to change. `AnimatedButton` keeps its ripple and gains the same slight hover scale.
- **Hover:** lift + 1.02 scale on buttons, 1.04 on chips, colour fades everywhere; hover motion only on devices that can hover.
- **Click feedback:** press squish (0.97) with a soft ring that fades on release; chips/options/tabs "pop" when selected.
- **Cards:** soft shadow + border tint on hover; tile cards (`.card-hover`) lift 4px and scale 1.012; icons tilt.
- **Progress:** plain `.progress` bars grow in from the left on first paint (`AnimatedProgressBar` already animated).
- **Dashboard stagger:** the dashboard sections sit in `<div class="dash-flow">` and appear 80 ms apart; cards inside a section
  keep their own stagger on top of the section's delay.
- Everything is switched off under `prefers-reduced-motion`.

## Mascot (`src/kit/Mascot.jsx`, `src/mascot.css`)
One owl, six moods: `hello`, `cheer`, `smile`, `cozy`, `search`, `idea` (any part can be overridden). Pure SVG, design tokens only.
- **Where it appears:** dashboard welcome (hello), exam setup (idea), results coach card (cheer / smile / cozy by score),
  sign-in panel (hello, hidden on short screens), and empty states via `<EmptyState mascot="search" … />`.
  Error states keep their plain icon on purpose.
- **Motion is short-lived, never looping:** it settles in, floats for 3 slow cycles then rests, waves once, blinks 3 times,
  twinkles once. Hovering or tapping the owl replays a wave and a blink. All of it is off under `prefers-reduced-motion`.
- Decorative by default (`aria-hidden`); pass `label` to have it announced.
#   a s i f _ q u i z - v 1  
 #   a s i f _ q u i z - v 1  
 #   a s i f _ q u i z - v 1  
 