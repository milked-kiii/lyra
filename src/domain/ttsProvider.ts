export interface HostVoiceRequest {
  provider: 'gemini-tts';
  model: string;
  body: {
    contents: Array<{
      parts: Array<{
        text: string;
      }>;
    }>;
    generationConfig: {
      responseModalities: ['AUDIO'];
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: string;
          };
        };
      };
    };
  };
}

export interface XiaomiSpeechRequest {
  provider: 'mimo-tts';
  model: string;
  input: {
    text: string;
    voice: string;
    language_type: string;
  };
}

export interface InlineAudioPayload {
  mimeType: string;
  data: string;
}

export function textToGeminiSpeechRequest(text: string): HostVoiceRequest {
  return {
    provider: 'gemini-tts',
    model: 'gemini-2.5-flash-preview-tts',
    body: {
      contents: [
        {
          parts: [
            {
              text
            }
          ]
        }
      ],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: 'Kore'
            }
          }
        }
      }
    }
  };
}

export function textToXiaomiSpeechRequest(
  text: string,
  options?: {
    model?: string;
    voice?: string;
    languageType?: string;
  }
): XiaomiSpeechRequest {
  return {
    provider: 'mimo-tts',
    model: options?.model ?? 'mimo-v2.5-tts',
    input: {
      text,
      voice: options?.voice ?? 'Cherry',
      language_type: options?.languageType ?? 'English'
    }
  };
}

export function extractInlineAudioData(response: unknown): InlineAudioPayload | null {
  const payload = response as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: InlineAudioPayload;
        }>;
      };
    }>;
  };

  return (
    payload.candidates?.flatMap((candidate) => candidate.content?.parts ?? []).find((part) => part.inlineData)
      ?.inlineData ?? null
  );
}

export function extractXiaomiAudioUrl(response: unknown): string | null {
  const payload = response as {
    output?: {
      audio?: {
        url?: string;
      };
    };
  };

  return payload.output?.audio?.url ?? null;
}

export function decodeInlineWave(base64Audio: string): ArrayBuffer {
  const binary = atob(base64Audio);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes.buffer;
}
