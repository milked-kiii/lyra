> Note: Qwen integration is paused for now. Active text and voice providers have been switched to Xiaomi MiMo. See [Xiaomi MiMo Template](D:/Lyra/docs/xiaomi-mimo-template.md).

# Qwen Text Model Template

This project previously had a minimal text-model boundary in:

- [hostTextProvider.ts](D:/Lyra/src/domain/hostTextProvider.ts)
- [hostTextProvider.test.ts](D:/Lyra/src/domain/hostTextProvider.test.ts)

## 1. Add env vars

In your local .env.local, keep your existing DashScope key and add:

`env
HOST_TEXT_PROVIDER=qwen
QWEN_TEXT_MODEL=qwen-plus
QWEN_TEXT_BASE_URL=https://dashscope-intl.aliyuncs.com/compatible-mode/v1
`

## 2. Suggested server-side request shape

Use the same DASHSCOPE_API_KEY on the server side only.

`	s
const response = await fetch(${baseUrl}/chat/completions, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: Bearer 
  },
  body: JSON.stringify({
    model: env.QWEN_TEXT_MODEL ?? 'qwen-plus',
    messages: [
      { role: 'system', content: 'You are Lyra, a warm companion DJ.' },
      { role: 'user', content: prompt }
    ],
    temperature: 0.9
  })
});
`

## 3. Expected model output

Ask the model to return JSON only:

`json
{"en":"Keep the lights low for this one.","zh":"这首先把灯光压低一点。"}
`

Then parse it with:

- extractTextCompletion(...)
- parseHostTextJson(...)

## 4. Recommended next wiring

Smallest next integration:

1. Add /api/host-text in ite.config.ts
2. Build prompt from current track, next track, feedback, mood, and context
3. Return { en, zh }
4. Replace the current deterministic host line only for spoken transitions

## 5. Keep out of the frontend

Do not expose DASHSCOPE_API_KEY in React code.
Only read it in the Vite dev server or your future backend.
