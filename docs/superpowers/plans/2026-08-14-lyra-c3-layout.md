# Lyra C3 Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the real animated Lyra Orb into the right player composition, convert the left side into a dialogue-first C3 soundfield, and add progressive hover/focus disclosure to the player.

**Architecture:** `RadioView` keeps one `LiquidHostOrb` instance and moves it from `.soundfield-focus` into a new right-side `.lyra-player-cluster`. `LiquidHostOrb` gains an explicit `renderMode="canvas"` path that does not initialize or render the MP4. CSS controls the desktop composition, C3 ambient wave layer, and hover/focus-within states without animating layout dimensions.

**Tech Stack:** React 19, TypeScript, Canvas 2D, CSS, Vite, Vitest.

## Global Constraints

- The right-side Orb is the only Orb in the radio screen.
- Reuse the real `LiquidHostOrb`; do not replace it with CSS art.
- Radio screen uses Canvas-only Orb rendering with no MP4 initialization.
- Hover is progressive enhancement; keyboard focus and touch/click keep primary actions available.
- Preserve the existing background, dialogue, input, and player visual language.
- Respect `prefers-reduced-motion`.

---

### Task 1: Canvas-only LiquidHostOrb mode

**Files:**
- Modify: `src/LiquidHostOrb.tsx`
- Test: `src/LiquidHostOrb.test.ts`

- [ ] Add `renderMode?: 'hybrid' | 'canvas'` to `LiquidHostOrbProps`.
- [ ] Export a pure `shouldInitializeOrbVideo(renderMode)` helper and test that canvas mode returns false.
- [ ] Skip `createVideoLumaKeyRenderer` and hide/omit video behavior when canvas mode is active.
- [ ] Run `npx vitest run src/LiquidHostOrb.test.ts`.

### Task 2: C3 radio composition

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/styles.css`

- [ ] Remove the Orb from `.soundfield-focus` and make the left focus dialogue-only.
- [ ] Add an aria-hidden `.soundfield-traces` layer with four low-opacity rings.
- [ ] Wrap right status, real Canvas Orb, and player card in `.lyra-player-cluster`.
- [ ] Move the dynamic music status into `.player-flow-status` above the cluster.
- [ ] Keep the Lyra profile trigger in the player card.

### Task 3: Progressive player interaction

**Files:**
- Modify: `src/styles.css`

- [ ] Keep transport controls visible at rest.
- [ ] Make feedback/retune low-emphasis at rest and fully reveal on `:hover` and `:focus-within` using opacity/transform only.
- [ ] Add a small leftward card shift and subtle Orb response on cluster hover.
- [ ] Add reduced-motion overrides.

### Task 4: Verification

- [ ] Run `npx tsc --noEmit`.
- [ ] Run `npx vitest run src/LiquidHostOrb.test.ts src/styles.test.ts`.
- [ ] Run `npm run build`.
- [ ] Capture the live 1280px radio screen and verify no overlap between dialogue, input, cluster, and status.
- [ ] Verify hover, profile trigger, play/next, and feedback remain reachable.
