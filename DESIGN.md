# Lyra Radio DESIGN

## 1. Visual Theme & Atmosphere

**Theme**
Midnight treehouse radio booth.

**One-line direction**
A private AI radio window suspended in a dark treehouse, calm and intimate, with restrained frosted glass and low, warm light.

**Atmosphere keywords**
Private, nocturnal, companionable, slow, editorial, moss-glass, antique brass, muted teal, soft broadcast glow.

**Core composition**
- Single-screen layout only. No dependence on scrolling for the main experience.
- The center liquid host orb is the visual center of gravity during the radio experience.
- The left tilted glass HUD is a secondary conversation layer, not the main panel.
- A quiet right-side utility screen can visualize the night's recommendation direction without competing with the orb.
- The background image stays unchanged in spirit and remains a major source of atmosphere.
- The page should feel like a live radio booth window, not a dashboard and not a chat app.
- Conversation is allowed as a prototype layer, but it should feel like an intimate broadcast side-channel rather than a full messenger product.

## 2. Color Palette & Roles

```css
:root {
  --bg-night: #0b100f;
  --bg-moss: #111917;
  --panel-tint: rgba(20, 30, 26, 0.68);
  --panel-deep: rgba(12, 19, 17, 0.82);
  --panel-border: rgba(192, 171, 121, 0.24);
  --panel-border-soft: rgba(124, 149, 138, 0.18);
  --panel-highlight: rgba(225, 202, 147, 0.12);
  --accent-brass: #c6ad77;
  --accent-brass-dim: #9f8a5d;
  --accent-teal: #7fa39a;
  --accent-teal-deep: #536a63;
  --text-primary: #efe3ca;
  --text-secondary: #cbbfa8;
  --text-muted: #938976;
  --text-ghost: rgba(239, 227, 202, 0.62);
  --success-soft: #9bbd9a;
  --danger-soft: #b69082;
}
```

**Usage rules**
- Gold is a supporting edge color, never the dominant fill.
- Teal exists to cool down the glass and prevent a muddy all-gold UI.
- The panel should read as smoked moss glass, not white frosted glass.
- Background light sources remain warm, while interface accents stay restrained.

## 3. Typography Rules

**Type direction**
- Hero/editorial Chinese: elegant serif or high-contrast songti-style display.
- Utility UI and controls: quiet sans-serif.
- Decorative English line: italic/script-like editorial accent, used sparingly.

**Hierarchy**
- Brand: small, refined, top-left.
- Hero decorative line: medium-large visual anchor positioned in the upper content area.
- Host body copy: readable, multi-line, generous line-height.
- Input and controls: smaller, quieter, operational.

**Typography guardrails**
- No giant English all-caps slogans.
- No overly modern geometric sans as the main personality font.
- Avoid dense paragraph blocks; host copy should breathe.

## 4. Component Stylings

### Host Dialogue Panel
- Radio state keeps the central frosted-glass host stage with the liquid orb, current track, playback, and radio controls.
- Frosted glass with dark tint, soft blur, subtle inner haze.
- Border is low-contrast brass with teal-balanced sub-border.
- No bright gold halo.
- A faint ambient bloom appears only during speaking states.

### Conversation Prototype
- Conversation sits in a separate left-side frosted HUD slab.
- The slab tilts toward the right. Do not add a right-edge fade mask; preserve the glass silhouette.
- Host messages align left and include a small circular liquid-orb avatar on the left edge.
- User messages align right with no avatar, using a WeChat-like sent-message bubble.
- The prototype may use canned local replies; it must still support typing, submit, bubble insertion, and a host typing state.
- Message bubbles stay soft, narrow, and readable; avoid a full-width chat transcript.
- Do not place the large liquid orb inside the chat slab.

### Drift Screen
- The third/right screen is a "tonight drift map" for playful recommendation steering.
- It should expose lightweight modes such as 漂流 / 专注 / 微亮 and visualize direction with quiet orbit lines and small bars.
- It must stay secondary: smaller, more transparent, and calmer than the central orb panel.
- The right screen mirrors the left screen's side tilt when placed on the right: left panel tilts right, right panel tilts left.
- The three screens stay fixed on the home view; do not use horizontal drag or carousel switching.

### Brand Row
- `Lyra` at top-left with a tiny mark.
- Keep adjacent label minimal.
- Remove loud top badges and redundant status chips from the header row.

### Editorial Hero Line
- Remove the large Chinese headline block.
- Place one decorative English line slightly above the previous headline center.
- This line acts as atmospheric framing, not product explanation.

### Host Body Copy
- Chinese host monologue remains the main readable content.
- Structured in short paragraphs.
- No subtitle duplication when the same Chinese text exists in multiple fields.

### User Input Module
- Single elegant inline field integrated into the panel.
- Placeholder tone: invitation to share mood or desired atmosphere.
- It must not look like a messenger app composer.
- Include a single send/action affordance on the right.

### Now Playing Strip
- Visually recessed.
- Much smaller than the dialogue area.
- Minimal cover/thumb, title, artist, tiny tags, slim progress hint.
- Audio state can appear here quietly.

### Feedback Buttons
- Five main controls stay visible:
  - `喜欢这个方向`
  - `不太对味`
  - `太熟了`
  - `来点更新鲜的`
  - `下一首`
- Styled as quiet glass-and-wood chips, not hard rectangular admin buttons.

### Secondary Controls
- `先听歌`
- `重新调频`
- Small, bottom-right or peripheral.
- Always visually secondary.

## 5. Layout Principles

