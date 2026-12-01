# UI Polish: Shared Design System, Live Call Screen, Rewarding Results — Design

Date: 2026-11-30
Status: Approved 2026-11-30, ready for implementation planning
Mockups: https://claude.ai/artifact/Jc7ydfgqurz2ZLMTM23DbJ (approved). Workstream D's three
new behaviors (recommended rep, "Different person", per-scenario goal) are confirmed in scope.

Three workstreams, ordered by dependency. Workstream A unblocks B and C on web;
mobile B/C can start immediately because mobile already has tokens.

---

## Current state (verified 2026-11-30)

**Web (`web/`)**
- `tailwind.config.ts` has an empty `theme.extend` — no tokens.
- Surface greys are mixed: `bg-gray-900` ×73, `bg-gray-800` ×56, `bg-slate-800` ×31,
  `bg-gray-950` ×30, `bg-slate-900` ×21.
- Accent is split across three hues: `blue` (~195 uses), `indigo` (~82), `sky` (~73).
- Radii are mixed: `rounded-xl` ×132, `rounded-lg` ×106, `rounded-2xl` ×86, plus `md`/`sm`/`3xl`.
- Primitives exist in `web/components/ui/` (`PageHeader`, `SectionCard`, `StatCard`/`StatStrip`,
  `DataTable`, `EmptyState`, `ScoreBadge`) but only 2 of 40 pages import them.
- Native `alert()`/`confirm()` in 7 files; skeletons on only 3 pages.
- Font: Plus Jakarta Sans (Google Fonts import in `globals.css`). Icons: `lucide-react`.

**Mobile (`mobile/`)**
- `lib/theme.ts` defines `colors` (OLED black, sky-500 `#0EA5E9` accent, iOS semantic
  greens/yellows/reds), `spacing`, `radius`, `typography`, `shadow()`, `accentShadow()`.
  Imported by 27 files. ~32 hard-coded hex values remain outside it.
- Motion: only `components/ScoreReveal.tsx` uses `Animated` and `expo-haptics`.
- `train/call.tsx` (444 lines): states `connecting | connected | ending`, `isSpeaking` from
  Vapi `speech-start`/`speech-end`; visual feedback is a ring style toggle and a live dot.
- `train/assessment.tsx` (764 lines): single long scroll.
- `Alert.alert` in 4 files; `ActivityIndicator` in 10.
- `react-native-reanimated` is **not** installed.

---

## Decisions & assumptions

1. **Mobile's tokens are the source of truth.** The brand is OLED dark + sky-500 accent.
   Web adopts it; mobile does not change palette.
2. **Scope is the signed-in app.** Marketing pages (`/`, `lp`, `lp2`, `about`, `pricing`)
   and `sentry-example-page` are out of scope.
3. **Web stays dark-only.** No light mode in this pass.
4. **Web switches to Inter (approved 2026-11-30)**, replacing Plus Jakarta Sans, to sit
   closer to the iOS system font. Load via `next/font/google` in `web/app/layout.tsx`
   (self-hosted, no layout shift) and remove the Google Fonts `@import` from
   `globals.css`. Because the font is set on `html`, marketing pages change too — accepted,
   no separate marketing font. Mobile keeps the system font (SF / Roboto).
5. **No new animation libraries.** Web: Tailwind/CSS transitions + keyframes. Mobile: RN
   `Animated` (already used). Adding Reanimated needs a native rebuild + TestFlight
   cycle — not worth it for this scope.
6. **No new UI dependency on web** (no shadcn/Radix/sonner). Build the 3 missing
   primitives (Dialog, Toast, Skeleton) in-house, ~50 lines each.
7. **Visual-only on shared review pages.** `2026-08-07-contact-mode-and-session-review-design.md`
   Feature 2 owns the share/review *behavior* (comments, share modes). This spec only
   restyles; whichever lands second rebases onto the other. No conflicting logic.

---

## Workstream A — Shared design system (web)

### Tokens

Add to `web/tailwind.config.ts` `theme.extend`, values mirrored from `mobile/lib/theme.ts`:

| Token | Value | Replaces |
|---|---|---|
| `bg` | `#0A0A0A` | `gray-950` page backgrounds |
| `surface` | `#141414` | `gray-900`, `slate-900` cards |
| `surface-alt` | `#1C1C1E` | `gray-800`, `slate-800` inputs/rows |
| `surface-high` | `#242426` | `gray-700` hover/raised |

