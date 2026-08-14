import type { FeedbackType, HostScript, Track } from './types';
import { intentForFeedback, LYRA_SOUL } from './soul';

export function createHostScript(track: Track, feedback?: FeedbackType): HostScript {
  const intent = intentForFeedback(feedback);

  if (feedback === 'like_direction') {
    return withSoul({
      en: `《${track.title}》可以再多留一会儿。它打动人的地方不在第一秒的抓耳，而在旋律和呼吸之间那点克制；人声没有把情绪说满，反而留出一点空白，让你自己把心事放进去。`,
      zh: `《${track.title}》可以再多留一会儿。它打动人的地方不在第一秒的抓耳，而在旋律和呼吸之间那点克制；人声没有把情绪说满，反而留出一点空白，让你自己把心事放进去。`,
      intent
    });
  }

  if (feedback === 'more_novel' || feedback === 'too_familiar') {
    return withSoul({
      en: `换到《${track.title}》这一首，先听它的节奏怎么把熟悉感拆开。真正有意思的是那些不急着落地的停顿，像有人把一句话说到一半忽然收住，让后面的声音自己接上。`,
      zh: `换到《${track.title}》这一首，先听它的节奏怎么把熟悉感拆开。真正有意思的是那些不急着落地的停顿，像有人把一句话说到一半忽然收住，让后面的声音自己接上。`,
      intent
    });
  }

  if (feedback === 'not_the_vibe') {
    return withSoul({
      en: `好，把刚才那点不对味先放下。《${track.title}》可以从声音的留白听起，别急着等副歌；有些歌最诚实的部分，反而藏在一句人声退开之后。`,
      zh: `好，把刚才那点不对味先放下。《${track.title}》可以从声音的留白听起，别急着等副歌；有些歌最诚实的部分，反而藏在一句人声退开之后。`,
      intent
    });
  }

  if (feedback === 'next') {
    return withSoul({
      en: `换到《${track.title}》。先别急着判断它是不是对味，听第一段里声音怎么靠近你；如果有一个细节值得留下，通常会是某个尾音、某次停顿，或者节奏忽然松开的那一下。`,
      zh: `换到《${track.title}》。先别急着判断它是不是对味，听第一段里声音怎么靠近你；如果有一个细节值得留下，通常会是某个尾音、某次停顿，或者节奏忽然松开的那一下。`,
      intent
    });
  }

  return withSoul({
    en: `先从《${track.title}》开始。别急着把它归进某个风格，先听声音最开始怎么出现；如果它打动你，可能不是靠一句很大的副歌，而是靠旋律里那点没有说透的停顿。`,
    zh: `先从《${track.title}》开始。别急着把它归进某个风格，先听声音最开始怎么出现；如果它打动你，可能不是靠一句很大的副歌，而是靠旋律里那点没有说透的停顿。`,
    intent
  });
}

function withSoul(script: Pick<HostScript, 'en' | 'zh' | 'intent'>): HostScript {
  return {
    ...script,
    persona: LYRA_SOUL.persona,
    voice: LYRA_SOUL.voice
  };
}
