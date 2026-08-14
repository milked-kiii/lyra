# Continuous Radio Host Design

## Why This Exists

Lyra is moving away from the earlier "stop before every song, speak, then play" flow.
That flow proved useful for validating host voice, but it feels too much like a gated
recommendation player. The better product direction is a real personal radio station:
music keeps flowing, while the host occasionally speaks over it like a companion DJ.

The intended feeling is:

- The user enters and is pulled into a mood by a longer opening monologue.
- Music does not stop just because the host speaks.
- When the host speaks, the music ducks lower so the voice is clear.
- Later interludes appear occasionally with atmosphere, background, durable listening notes,
  and small stories.
- The host should not sound like it is explaining a recommendation algorithm.

## Current State Before This Change

The current implementation still uses a blocking host flow:

- `App.tsx` stores a `pendingRecommendation`.
- Track-changing feedback creates the next recommendation but keeps the old track visible.
- The host line is generated and sent to `/api/tts`.
- When host audio ends, `onHostLineFinished` swaps in the pending recommendation.
- If the host voice fails, the user can press `Skip host interlude`.

Important recent fixes:

- Xiaomi MiMo text generation is now active behind `/api/host-text`.
- Xiaomi MiMo TTS is now active behind `/api/tts`.
- The local `.env.local` should use the China DashScope endpoints for the current key:
  - `XIAOMI_TEXT_BASE_URL=https://platform.xiaomimimo.com/v1`
  - `XIAOMI_TTS_URL=https://platform.xiaomimimo.com/v1/audio/speech`
- Text generation timeout must not block TTS. If host text times out, use fallback text and still request voice.
- Frontend TTS timeout was removed. The app should not auto-skip host voice just because it is slow.

## New Product Direction

The next product direction is "continuous radio host mode":

1. User starts the station.
2. The first track begins, ideally at a low volume.
3. The host gives a longer opening monologue.
4. While the host speaks, music volume is ducked lower.
5. When host audio ends, music volume returns to normal.
6. Songs continue playing and auto-advancing.
7. The host occasionally inserts shorter interludes without stopping music.

This changes the mental model from:

```text
host -> song -> host -> song
```

to:

```text
music bed keeps moving
host appears on top when useful
```

## MVP Scope For The Next Build

Build only the smallest usable version:

- Add an opening monologue when the station starts.
- Keep the first song playing under the host voice.
- Duck music volume while host audio plays.
- Restore music volume when host audio ends.
- Add a simple interlude scheduler:
  - after every 3 tracks, maybe speak once;
  - on `more_novel`, `too_familiar`, or repeated `next`, maybe speak;
  - include a cooldown so the host does not talk too much.
- If host text fails, use fallback text.
- If host voice fails, music keeps playing and the host interlude is skipped silently or shown as unavailable.

## Do Not Build Yet

Do not build these in the next pass:

- Real music background research or fact checking.
- Complex long-term user memory.
- True realtime two-way voice conversation.
- Full sound mixing engine.
- Fine-grained DJ timing based on beats, silence, or song sections.
- A large frontend redesign.
- A complete replacement of the recommendation algorithm.

## Core Modules To Add Or Refactor

### `hostOpening`

Purpose:
Generate the first longer host monologue.

Inputs:

- user mood
- user context
- novelty preference
- first track
- current route confidence or station flavor

Output:

```ts
{
  en: string;
  zh: string;
  intent: 'station-opening';
}
```

Behavior:

- 20-45 seconds when spoken.
- English voice, Chinese subtitles.
- Should feel like a companion DJ setting the room.
- Should mention the first song as an entry point, not as a mechanical recommendation.

### `hostInterludeScheduler`

Purpose:
Decide when the host should speak after the opening.

Initial rules:

- Speak after every 3 completed tracks.
- Speak after meaningful route changes.
- Speak after repeated skips.
- Do not speak more than once per 2 tracks.
- Do not speak while another host clip is already playing.

This should be deterministic first. Avoid LLM-driven scheduling until the audio behavior is stable.

### `hostVoice`

Purpose:
Request host speech audio.

Current backend:

- `/api/host-text` for text.
- `/api/tts` for Qwen TTS.

Next behavior:

- Voice generation failure should not block music.
- Opening and interlude prompts should use different text templates.
- Text fallback should still go through TTS.

### `ducking`

Purpose:
Control music volume while host voice plays.

Initial values:

- Normal music volume: `1.0`
- Ducked music volume: `0.22` to `0.35`
- Fade duration: `350ms` to `600ms`

Behavior:

- On host audio start: fade music down.
- On host audio end or failure: fade music back up.
- If the user has manually set volume later, duck relative to that base volume.

For the MVP, direct `<audio>.volume` changes are enough. Web Audio API is not needed yet.

## Main Technical Difficulty

The hardest part is replacing the blocking host state with parallel audio state.

Current state:

```text
pendingRecommendation blocks the next track until host ends
```

Target state:

```text
music recommendation changes normally
host audio is a parallel overlay
ducking is tied to host playback state
```

This means `pendingRecommendation` may become unnecessary or should be limited to legacy transition behavior.

## Decisions Already Made

- Host speaks in English.
- Subtitles remain Chinese.
- User dislikes rock; recommendation should continue excluding rock.
- Chinese and English music should stay roughly balanced.
- Music should keep playing during host speech.
- Host speech should cause music ducking, not pausing.
- Opening monologue should be longer than later interludes.
- Later interludes should be occasional, not every song.
- Background/story content can be mood-based and atmospheric first; it does not need to be fact-checked in the MVP.

## Open Decisions

These still need product choices:

- Should opening start before the first song, or should the first song start softly underneath?
  Recommendation: first song starts softly underneath.
- Should host interlude text appear on screen every time?
  Recommendation: yes for now, because subtitles are part of the product.
- Should users have a "quiet mode" button?
  Recommendation: not in the MVP, but likely useful later.
- Should host speak over vocals?
  Recommendation: ignore this for MVP; later use timing metadata or simple delays.
- Should host interludes be generated ahead of time?
  Recommendation: yes, opportunistically pre-generate the next likely interlude after the current one starts playing.

## Suggested Next Implementation Sequence

1. Add tests for ducking:
   - when host audio starts, music audio volume drops;
   - when host audio ends, music audio volume restores.
2. Refactor `RadioView` to keep music playback independent of host playback.
3. Add opening host generation and playback on station start.
4. Remove blocking `pendingRecommendation` behavior for normal track changes.
5. Add a simple track-count-based interlude scheduler.
6. Keep `/api/host-text` and `/api/tts` as backend boundaries.

## Validation Checklist

Before calling the new mode complete:

- Starting the station plays music.
- Opening host voice plays.
- Music volume lowers while host voice plays.
- Music volume returns after host voice ends.
- Track ending auto-advances without waiting for host.
- Host interlude can occur after several tracks.
- Host failure does not stop music.
- Like and dislike still record feedback without changing track.
- `next`, `more_novel`, and `too_familiar` still change the music direction.