**Web-only deviation (approved 2026-11-30):** web uses a softer `#0A0A0A` page
background instead of OLED `#000` for large monitors. Surfaces shift up one step
so cards keep visible contrast against the lighter page (`#0D0D0D` on `#0A0A0A`
would be indistinguishable). Mobile keeps `#000`/`#0D0D0D`/`#141414`/`#1C1C1E`.
Accent, text, border and score tokens are identical across apps.
| `accent` / `accent-dark` / `accent-light` | `#0EA5E9` / `#0284C7` / `#38BDF8` | all `blue-*`, `indigo-*`, `sky-*` brand uses |
| `text-muted` | `#8E8E93` | `gray-400`, `slate-400` |
| `text-dim` | `#3A3A3C` | `gray-600` |
| `border` / `border-strong` | `rgba(255,255,255,.07)` / `.16` | `border-white/10`, `gray-800` borders |
| `score-green/yellow/red` | `#30D158` / `#FFD60A` / `#FF453A` | ad-hoc `emerald`/`amber`/`red` score colors |

Radii: `sm 8px`, `md 14px`, `lg 20px` (same as mobile). Rule: inputs/buttons `md`,
cards `lg`, chips `full`. Drop `rounded-3xl`, `rounded-sm`.

Type scale (matches mobile `typography`): title 28/700/-0.3, heading 20/600,
body 15/22, caption 13/18 muted, label 11 uppercase 0.8 tracking 600.

Semantic non-brand colors (e.g. a purple "coach" badge) stay as-is if they encode
meaning; only *brand/accent* uses collapse to `accent`.

### Primitives

Existing (restyle to tokens, no API change): `PageHeader`, `SectionCard`, `StatCard`,
`StatStrip`, `DataTable`, `EmptyState`, `ScoreBadge`.

New in `web/components/ui/`:
- `Button` — variants `primary | secondary | ghost | danger`, sizes `sm | md`, `loading` prop.
- `Dialog` + `useConfirm()` — promise-based replacement for `confirm()`; Esc/overlay close, focus trap.
- `Toast` + `useToast()` — bottom-right stack, auto-dismiss 4s, `success | error | info`;
  replaces `alert()`.
- `Skeleton` — move/extend existing `components/skeleton.tsx` into `ui/`.

### Migration

Page-by-page, highest-traffic first: `dashboard`, `training`, `sessions` + `sessions/[id]`,
`personas`, `team`, `coach`, `playbooks`, then the rest. Each page PR: swap raw classes
for tokens, adopt primitives, replace `alert`/`confirm`, add skeleton loading state.

---

## Workstream B — Live call experience

### Mobile `train/call.tsx`

- **State sequence** with distinct visuals:
  - `connecting`: persona avatar with a slow breathing scale (1.0→1.04, 1.6s loop),
    caption "Calling {persona}…".
  - `connected`: 5-bar voice waveform under the avatar. Bars animate (randomized
    heights, 120ms ticks) while `isSpeaking`, settle to a flat line when silent.
    Label toggles "{speakerLabel} is speaking" / "Your turn" (existing copy).
    Call timer `mm:ss` top-center.
  - `ending`: waveform collapses, caption "Saving your call…", end button shows spinner.
- **Haptics** (`expo-haptics`, already installed): `impactMedium` on connect,
  `notificationSuccess` on call end, `impactLight` on End button press.
- **Persona header**: avatar, name, scenario chip, contact-mode chip (when Contact Mode ships).
- Replace hard-coded hex values on this screen with `colors.*`.

Assumption: Vapi RN SDK `volume-level` events are not used today. If the SDK emits
them, bars should follow real volume instead of randomized heights — confirm during
implementation; randomized is the fallback.

### Web `training/page.tsx`

Same three states and waveform rendered with CSS keyframes; same copy. No haptics.

---

## Workstream C — Rewarding results

### Mobile `train/assessment.tsx` — new information order

1. **Hero**: `ScoreReveal` (existing count-up + haptic), score color from `score-*`,
   one-line verdict from `summary`.
2. **Top 3 takeaways**: the first strength and the first two improvements as three
   compact cards (icon + one sentence).
3. **Collapsible sections** (collapsed by default): All strengths · All improvements ·
   Full summary · Transcript · Recording (`RecordingPlayer`).
4. **Sticky footer**: primary "Try again" (same persona), secondary "Done".

Existing XP/streak/mastery widgets stay; they move below the takeaways.

### Web `sessions/[id]`