- Center the main panel within the viewport.
- In radio mode, keep the liquid-orb panel centered or slightly right of center.
- Place the chat HUD on the left as an overlay-like companion layer.
- Place the drift map on the right as a third screen when desktop width allows.
- Preserve generous breathing room around the panel so the background still matters.
- Internal layout order:
  1. Left chat HUD: conversation prototype and input module
  2. Center radio panel: brand row, editorial line, liquid host orb, status, now playing strip, feedback controls
  3. Right drift screen: recommendation direction controls
  4. Peripheral secondary controls
- Do not fragment the interface into many equal cards.
- The panel is the product.

## 6. Depth & Elevation

**Panel depth stack**
- Inner mist layer for softness
- Thin rim-light for silhouette
- Clear edge highlights and reflective inner strokes on all glass panels
- Very soft ambient bloom for live presence
- Deep shadow anchoring the panel into the scene

**Important**
- No large neon outer glow.
- No heavy black cards, black avatar holders, or black map nodes inside the glass.
- Glass panels should remain transparent enough for the background to be faintly visible.
- The panel glow should feel like lamp-lit glass, not sci-fi UI.

## 7. Animation & Interaction

**Interaction tier**
L3 feel with L2 restraint.

### Whole Panel
- Hover: lift brightness by only 2-4%.
- Speaking: slow, small-amplitude liquid motion; it should feel like a calm host talking, never a large wobble.
- Track change: inner content transitions; outer frame remains stable.

### Brand Row
- Hover on logo mark: tiny pulse.
- No dropdowns or heavy navigation behavior.

### Editorial English Line
- Static by default.
- On host speech start: soft fade-in and slight upward settle.
- On transition to a new recommendation: can swap to a new line with a short dissolve.
- Never interactive like a link.

### Host Body Copy
- Enter by paragraph, not typewriter text.
- During `Lyra 正在说`: gentle warm emphasis on the copy zone.
- Loading state: soft placeholder copy.
- Error state: inline, non-blocking message.

### User Input Module
- Focus: border and button brighten slightly.
- Typing: optional tiny `Lyra 正在听` feedback nearby.
- Submit: micro compression on the send button, then soft confirmation.
- Submitted text appears as a right-aligned user bubble in prototype mode, followed by a lightweight canned host reply.

### Now Playing Strip
- Hover: slight brightening and progress shimmer.
- Favorite/save icon: tiny fill and spark response.
- Audio unavailable: muted strip with lightweight source link.

### Feedback Buttons
- `喜欢这个方向`: warm confirmation flash, no track switch.
- `不太对味`: cooler confirmation flash, no track switch.
- `太熟了`: enters `调频中`, then triggers content swap.
- `来点更新鲜的`: same as above, with slightly more adventurous teal accent.
- `下一首`: fastest transition cue.

### Secondary Controls
- `先听歌`: active during host speech; cancels speech state and restores music.
- `重新调频`: opens a tiny confirm layer before reset.

## 8. Do's and Don'ts

**Do**
- Make the dialogue panel feel like a live broadcast surface.
- Keep the page single-screen and emotionally focused.
- Let the background remain rich and visible.
- Use gold sparingly and teal as a balancing corrective.
- Treat the English line as editorial decoration, not marketing copy.
- Make the input feel intimate and low-pressure.
- Keep now-playing information small and recessive.

**Don't**
- Do not use bright gold borders or glaring halos.
- Do not reintroduce top status pills that clutter the header.
- Do not add left-bottom floating widgets or extra HUD noise.
- Do not make the UI look like a SaaS dashboard.
- Do not make the input look like a social chat textbox.
- Do not let the browser default audio controls become the hero.
- Do not use cyberpunk purple-blue lighting.
- Do not fill the panel with too many separate boxes.

## 9. Responsive Behavior

- On mobile, the panel remains the dominant element and stacks vertically.
- Hero decorative line shrinks but stays visible.
- Host copy remains readable without collapsing into dense text.
- Input stays full-width with a clear send affordance.
- Feedback buttons may wrap into two rows but keep large tap targets.
- Secondary controls can tuck below the main control row.

## 10. Required Modules

- Brand row
- Editorial English line in the upper content area
- Host body copy area
- User input module
- Recessed now-playing strip
- Five feedback buttons
- Two secondary controls

## 11. First-Pass Implementation Guardrails

These are hard constraints for Codex so the first implementation lands close to the intended design.

### Visual hard limits
- Do not invent new floating cards beyond the required modules.
- Do not use a bright gold border above `rgba(..., 0.28)` equivalent intensity.
- Do not use pure white frosted fills for the panel.
- Do not place large Chinese headline text back into the hero area.
- Keep the decorative English line above the body copy and visually centered-left within the upper content zone.
- The song strip must be visibly smaller and lower-contrast than the input module.

### Composition hard limits
- Keep everything meaningful inside one central panel.
- Avoid relying on page scroll for core actions.
- Maintain one dominant focal point only.
- Keep the bottom secondary controls visually separated from the main five feedback buttons.

### Motion hard limits
- No looping flashy animations.
- No bouncing UI.
- No typewriter effect for the main host speech.
- No full-panel movement during track changes; only inner content transitions.

### Product hard limits
- No freeform multi-message chat history.
- No playlists, sidebars, settings trays, or auxiliary dashboards in this pass.
- No large album art block.
- No duplicate display of the same Chinese host line as both title and subtitle.

### Implementation preference
- Build the page as a composition-first layout, then layer state styling on top.
- Hide default browser audio chrome as the hero interface; expose only minimal custom status where needed.
- Favor CSS variables for all color and glow decisions so tuning is possible in one place.
