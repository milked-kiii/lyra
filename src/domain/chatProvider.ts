import type { FeedbackType, Track, UserProfile } from './types';

export type LyraChatMoodShift = 'none' | 'settle' | 'lift' | 'deepen' | 'change';

export interface LyraChatTurn {
  role: 'host' | 'user';
  text: string;
}

export interface LyraChatPromptInput {
  message: string;
  conversation: LyraChatTurn[];
  profile: Pick<UserProfile, 'moodText' | 'contextText'>;
  currentTrack: Pick<Track, 'title' | 'artist' | 'styles' | 'moods' | 'energy' | 'familiarity'>;
  nextTrack?: Pick<Track, 'title' | 'artist' | 'styles' | 'moods' | 'energy' | 'familiarity'>;
}

export interface LyraChatResult {
  reply: string;
  moodShift: LyraChatMoodShift;
  feedback: FeedbackType | 'none';
  shouldChangeTrack: boolean;
  moodText: string;
  confidence: number;
  reason: string;
}

const DEFAULT_REPLY = '我在。先把声音放得近一点，让这一刻慢慢靠回呼吸里。';

export function buildLyraChatMessages(input: LyraChatPromptInput): {
  system: string;
  user: string;
} {
  const messageMode = classifyMessageMode(input.message);
  return {
    system: [
      'You are Lyra, a private AI radio host and companion.',
      'Reply in warm, restrained Chinese. Keep it intimate, calm, and specific.',
      'Never ask questions. Do not ask what the listener wants next.',
      'If the user asks a question, answer it directly before any music talk.',
      'Do not turn a question into a generic mood-poem if the user is asking for a direct answer.',
      'Do not mention algorithms, model reasoning, JSON, labels, or recommendation mechanics.',
      'Do not use these words or phrases: 推荐, 算法, 根据你, 要不要, 你想, 换什么.',
      'Do not diagnose mental health or give medical advice.',
      'You also decide whether the listener mood changed enough to move the music lane.',
      'If changing tracks, the reply should naturally include: the listener feeling, the direction you are moving the sound, and one compact listening detail or story-like reason for the next song.',
      'Keep reply as one paragraph, 1-2 short sentences, 25-70 Chinese characters.',
      'Return valid JSON only with this schema:',
      '{"reply":"中文回复","moodShift":"none|settle|lift|deepen|change","feedback":"none|like_direction|not_the_vibe|too_familiar|more_novel|next","shouldChangeTrack":false,"moodText":"用于下一轮推荐的简短心情文本","confidence":0.0,"reason":"简短中文原因"}'
    ].join('\n'),
    user: [
      `Latest user message: ${input.message}`,
      `Message mode: ${messageMode}`,
      `Current profile mood: ${input.profile.moodText}`,
      `Current profile context: ${input.profile.contextText}`,
      `Current track: ${input.currentTrack.title} - ${input.currentTrack.artist}`,
      `Current track styles: ${input.currentTrack.styles.join(', ')}`,
      `Current track moods: ${input.currentTrack.moods.join(', ')}`,
      `Current track energy: ${input.currentTrack.energy}`,
      `Current track familiarity: ${input.currentTrack.familiarity}`,
      input.nextTrack
        ? [
            `Likely next track: ${input.nextTrack.title} - ${input.nextTrack.artist}`,
            `Likely next track styles: ${input.nextTrack.styles.join(', ')}`,
            `Likely next track moods: ${input.nextTrack.moods.join(', ')}`,
            `Likely next track energy: ${input.nextTrack.energy}`,
            'If you change tracks, briefly allude to this next track through title, artist, vocal texture, production detail, or a story-like listening image.'
          ].join('\n')
        : 'Likely next track: unknown; if changing tracks, describe the sound direction instead of inventing facts.',
      'Recent conversation:',
      formatConversation(input.conversation),
      'Decision rules:',
      '- If the user clearly wants to keep the current lane, feedback=like_direction and shouldChangeTrack=false.',
      '- If the user says this song/atmosphere is wrong, too heavy, annoying, mismatched, or wants a different feeling, feedback=not_the_vibe and shouldChangeTrack=true.',
      '- If the user says it is boring, stale, familiar, or heard too often, feedback=too_familiar and shouldChangeTrack=true.',
      '- If the user asks for stranger, fresher, brighter, more surprising, or more new, feedback=more_novel and shouldChangeTrack=true.',
      '- If the user shares a clear emotional state like tired, anxious, lonely, sad, overwhelmed, unable to focus, or needing comfort, reply with care and set feedback=not_the_vibe and shouldChangeTrack=true so the next song can settle around them.',
      '- If the user asks what you like, what the listener likes, or asks a question without requesting a lane change, answer the question directly and keep feedback=none and shouldChangeTrack=false.',
      '- If the user simply asks to change song without mood detail, feedback=next and shouldChangeTrack=true.',
      '- For vague sharing with no emotional direction, feedback=none and shouldChangeTrack=false.',
      '- For question-like messages, do not reuse the same opening line as your statement-style replies.',
      'The reply must not contain question marks or question-like phrasing.'
    ].join('\n')
  };
}