Same order on a two-column layout ≥1024px: left = hero + takeaways + sections,
right = sticky transcript. Clicking an improvement that quotes the transcript
scrolls to and highlights that line, **only if** the assessment already has a quote/
line reference — no assessment schema change in this spec.

### Polish sweep (both apps)

- Mobile: `Alert.alert` → in-app bottom sheet/toast where non-destructive (destructive
  confirms may stay native — they're platform-correct on iOS). `ActivityIndicator`
  full-screen loaders → skeleton placeholders on list screens (`sessions`, `playbooks`, `train`).
- Web: covered by Workstream A migration.

---

## Workstream D — Scenario selection and call options (mobile, mirrored on web training)

Current: `train/index.tsx` is a `SectionList` with emoji icons and emoji medals; tapping
picks a random persona and pushes `train/pre-call.tsx`, which shows the persona, difficulty
pills, the opening line, static tips and Start Call.

### Choose scenario (`train/index.tsx`)

- Header: greeting + "Pick your next rep".
- Mastery card: progress bar (medaled / total), gold/silver/bronze counts as colored dots
  (no emoji), streak.
- **Recommended card** — *new behavior*: suggests one scenario from the user's most recent
  improvement theme. v1 rule (deterministic, no LLM — CLAUDE.md Rule 5): the scenario of the
  user's lowest-scoring session in the last 14 days, with that session's first improvement as
  the headline. Hidden when the user has no sessions.
- Segmented control: Technician / Business development (biz dev split into Cold call and
  Discovery meeting subsections).
- Scenario rows: line icon (replaces `ScenarioConfig.icon` emoji), label, one-line
  description, medal chip, best score ("Not tried" when none).

### Call options (`train/pre-call.tsx`)

- Back button + scenario label.
- Persona hero card: initials avatar, name, personality chip, brief description.
- **"Different person"** — *new behavior*: re-rolls the random persona for the same scenario
  without going back.
- **How you meet** — the Contact Mode picker owned by the 2026-08-07 spec, styled as a
  segmented control. Hidden for `homeowner_inbound` / `homeowner_facetime` per that spec.
- Difficulty segmented control with a one-line meaning under it (copy derived from
  `DIFFICULTY_MODIFIERS`, using the persona's first name).
- "They'll open with" quote card (opener follows contact mode once Contact Mode ships).
- "Your goal" card — one line per scenario/contact mode. *New content*: needs a `goal`
  string added to `ScenarioConfig` (and per contact mode).
- "Before you start" tips collapsed by default.
- Sticky footer: "Start call with {first name}" ("Start visit" for in-person modes) and
  remaining minutes from `GET /api/calls/check-minutes`.

---

## Out of scope

Light mode, marketing pages, Cmd+K command palette, persona gallery redesign,
fonts beyond Inter, Reanimated, assessment schema changes. (Cmd+K and persona gallery are
candidates for a follow-up spec.)

## Success criteria

- `grep -rE '(bg|text|border)-(gray|slate|blue|indigo)-[0-9]' web/app web/components`
  returns only documented semantic exceptions.
- `grep -rE '\balert\(|\bconfirm\(' web/app` returns nothing.
- Every in-scope web page imports at least `PageHeader` from `components/ui`.
- Mobile call screen shows three visually distinct states and fires haptics on
  connect/end (verified on physical device — simulator can't run Vapi).
- Mobile assessment: score + 3 takeaways visible without scrolling on an iPhone 15
  viewport.
- `npm run build` and `npm run lint` pass in `web/`.

## Open questions

1. ~~Web background~~ — resolved: `#0A0A0A` (see Tokens).
2. ~~Web font~~ — resolved: Inter (see Decisions #4).
3. ~~Mockups~~ — resolved: built and approved (link above).

## Implementation notes (2026-11-30)

- Web tokens live in `@theme` in `web/app/globals.css` (Tailwind v4), and the existing
  `gray`/`slate`/`blue`/`indigo`/`sky` ramps are remapped there. Existing classes now pick up the
  shared colours, so the success criterion that greps for raw grey/blue classes no longer
  applies. New code uses semantic tokens (`bg-surface`, `text-muted`, `bg-accent`, …).
- `components/skeleton.tsx` stays where it is (it already uses the remapped palette).
- Not done in this pass: adding `PageHeader` to every page; restyling web training's
  scenario-select and options screens beyond the palette change; the remaining-minutes line
  on mobile call options (mobile has no client for `/api/calls/check-minutes`);
  "Show in transcript" links (assessments carry no line references).
