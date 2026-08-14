import { describe, expect, it } from 'vitest';
import {
  decodeInlineWave,
  extractInlineAudioData,
  extractXiaomiAudioUrl,
  textToGeminiSpeechRequest,
  textToXiaomiSpeechRequest
} from './ttsProvider';

describe('tts provider', () => {
  it('builds a Gemini TTS request with voice and text', () => {
    const request = textToGeminiSpeechRequest('Keep it close tonight.');

    expect(request.model).toBe('gemini-2.5-flash-preview-tts');
    expect(request.body.contents[0].parts[0].text).toContain('Keep it close tonight.');
    expect(request.body.generationConfig.responseModalities).toEqual(['AUDIO']);
  });

  it('extracts inline audio payload from Gemini response', () => {
    const inlineData = extractInlineAudioData({
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  mimeType: 'audio/wav',
                  data: 'UklGRg=='
                }
              }
            ]
          }
        }
      ]
    });

    expect(inlineData).toEqual({
      mimeType: 'audio/wav',
      data: 'UklGRg=='
    });
  });

  it('decodes inline wave data into a buffer', () => {
    const buffer = decodeInlineWave('UklGRg==');
    expect(buffer.byteLength).toBeGreaterThan(0);
  });

  it('builds a Xiaomi TTS request with text and voice', () => {
    const request = textToXiaomiSpeechRequest('Keep it close tonight.');

    expect(request.model).toBe('mimo-v2.5-tts');
    expect(request.input.text).toBe('Keep it close tonight.');
    expect(request.input.voice).toBe('Cherry');
    expect(request.input.language_type).toBe('English');
  });

  it('extracts a synthesized audio url from Xiaomi TTS response', () => {
    const url = extractXiaomiAudioUrl({
      output: {
        audio: {
          url: 'https://example.com/audio.wav'
        }
      }
    });

    expect(url).toBe('https://example.com/audio.wav');
  });
});
