import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { execFile } from 'node:child_process';
import { createHostScript } from './src/domain/scripts';
import {
  extractNeteaseSongId,
  resolveNeteaseTrackById,
  searchNeteaseSong
} from './src/domain/neteaseDirectApi';
import { createNeteaseCliClient } from './src/domain/neteaseCli';
import {
  buildHostTextMessages,
  extractTextCompletion,
  loadLyraRadioHostSkill,
  normalizeHostTextResult,
  parseHostTextJson
} from './src/domain/hostTextProvider';
import {
  buildLyraChatMessages,
  createFallbackLyraChatResult,
  normalizeLyraChatResult,
  parseLyraChatJson
} from './src/domain/chatProvider';
import {
  extractInlineAudioData,
  extractXiaomiAudioUrl,
  textToGeminiSpeechRequest,
  textToXiaomiSpeechRequest
} from './src/domain/ttsProvider';
import type { Track, UserProfile } from './src/domain/types';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const hostVoiceProvider = env.HOST_VOICE_PROVIDER ?? 'mimo';
  const hostTextProvider = env.HOST_TEXT_PROVIDER ?? 'mimo';
  const neteaseCli = createNeteaseCliClient(promisify(execFile));

  return {
  plugins: [
    react(),
    {
      name: 'lyra-host-voice',
      configureServer(server) {
        server.middlewares.use('/api/netease/status', async (req, res) => {
          if (req.method !== 'GET') {
            res.statusCode = 405;
            res.end('Method Not Allowed');
            return;
          }

          try {
            const result = await neteaseCli.checkLogin({
              cwd: process.cwd(),
              appId: env.NETEASE_APP_ID,
              privateKey: env.NETEASE_PRIVATE_KEY,
              homeDir: env.NETEASE_CLI_HOME
            });

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(result));
          } catch (error) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: error instanceof Error ? error.message : 'Unknown Netease status error'
              })
            );
          }
        });

        server.middlewares.use('/api/netease/search', async (req, res) => {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.end('Method Not Allowed');
            return;
          }

          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });

          req.on('end', async () => {
            try {
              const payload = JSON.parse(body) as {
                keyword?: string;
              };

              const keyword = payload.keyword?.trim();
              if (!keyword) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'Missing keyword' }));
                return;
              }

              const result = await neteaseCli.searchSongs(keyword, {
                cwd: process.cwd(),
                appId: env.NETEASE_APP_ID,
                privateKey: env.NETEASE_PRIVATE_KEY,
                homeDir: env.NETEASE_CLI_HOME
              });

              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result));
            } catch (error) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  error: error instanceof Error ? error.message : 'Unknown Netease search error'
                })
              );
            }
          });
        });

        server.middlewares.use('/api/netease/recommend/daily', async (req, res) => {
          if (req.method !== 'GET') {
            res.statusCode = 405;
            res.end('Method Not Allowed');
            return;
          }

          try {
            const result = await neteaseCli.getDailyRecommendations({
              cwd: process.cwd(),
              appId: env.NETEASE_APP_ID,
              privateKey: env.NETEASE_PRIVATE_KEY,
              homeDir: env.NETEASE_CLI_HOME
            });

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(result));
          } catch (error) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error:
                  error instanceof Error
                    ? error.message
                    : 'Unknown Netease recommendations error'
              })
            );
          }
        });

        server.middlewares.use('/api/netease/resolve', async (req, res) => {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.end('Method Not Allowed');
            return;
          }

          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });

          req.on('end', async () => {
            try {
              const payload = JSON.parse(body) as {
                songId?: string;
                url?: string;
                keyword?: string;
                level?: string;
              };

              let songId = payload.songId?.trim() ?? '';

              if (!songId && payload.url?.trim()) {
                songId = extractNeteaseSongId(payload.url.trim()) ?? '';
              }

              if (!songId && payload.keyword?.trim()) {
                // Try CLI search first
                try {
                  const searchResult = await neteaseCli.searchSongs(payload.keyword.trim(), {
                    cwd: process.cwd(),
                    appId: env.NETEASE_APP_ID,
                    privateKey: env.NETEASE_PRIVATE_KEY,
                    homeDir: env.NETEASE_CLI_HOME
                  });

                  if (searchResult.configured) {
                    songId = pickSearchSongId(searchResult.payload) ?? '';
                  }
                } catch {
                  // CLI not available, fall through to direct search
                }

                // Fallback: direct EAPI search (no CLI needed)
                if (!songId) {
                  const directResult = await searchNeteaseSong(payload.keyword.trim());
                  if (directResult) {
                    songId = directResult.songId;
                  }
                }
              }

              if (!songId) {
                res.statusCode = 404;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ code: 404, msg: '未找到可解析的网易云歌曲ID', data: null }));
                return;
              }

              const result = await resolveNeteaseTrackById(songId, payload.level ?? 'standard');
              if (!result?.url) {
                res.statusCode = 404;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ code: 404, msg: '未获取到可播放音源', data: null }));
                return;
              }

              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result));
            } catch (error) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  code: 500,
                  msg: error instanceof Error ? error.message : 'Unknown Netease resolve error',
                  data: null
                })
              );
            }
          });
        });

        server.middlewares.use('/api/host-text', async (req, res) => {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.end('Method Not Allowed');
            return;
          }

          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });

          req.on('end', async () => {
            try {
              const payload = JSON.parse(body) as {
                message?: string;
                currentTrack?: { title?: string; artist?: string };
                nextTrack?: { title?: string; artist?: string };
                intent?: string;
                feedback?: string;
                moodText?: string;
                contextText?: string;
                fallbackScript?: { en?: string; zh?: string };
              };

              const fallback = normalizeHostTextResult({
                en: payload.fallbackScript?.en ?? createHostScript({
                  id: 'fallback',
                  title: payload.nextTrack?.title ?? 'Next track',
                  artist: payload.nextTrack?.artist ?? 'Unknown artist',
                  language: 'en',
                  styles: ['pop'],
                  moods: ['night'],
                  energy: 50,
                  familiarity: 50,
                  source: 'fallback',
                  streamUrl: '',
                  externalUrl: '',
                  playable: true
                }).en,
                zh: payload.fallbackScript?.zh ?? createHostScript({
                  id: 'fallback',
                  title: payload.nextTrack?.title ?? 'Next track',
                  artist: payload.nextTrack?.artist ?? 'Unknown artist',
                  language: 'en',
                  styles: ['pop'],
                  moods: ['night'],
                  energy: 50,
                  familiarity: 50,
                  source: 'fallback',
                  streamUrl: '',
                  externalUrl: '',
                  playable: true
                }).zh
              });

              if (
                hostTextProvider !== 'tokenhub' ||
                !env.TOKENHUB_API_KEY ||
                !payload.currentTrack?.title ||
                !payload.nextTrack?.title
              ) {
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(fallback));
                return;
              }

              const messages = buildHostTextMessages({
                intent:
                  payload.intent === 'opening' || payload.intent === 'interlude'
                    ? payload.intent
                    : 'transition',
                message: payload.message ?? '',
                currentTrack: {
                  id: 'current',
                  title: payload.currentTrack.title,
                  artist: payload.currentTrack.artist ?? 'Unknown artist',
                  language: 'en',
                  styles: ['pop'],
                  moods: ['night'],
                  energy: 50,
                  familiarity: 50,
                  source: 'host-text',
                  streamUrl: '',
                  externalUrl: '',
                  playable: true
                },
                nextTrack: {
                  id: 'next',
                  title: payload.nextTrack.title,
                  artist: payload.nextTrack.artist ?? 'Unknown artist',
                  language: 'en',
                  styles: ['pop'],
                  moods: ['night'],
                  energy: 50,
                  familiarity: 50,
                  source: 'host-text',
                  streamUrl: '',
                  externalUrl: '',
                  playable: true
                },
                feedback: (payload.feedback as
                  | 'like_direction'
                  | 'not_the_vibe'
                  | 'too_familiar'
                  | 'more_novel'
                  | 'next') ?? 'next',
                moodText: payload.moodText ?? '',
                contextText: payload.contextText ?? '',
                hostSkillText: loadLyraRadioHostSkill(process.cwd(), (filePath) =>
                  readFileSync(filePath, 'utf8')
                )
              });

              const tokenhubJson = await callTokenhubChat(env, messages.system, messages.user);
              if (!tokenhubJson) {
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(fallback));
                return;
              }

              const completion = extractTextCompletion(tokenhubJson);
              if (!completion) {
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(fallback));
                return;
              }

              const result = normalizeHostTextResult(parseHostTextJson(completion));
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result));
            } catch {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  en: '这首先慢慢打开，别急着找它的重点。让声音在旁边多待一会儿，它会把空间一点点铺出来，然后很安静地把你留住。',
                  zh: '这首先慢慢打开，别急着找它的重点。让声音在旁边多待一会儿，它会把空间一点点铺出来，然后很安静地把你留住。'
                })
              );
            }
          });
        });

        server.middlewares.use('/api/chat', async (req, res) => {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.end('Method Not Allowed');
            return;
          }

          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });

          req.on('end', async () => {
            try {
              const payload = JSON.parse(body) as {
                message?: string;
                conversation?: Array<{ role?: string; text?: string }>;
                profile?: Partial<Pick<UserProfile, 'moodText' | 'contextText'>>;
                currentTrack?: Partial<Track>;
                nextTrack?: Partial<Track>;
              };

              const message = payload.message?.trim();
              if (!message) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'Missing message' }));
                return;
              }

              const fallback = createFallbackLyraChatResult(message);
              const currentTrack = {
                title: payload.currentTrack?.title ?? 'current track',
                artist: payload.currentTrack?.artist ?? 'Unknown artist',
                styles: payload.currentTrack?.styles ?? [],
                moods: payload.currentTrack?.moods ?? [],
                energy: payload.currentTrack?.energy ?? 50,
                familiarity: payload.currentTrack?.familiarity ?? 50
              };
              const nextTrack = payload.nextTrack
                ? {
                    title: payload.nextTrack.title ?? 'next track',
                    artist: payload.nextTrack.artist ?? 'Unknown artist',
                    styles: payload.nextTrack.styles ?? [],
                    moods: payload.nextTrack.moods ?? [],
                    energy: payload.nextTrack.energy ?? 50,
                    familiarity: payload.nextTrack.familiarity ?? 50
                  }
                : undefined;
              const profile = {
                moodText: payload.profile?.moodText ?? '',
                contextText: payload.profile?.contextText ?? ''
              };
              const conversation = (payload.conversation ?? [])
                .filter(
                  (turn) =>
                    (turn.role === 'host' || turn.role === 'user') &&
                    typeof turn.text === 'string' &&
                    turn.text.trim()
                )
                .map((turn) => ({
                  role: turn.role as 'host' | 'user',
                  text: turn.text!.trim()
                }));

              if (hostTextProvider !== 'tokenhub' || !env.TOKENHUB_API_KEY) {
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(fallback));
                return;
              }

              const messages = buildLyraChatMessages({
                message,
                conversation,
                profile,
                currentTrack,
                nextTrack
              });
              const tokenhubJson = await callTokenhubChat(env, messages.system, messages.user);
              if (!tokenhubJson) {
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(fallback));
                return;
              }

              const completion = extractTextCompletion(tokenhubJson);
              const result = completion
                ? normalizeLyraChatResult(parseLyraChatJson(completion))
                : fallback;

              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result));
            } catch {
              const message = (() => {
                try {
                  return (JSON.parse(body) as { message?: string }).message ?? '';
                } catch {
                  return '';
                }
              })();
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(createFallbackLyraChatResult(message)));
            }
          });
        });

        server.middlewares.use('/api/tts', async (req, res) => {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.end('Method Not Allowed');
            return;
          }

          const apiKey =
            hostVoiceProvider === 'mimo' ? env.XIAOMI_API_KEY : env.GEMINI_API_KEY;
          if (hostVoiceProvider !== 'edge' && !apiKey) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error:
                  hostVoiceProvider === 'mimo'
                    ? 'Missing XIAOMI_API_KEY'
                    : 'Missing GEMINI_API_KEY'
              })
            );
            return;
          }

          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });

          req.on('end', async () => {
            try {
              const payload = JSON.parse(body) as { text?: string; subtitle?: string };
              if (!payload.text) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'Missing text' }));
                return;
              }

              if (hostVoiceProvider === 'edge') {
                const pythonBin =
                  env.EDGE_TTS_PYTHON ??
                  `${process.env.HOME}/.venvs/lyra-tts/bin/python3`;
                const execFileAsync = promisify(execFile) as (
                  file: string,
                  args: string[],
                  options: { encoding: 'buffer'; maxBuffer: number }
                ) => Promise<{ stdout: Buffer; stderr: Buffer }>;
                const { stdout } = await execFileAsync(
                  pythonBin,
                  ['-m', 'edge_tts', '--voice', env.EDGE_TTS_VOICE ?? 'zh-CN-XiaoxiaoNeural', '--rate', env.EDGE_TTS_RATE ?? '+0%', '--text', payload.text, '--write-media', '-'],
                  { encoding: 'buffer', maxBuffer: 10 * 1024 * 1024 }
                );
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(
                  JSON.stringify({
                    audioBase64: stdout.toString('base64'),
                    mimeType: 'audio/mpeg',
                    subtitle: payload.subtitle ?? ''
                  })
                );
                return;
              }

              if (hostVoiceProvider === 'mimo') {
                const ttsBaseUrl = env.XIAOMI_TEXT_BASE_URL ?? 'https://token-plan-cn.xiaomimimo.com/v1';
                const ttsResponse = await fetch(
                  `${ttsBaseUrl}/chat/completions`,
                  {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'api-key': env.XIAOMI_API_KEY,
                    },
                    body: JSON.stringify({
                      model: env.XIAOMI_TTS_MODEL ?? 'mimo-v2.5-tts',
                      messages: [
                        { role: 'assistant', content: payload.text }
                      ],
                      stream: false,
                      max_tokens: 1024
                    })
                  }
                );

                if (!ttsResponse.ok) {
                  const errorText = await ttsResponse.text();
                  res.statusCode = ttsResponse.status;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: errorText }));
                  return;
                }

                const ttsJson = await ttsResponse.json();
                const audioData = ttsJson?.choices?.[0]?.message?.audio?.data;
                if (!audioData) {
                  res.statusCode = 502;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: 'No audio data returned from Xiaomi TTS' }));
                  return;
                }

                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(
                  JSON.stringify({
                    audioBase64: audioData,
                    mimeType: 'audio/wav',
                    subtitle: payload.subtitle ?? ''
                  })
                );
                return;
              }

              const request = textToGeminiSpeechRequest(payload.text);
              const response = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${request.model}:generateContent?key=${apiKey}`,
                {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json'
                  },
                  body: JSON.stringify(request.body)
                }
              );

              if (!response.ok) {
                const errorText = await response.text();
                res.statusCode = response.status;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: errorText }));
                return;
              }

              const json = await response.json();
              const inlineAudio = extractInlineAudioData(json);
              if (!inlineAudio) {
                res.statusCode = 502;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'No audio returned from Gemini' }));
                return;
              }

              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  audioBase64: inlineAudio.data,
                  mimeType: inlineAudio.mimeType,
                  subtitle: payload.subtitle ?? ''
                })
              );
            } catch (error) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  error: error instanceof Error ? error.message : 'Unknown TTS error'
                })
              );
            }
          });
        });
      }
    }
  ]
  };
});

function pickSearchSongId(payload: unknown): string | null {
  const songs = extractSearchSongs(payload);
  const sorted = [...songs].sort((left, right) => scoreSongCandidate(right) - scoreSongCandidate(left));
  const bestCandidate = sorted.find((candidate) => toNonEmptyString(candidate.originalId) || toNonEmptyString(candidate.id));

  return toNonEmptyString(bestCandidate?.originalId) ?? toNonEmptyString(bestCandidate?.id);
}

function extractSearchSongs(payload: unknown): Array<Record<string, unknown>> {
  if (!payload || typeof payload !== 'object') {
    return [];
  }

  const candidate = payload as {
    songs?: unknown;
    data?: {
      records?: unknown;
      songs?: unknown;
      list?: unknown;
    };
    result?: {
      songs?: unknown;
    };
  };

  const songs =
    candidate.songs ?? candidate.data?.records ?? candidate.data?.songs ?? candidate.data?.list ?? candidate.result?.songs;

  return Array.isArray(songs) ? (songs as Array<Record<string, unknown>>) : [];
}

function scoreSongCandidate(candidate: Record<string, unknown>): number {
  let score = 0;

  if (candidate.playFlag === true) {
    score += 3;
  }

  if (candidate.visible === true) {
    score += 2;
  }

  if (typeof candidate.originalId === 'number' || typeof candidate.originalId === 'string') {
    score += 5;
  }

  return score;
}

function toNonEmptyString(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }

  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

async function callTokenhubChat(
  env: Record<string, string | undefined>,
  system: string,
  user: string
): Promise<unknown | null> {
  const baseUrl = env.TOKENHUB_BASE_URL ?? 'https://tokenhub.infplacex.com/v1';
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.TOKENHUB_API_KEY}`,
    },
    body: JSON.stringify({
      model: env.TOKENHUB_TEXT_MODEL ?? 'deepseek-v4-flash',
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ],
      temperature: 0.9
    })
  });

  if (!response.ok) {
    return null;
  }

  return response.json();
}

