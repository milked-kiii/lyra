# Personal Music Radio MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the smallest working personal music radio loop: onboarding answers produce a playable first recommendation, feedback changes session state, and the next recommendation reflects the feedback.

**Architecture:** Use a React + Vite client with local TypeScript domain modules. The first version keeps state in the browser, uses a typed local track catalog with remote playable audio URLs, and isolates recommendation logic from playback so a real provider can replace the demo source later.

**Tech Stack:** React, Vite, TypeScript, Vitest, CSS modules through plain CSS, browser `audio`.

---

## Minimal Executable Loop

1. User answers three onboarding prompts.
2. The app creates a `UserProfile` and `RadioSession`.
3. The recommender chooses a non-rock, Chinese/English-prioritized, playable track.
4. The UI renders one current track with English host line, Chinese subtitle, and audio playback.
5. User clicks one feedback action.
6. The session updates exploration level, skip count, history, and current direction.
7. The recommender returns a different next track that reflects the feedback.

## File Structure

- `package.json`: scripts and dependencies.
- `index.html`: Vite entry.
- `src/main.tsx`: React bootstrap.
- `src/App.tsx`: app composition and state transitions.
- `src/styles.css`: visual system and responsive layout.
- `src/domain/types.ts`: shared domain types.
- `src/domain/tracks.ts`: local track catalog with online audio URLs.
- `src/domain/recommender.ts`: profile creation, session creation, feedback reducer, next-track selection.
- `src/domain/scripts.ts`: English host lines and Chinese subtitles.
- `src/domain/recommender.test.ts`: core behavior tests.

## Task 1: Project Skeleton

**Files:**
- Create: `package.json`
- Create: `index.html`
- Create: `src/main.tsx`
- Create: `src/App.tsx`
- Create: `src/styles.css`

- [ ] **Step 1: Create Vite React TypeScript dependencies and scripts**

Use `package.json` with `dev`, `build`, `preview`, and `test` scripts.

- [ ] **Step 2: Add minimal React bootstrap**

Wire `index.html`, `src/main.tsx`, and a temporary `App` component.

- [ ] **Step 3: Install dependencies**

Run: `npm install`

- [ ] **Step 4: Verify skeleton**

Run: `npm run build`

Expected: Vite builds successfully.

## Task 2: Recommendation Domain With TDD

**Files:**
- Create: `src/domain/types.ts`
- Create: `src/domain/tracks.ts`
- Create: `src/domain/scripts.ts`
- Create: `src/domain/recommender.ts`
- Create: `src/domain/recommender.test.ts`

- [ ] **Step 1: Write failing tests**

Test these behaviors:

- Creates a profile from onboarding answers and always excludes rock.
- First recommendation is playable and not rock.
- `too_familiar` increases exploration.
- repeated `next` feedback eventually lowers route confidence and changes direction.
- next recommendation does not repeat the current track.

- [ ] **Step 2: Run tests and confirm failure**

Run: `npm test -- --run`

Expected: tests fail because domain modules are missing.

- [ ] **Step 3: Implement minimal domain modules**

Create typed track data, profile/session helpers, feedback reducer, and candidate scoring.

- [ ] **Step 4: Run tests and confirm pass**

Run: `npm test -- --run`

Expected: all recommender tests pass.

## Task 3: Single-Track Radio UI

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Build onboarding state**

Render three compact prompts with clickable options and optional text fields.

- [ ] **Step 2: Start session**

On submit, create a profile, create a session, request the first recommendation, and enter radio mode.

- [ ] **Step 3: Render radio mode**

Show one track, artist, language/style chips, English host line, Chinese subtitle, an audio player, and five feedback buttons.

- [ ] **Step 4: Wire feedback loop**

Each feedback button updates session state and requests the next recommendation.

## Task 4: Playback And Provider Boundary

**Files:**
- Modify: `src/domain/types.ts`
- Modify: `src/domain/tracks.ts`
- Modify: `src/App.tsx`

- [ ] **Step 1: Represent audio provider fields**

Each track includes `source`, `streamUrl`, `externalUrl`, and `playable`.

- [ ] **Step 2: Use online playable demo audio**

Use remote audio URLs for the MVP so the browser can play without local downloads.

- [ ] **Step 3: Add fallback**

If a selected track is not playable, recommendation selection should skip it.

## Task 5: Verification

**Files:**
- No production file changes expected unless verification reveals issues.

- [ ] **Step 1: Run tests**

Run: `npm test -- --run`

Expected: all tests pass.

- [ ] **Step 2: Run build**

Run: `npm run build`

Expected: build succeeds.

- [ ] **Step 3: Start local dev server**

Run: `npm run dev -- --host 127.0.0.1`

Expected: app is available at a local URL.

- [ ] **Step 4: Manual smoke test**

Open the app, complete onboarding, play the current track, click feedback, and verify the next recommendation changes.