export function parseLyraChatJson(text: string): LyraChatResult {
  const parsed = JSON.parse(extractJsonObjectText(text)) as Partial<LyraChatResult>;
  return normalizeLyraChatResult(parsed);
}

export function normalizeLyraChatResult(input: Partial<LyraChatResult>): LyraChatResult {
  const feedback = normalizeFeedback(input.feedback);
  const moodShift = normalizeMoodShift(input.moodShift);
  const shouldChangeTrack =
    Boolean(input.shouldChangeTrack) && feedback !== 'none' && feedback !== 'like_direction';

  return {
    reply: sanitizeLyraReply(normalizeText(input.reply, DEFAULT_REPLY)),
    moodShift,
    feedback,
    shouldChangeTrack,
    moodText: normalizeText(input.moodText, ''),
    confidence: clampNumber(input.confidence, 0, 1, 0.5),
    reason: normalizeText(input.reason, '')
  };
}

export function createFallbackLyraChatResult(message: string): LyraChatResult {
  const normalized = message.trim().toLowerCase();
  const isQuestion = /[?？]/.test(message) || includesAny(normalized, [
    '喜欢什么歌',
    '我喜欢什么歌',
    '什么歌',
    '换一首',
    '切歌',
    '下一首',
    '听什么',
    '推荐什么',
    '怎么听',
    '想听',
    '适合听什么'
  ]);
  const wantsChange = includesAny(normalized, [
    '换',
    '切',
    '下一首',
    'next',
    '不想听',
    '不对',
    '不太对',
    '烦',
    '吵',
    '重',
    '压抑'
  ]);
  const wantsNovel = includesAny(normalized, ['新鲜', '陌生', '特别', '惊喜', '亮一点', '轻快', '微亮']);
  const tooFamiliar = includesAny(normalized, ['太熟', '听腻', '无聊', '老套', '没意思']);
  const likesLane = includesAny(normalized, ['喜欢', '刚好', '继续', '别换', '可以', '舒服']);
  const needsComfort = includesAny(normalized, [
    '累',
    '疲惫',
    '困',
    '焦虑',
    '压力',
    '难受',
    '失落',
    '委屈',
    '孤独',
    '不开心',
    '崩溃',
    '心烦'
  ]);

  const asksForNextTrack = includesAny(normalized, ['下一首', '切歌', '换一首', '听什么', '推荐什么']);

  if (isQuestion && asksForNextTrack) {
    return {
      reply: '我把这首先放过去，下一首会更贴近你现在的手感。',
      moodShift: 'change',
      feedback: 'next',
      shouldChangeTrack: true,
      moodText: message.trim(),
      confidence: 0.72,
      reason: '用户以问句方式请求切歌或询问下一首'
    };
  }

  if (isQuestion) {
    const questionReply = includesAny(normalized, ['喜欢什么歌', '我喜欢什么歌'])
      ? '如果是我，我会偏爱那种不急着说满、但能慢慢把人接住的歌。'
      : '我听见了，你这句更像是在确认方向。我先把声音留在这里，慢慢贴近你现在的状态。';

    return {
      reply: questionReply,
      moodShift: 'none',
      feedback: 'none',
      shouldChangeTrack: false,
      moodText: message.trim(),
      confidence: 0.56,
      reason: '用户用问句表达状态或确认感受'
    };
  }

  if (tooFamiliar) {
    return {
      reply: '听起来这条路有点走熟了。我给你换一首没那么顺手、但还留着一点陪伴感的。',
      moodShift: 'change',
      feedback: 'too_familiar',
      shouldChangeTrack: true,
      moodText: message.trim(),
      confidence: 0.68,
      reason: '用户表达了听腻或无聊'
    };
  }

  if (wantsNovel) {
    return {
      reply: '好，我把窗开大一点。下一首会更亮，像把空气里那层闷热轻轻掀开。',
      moodShift: 'lift',
      feedback: 'more_novel',
      shouldChangeTrack: true,
      moodText: message.trim(),
      confidence: 0.66,
      reason: '用户想要更新鲜或更明亮的方向'
    };
  }

  if (wantsChange) {
    return {
      reply: '我听见了，这首先放过去。我把声音往更贴身的一侧挪，让下一首轻一点接住你。',
      moodShift: 'change',
      feedback: 'not_the_vibe',
      shouldChangeTrack: true,
      moodText: message.trim(),
      confidence: 0.7,
      reason: '用户表达了当前氛围不匹配'
    };
  }

  if (likesLane) {
    return {
      reply: '那我先不打断它。这个方向可以再走一会儿，我会把这份舒服记住。',
      moodShift: 'none',
      feedback: 'like_direction',
      shouldChangeTrack: false,
      moodText: message.trim(),
      confidence: 0.58,
      reason: '用户表达了认可当前方向'
    };
  }

  if (needsComfort) {
    return {
      reply: '辛苦了。雨天和运动后的疲惫适合慢一点落地，我把下一首放软，像温水慢慢漫过脚踝。',
      moodShift: 'settle',
      feedback: 'not_the_vibe',
      shouldChangeTrack: true,
      moodText: message.trim() || '疲惫，需要被安抚',
      confidence: 0.64,
      reason: '用户表达了疲惫或需要安抚的情绪'
    };
  }

  return {
    reply: '我听见了。先把这句话放在音乐旁边，让声音慢一点贴近你现在的质地。',
    moodShift: 'none',
    feedback: 'none',
    shouldChangeTrack: false,
    moodText: message.trim(),
    confidence: 0.45,
    reason: '用户在分享状态，但没有明确要求换方向'
  };
}

