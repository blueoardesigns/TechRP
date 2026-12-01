# UI Polish & Design System — Implementation Plan

Spec: `docs/superpowers/specs/2026-11-30-ui-polish-design-system-design.md`
Prereq done: Contact Mode / shared review branch merged into master (a51f0d2).

## Approach change vs spec (Rule 7)

Web is on **Tailwind v4** (`@import "tailwindcss"` in `globals.css`), so tokens live in a
`@theme` block, not `tailwind.config.ts`. Instead of rewriting ~1,500 color classes across
40 pages, override the `gray`/`slate` ramps with the shared neutral ramp and the
`blue`/`indigo`/`sky` ramps with the sky accent ramp inside `@theme`. Every existing class
snaps to the brand at once with near-zero diff; new code uses semantic tokens
(`bg-surface`, `text-muted`, `bg-accent`…). Radii are remapped the same way.

## Tasks

### Web
1. `globals.css` `@theme`: neutral + accent ramp overrides, semantic tokens, score colors, radii.
2. Inter via `next/font/google` in `app/layout.tsx`; drop Plus Jakarta `@import`.
3. Primitives in `components/ui/`: `button.tsx`, `toast.tsx` (`ToastProvider`, `useToast`),
   `dialog.tsx` (`ConfirmProvider`, `useConfirm`), `skeleton.tsx` re-export. Providers in layout.
4. Replace `alert()`/`confirm()` in the 7 files with `useToast`/`useConfirm`.
5. `sessions/[id]`: hero score ring + verdict, 3 takeaways, improvements with
   "Show in transcript", strengths, sticky transcript column.
6. `training`: connecting / live / ending states, CSS waveform, timer.

### Mobile
7. `lib/types.ts` + `lib/scenarios.ts`: `goal` per scenario (+ per contact mode where the
   picker applies); line-icon key replacing emoji.
8. `train/index.tsx`: header, mastery card, recommended card (lowest-scoring session in last
   14 days → its scenario + first improvement), segmented Technician/Biz dev, scenario rows
   with icon, medal dot, best score.
9. `train/pre-call.tsx`: persona hero + "Different person" re-roll, segmented contact mode +
   difficulty with description, opener, goal card, collapsible tips, sticky start + minutes.
10. `train/call.tsx`: breathing avatar, waveform (Animated), timer, haptics, state captions.
11. `train/assessment.tsx`: hero → 3 takeaways → collapsible sections → sticky footer.

### Verify
12. `cd web && npm run build && npm run lint`; `cd mobile && npx tsc --noEmit`;
    preview key web pages. Vapi call screen needs a physical device — not verifiable here.
