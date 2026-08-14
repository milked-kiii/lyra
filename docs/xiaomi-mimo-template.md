# Xiaomi MiMo Text Model Template

This project now routes the host text provider through Xiaomi MiMo:

- [hostTextProvider.ts](D:/Lyra/src/domain/hostTextProvider.ts)
- [hostTextProvider.test.ts](D:/Lyra/src/domain/hostTextProvider.test.ts)

## 1. Add env vars

In your local .env.local, replace the old Qwen block with:

`env
HOST_TEXT_PROVIDER=mimo
XIAOMI_API_KEY=your_xiaomi_api_key_here
XIAOMI_TEXT_MODEL=mimo-v2.5
XIAOMI_TEXT_BASE_URL=https://platform.xiaomimimo.com/v1
`

## 2. Server-side request shape

Use XIAOMI_API_KEY on the server side only.

`	s
const response = await fetch(${env.XIAOMI_TEXT_BASE_URL}/chat/completions, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: Bearer 
  },
  body: JSON.stringify({
    model: env.XIAOMI_TEXT_MODEL ?? 'mimo-v2.5',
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

## 4. Current wiring

The active wiring is:

1. /api/host-text in ite.config.ts
2. /api/chat in ite.config.ts
3. Both now use Xiaomi MiMo when HOST_TEXT_PROVIDER=mimo

## 5. Keep secrets server-side

Do not expose XIAOMI_API_KEY in React code.
Only read it in the Vite dev server or your backend.