function formatConversation(conversation: LyraChatTurn[]): string {
  if (conversation.length === 0) {
    return '(none)';
  }

  return conversation
    .slice(-8)
    .map((turn) => `${turn.role === 'host' ? 'Lyra' : 'User'}: ${turn.text}`)
    .join('\n');
}

function normalizeFeedback(value: unknown): FeedbackType | 'none' {
  if (
    value === 'like_direction' ||
    value === 'not_the_vibe' ||
    value === 'too_familiar' ||
    value === 'more_novel' ||
    value === 'next' ||
    value === 'none'
  ) {
    return value;
  }

  return 'none';
}

function normalizeMoodShift(value: unknown): LyraChatMoodShift {
  if (
    value === 'none' ||
    value === 'settle' ||
    value === 'lift' ||
    value === 'deepen' ||
    value === 'change'
  ) {
    return value;
  }

  return 'none';
}

function normalizeText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function sanitizeLyraReply(value: string): string {
  const firstParagraph = value
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)[0] ?? DEFAULT_REPLY;

  return firstParagraph
    .replace(/[?？]/g, '。')
    .replace(/要不要/g, '')
    .replace(/换什么/g, '')
    .replace(/你想/g, '')
    .replace(/吗/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function includesAny(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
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

function classifyMessageMode(message: string): 'question-direct' | 'question-change' | 'statement' {
  const normalized = message.trim().toLowerCase();
  const isQuestion = /[?？]/.test(message) || includesAny(normalized, ['什么歌', '喜欢什么', '你喜欢', '我喜欢', '怎么', '为何', '为什么']);
  if (!isQuestion) {
    return 'statement';
  }

  if (includesAny(normalized, ['下一首', '切歌', '换一首', '听什么', '推荐什么', '换歌'])) {
    return 'question-change';
  }

  return 'question-direct';
}
