import type { FeedbackType, Track } from './types';

const LYRA_RADIO_HOST_SKILL_FILES = ['soul.md', 'prompts.md', 'rules.md'];

export type HostTextIntent = 'opening' | 'interlude' | 'transition';

export interface XiaomiChatRequest {
  provider: 'mimo-text';
  baseUrl: string;
  path: '/chat/completions';
  body: {
    model: string;
    messages: Array<{
      role: 'system' | 'user';
      content: string;
    }>;
    temperature: number;
  };
}

export interface HostTextPromptInput {
  intent?: HostTextIntent;
  message: string;
  currentTrack: Track;
  nextTrack: Track;
  feedback: FeedbackType;
  moodText: string;
  contextText: string;
  hostSkillText?: string;
}

export interface HostTextResult {
  en: string;
  zh: string;
}

const DEFAULT_XIAOMI_BASE_URL = 'https://platform.xiaomimimo.com/v1';

export function loadLyraRadioHostSkill(
  projectRoot: string,
  readTextFile: (filePath: string) => string
): string {
  return LYRA_RADIO_HOST_SKILL_FILES.map((fileName) => {
    const filePath = `${projectRoot}/skills/lyra-radio-host/${fileName}`;
    return readTextFile(filePath).trim();
  }).join('\n\n');
}

export function textToXiaomiChatRequest(input: {
  system: string;
  user: string;
  model?: string;
}): XiaomiChatRequest {
  return {
    provider: 'mimo-text',
    baseUrl: DEFAULT_XIAOMI_BASE_URL,
    path: '/chat/completions',
    body: {
      model: input.model ?? 'mimo-v2.5',
      messages: [
        { role: 'system', content: input.system },
        { role: 'user', content: input.user }
      ],
      temperature: 0.9
    }
  };
}

export function buildHostTextPrompt(input: HostTextPromptInput): string {
  return [
    '为私人音乐电台写一段中文主持词。',
    'Return valid JSON only: {"en":"...","zh":"..."}',
    'Requirements:',
    `User message: ${input.message}`,
    '- 直接用中文说，不要英文，不要中英字幕结构。',
    '- JSON 的 en 和 zh 两个字段都填同一段中文主持词，方便旧播放器字段继续工作。',
    '- 语气要像有人在电台里娓娓道来，不要像推荐算法解释。',
    '- 优先从这首歌的创作背景、背景故事、打动点、制作细节或歌手表达切入；如果没有可靠事实，就说“听起来像”的创作处境和声音里的打动点，不要编造具体年份、地点、人物关系。',
    '- 每次换一个讲述角度：可以讲一个声音细节、一句旋律的停顿、一次情绪转折，或者它为什么会让人愿意多听一遍。',
    '- 避免词语：recommend, algorithm, because, 相似, 算法, 推荐。',
    `Current track: ${input.currentTrack.title} - ${input.currentTrack.artist}`,
    `Next track: ${input.nextTrack.title} - ${input.nextTrack.artist}`,
    `User mood: ${input.moodText}`,
    `User context: ${input.contextText}`,
    `Feedback event: ${input.feedback}`,
    '长度：至少 4 句，可以自然停顿。'
  ].join('\n');
}

export function buildHostTextMessages(input: HostTextPromptInput): {
  system: string;
  user: string;
} {
  const intent = input.intent ?? 'transition';
  const messageMode = classifyHostMessageMode(input.message, input.feedback, input.moodText, input.contextText);

  return {
    system: [
      'You are Lyra, a late-night companion DJ.',
      'Speak with warmth, restraint, intimacy, and a little atmosphere.',
      'Do not explain recommendation logic.',
      'If the listener asks a direct question, answer it plainly before any musical narration.',
      'Do not answer every question with the same poetic template.',
      input.hostSkillText ? `Project-local Lyra host skill:\n${input.hostSkillText}` : '',
      'Return valid JSON only: {"en":"...","zh":"..."}'
    ]
      .filter(Boolean)
      .join('\n\n'),
    user: [
      buildIntentInstruction(intent),
      `User message: ${input.message}`,
      `Message mode: ${messageMode}`,
      '直接用中文说，不要英文，不要中文字幕。',
      '返回 JSON：{"en":"中文主持词","zh":"同一段中文主持词"}。',
      '两个字段都必须是同一段中文，因为旧播放器仍从 en 字段取 TTS 文本。',
      '要像真人主持人娓娓道来，带一点审美判断和陪伴感。',
      '优先讲这首歌的创作背景、背景故事、打动点、制作细节或歌手表达，不要只讲抽象氛围。',
      '如果你不知道可靠事实，不要编造具体年份、地点、人物关系；可以诚实地从听感推断“它听起来像在处理什么情绪/处境”，并说明声音里真正打动人的地方。',
      '每次只抓一个具体切口：一个音色、一句旋律、一次停顿、一个情绪转折、一个耐听的制作细节。不要模板化，不要总用同一种开头和句式。',
      'This is a companion radio monologue, not fact-checked music journalism; be specific in listening details, careful with factual claims.',
      `Current track: ${input.currentTrack.title} - ${input.currentTrack.artist}`,
      `Next track: ${input.nextTrack.title} - ${input.nextTrack.artist}`,
      `User mood: ${input.moodText}`,
      `User context: ${input.contextText}`,
      `Feedback event: ${input.feedback}`,
      `Host intent: ${intent}`,
      '不要使用固定套话，不要说 No drama, we move，不要说“推荐/算法/根据你的喜好”。'
    ].join('\n')
  };
}

function buildIntentInstruction(intent: HostTextIntent): string {
  if (intent === 'opening') {
    return 'Write a station-opening Chinese monologue, 45 到 90 秒 spoken length, as the first track starts under the voice.';
  }

  if (intent === 'interlude') {
    return 'Write a between-songs radio interlude in Chinese, 25 到 45 秒 spoken length, while music keeps flowing.';
  }

  return 'Write a Chinese transition after the listener actively changed the lane, around 15 到 30 秒 spoken length.';
}

export function extractTextCompletion(response: unknown): string | null {
  const payload = response as {
    choices?: Array<{
      message?: {
        content?: string;
      };
    }>;
  };

  return payload.choices?.[0]?.message?.content ?? null;
}

export function parseHostTextJson(text: string): HostTextResult {
  const parsed = JSON.parse(extractJsonObjectText(text)) as Partial<HostTextResult>;

  if (!parsed.en || !parsed.zh) {
    throw new Error('Host text response must include both "en" and "zh".');
  }

  return {
    en: parsed.en,
    zh: parsed.zh
  };
}

function extractJsonObjectText(text: string): string {
  const trimmed = text.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (unfenced.startsWith('{') && unfenced.endsWith('}')) {
    return unfenced;
  }

  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return unfenced.slice(start, end + 1);
  }

  return unfenced;
}

export function normalizeHostTextResult(input: HostTextResult): HostTextResult {
  return {
    en: input.en.trim(),
    zh: input.zh.trim()
  };
}

function classifyHostMessageMode(
  message: string,
  feedback: FeedbackType,
  moodText: string,
  contextText: string
): string {
  const combined = `${message} ${feedback} ${moodText} ${contextText}`.trim().toLowerCase();
  if (combined.includes('next') || combined.includes('切') || combined.includes('换')) {
    return 'question-change';
  }
  if (combined.includes('喜欢') || combined.includes('什么') || combined.includes('你喜欢')) {
    return 'question-direct';
  }
  return 'statement';
}
