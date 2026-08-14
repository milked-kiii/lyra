import { describe, expect, it } from 'vitest';
import { resolveOnlinePlayback, resolvePlayback } from './audioProvider';
import { TRACKS } from './tracks';
import type { Track } from './types';

describe('audio provider', () => {
  it('returns a playable stream for a playable track', () => {
    const playback = resolvePlayback({
      ...TRACKS[0],
      source: 'direct-demo',
      streamUrl: 'https://audio.example/direct.mp3'
    });

    expect(playback).toEqual({
      source: 'direct-demo',
      streamUrl: 'https://audio.example/direct.mp3',
      externalUrl: TRACKS[0].externalUrl
    });
  });

  it('returns null when the track cannot be played', () => {
    const blockedTrack: Track = {
      ...TRACKS[0],
      playable: false
    };

    expect(resolvePlayback(blockedTrack)).toBeNull();
  });

  it('returns null when a playable track has no stream url', () => {
    const brokenTrack: Track = {
      ...TRACKS[0],
      streamUrl: ''
    };

    expect(resolvePlayback(brokenTrack)).toBeNull();
  });

  it('preserves the external url when resolving a direct playback stream', () => {
    const playback = resolvePlayback({
      ...TRACKS[0],
      source: 'direct-demo',
      streamUrl: 'https://audio.example/direct.mp3'
    });

    expect(playback).toEqual({
      source: 'direct-demo',
      streamUrl: 'https://audio.example/direct.mp3',
      externalUrl: TRACKS[0].externalUrl
    });
  });

  it('resolves an iTunes preview for metadata-only tracks', async () => {
    const fetcher = async () =>
      ({
        ok: true,
        json: async () => ({
          results: [
            {
              previewUrl: 'https://audio.example/preview.m4a',
              trackViewUrl: 'https://music.example/track'
            }
          ]
        })
      }) as Response;

    const playback = await resolveOnlinePlayback(
      {
        ...TRACKS[0],
        source: 'itunes-preview-search',
        streamUrl: ''
      },
      fetcher
    );

    expect(playback).toEqual({
      source: 'itunes-preview-search',
      streamUrl: 'https://audio.example/preview.m4a',
      externalUrl: 'https://music.example/track'
    });
  });

  it('prefers an Audius full stream when available', async () => {
    const fetcher = async (input: string | URL | Request) => {
      const url = String(input);

      if (url === '/api/netease/resolve') {
        return {
          ok: true,
          json: async () => ({
            code: 404
          })
        } as Response;
      }

      if (url === 'https://api.audius.co') {
        return {
          ok: true,
          json: async () => ({
            data: ['https://discoveryprovider.audius.test']
          })
        } as Response;
      }

      if (url.includes('/v1/tracks/search')) {
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                id: 'audius-track-1',
                title: 'Good Days Flip',
                user: {
                  name: 'Example Artist'
                }
              }
            ]
          })
        } as Response;
      }

      throw new Error(`Unexpected URL: ${url}`);
    };

    const playback = await resolveOnlinePlayback(
      {
        ...TRACKS[0],
        streamUrl: '',
        source: 'online-search'
      },
      {
        fetcher
      }
    );

    expect(playback).toEqual({
      source: 'audius-search',
      streamUrl:
        'https://discoveryprovider.audius.test/v1/tracks/audius-track-1/stream?app_name=lyra_personal_radio',
      externalUrl: 'https://audius.co/Example-Artist/Good-Days-Flip'
    });
  });

  it('prefers a Netease stream when the local official bridge returns one', async () => {
    const fetcher = async (input: string | URL | Request) => {
      const url = String(input);

      if (url === '/api/netease/resolve') {
        return {
          ok: true,
          json: async () => ({
            songId: '123456',
            url: 'https://music.163.com/song/media/outer/url?id=123456.mp3'
          })
        } as Response;
      }

      throw new Error(`Unexpected URL: ${url}`);
    };

    const playback = await resolveOnlinePlayback(
      {
        ...TRACKS[0],
        streamUrl: '',
        source: 'online-search'
      },
      {
        fetcher
      }
    );

    expect(playback).toEqual({
      source: 'netease-direct',
      streamUrl: 'https://music.163.com/song/media/outer/url?id=123456.mp3',
      externalUrl: 'https://music.163.com/#/song?id=123456'
    });
  });

  it('falls back to Jamendo when Audius has no match and Jamendo is configured', async () => {
    const fetcher = async (input: string | URL | Request) => {
      const url = String(input);

      if (url === '/api/netease/resolve') {
        return {
          ok: true,
          json: async () => ({
            code: 404
          })
        } as Response;
      }

      if (url === 'https://api.audius.co') {
        return {
          ok: true,
          json: async () => ({
            data: ['https://discoveryprovider.audius.test']
          })
        } as Response;
      }

      if (url.includes('/v1/tracks/search')) {
        return {
          ok: true,
          json: async () => ({
            data: []
          })
        } as Response;
      }

      if (url.includes('api.jamendo.com/v3.0/tracks/')) {
        return {
          ok: true,
          json: async () => ({
            headers: {
              status: 'success'
            },
            results: [
              {
                audio: 'https://jamendo.example/full.mp3',
                shareurl: 'https://jamendo.example/track'
              }
            ]
          })
        } as Response;
      }

      throw new Error(`Unexpected URL: ${url}`);
    };

    const playback = await resolveOnlinePlayback(
      {
        ...TRACKS[0],
        streamUrl: '',
        source: 'online-search'
      },
      {
        fetcher,
        jamendoClientId: 'jamendo-demo-key'
      }
    );

    expect(playback).toEqual({
      source: 'jamendo-search',
      streamUrl: 'https://jamendo.example/full.mp3',
      externalUrl: 'https://jamendo.example/track'
    });
  });

  it('ignores Netease results that have metadata but no browser-playable url', async () => {
    const fetcher = async (input: string | URL | Request) => {
      const url = String(input);

      if (url === '/api/netease/resolve') {
        return {
          ok: true,
          json: async () => ({
            code: 404
          })
        } as Response;
      }

      if (url === 'https://api.audius.co') {
        return {
          ok: true,
          json: async () => ({
            data: ['https://discoveryprovider.audius.test']
          })
        } as Response;
      }

      if (url.includes('/v1/tracks/search')) {
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                id: 'audius-track-1',
                title: 'Good Days Flip',
                user: {
                  name: 'Example Artist'
                }
              }
            ]
          })
        } as Response;
      }

      throw new Error(`Unexpected URL: ${url}`);
    };

    const playback = await resolveOnlinePlayback(
      {
        ...TRACKS[0],
        streamUrl: '',
        source: 'online-search'
      },
      {
        fetcher
      }
    );

    expect(playback).toEqual({
      source: 'audius-search',
      streamUrl:
        'https://discoveryprovider.audius.test/v1/tracks/audius-track-1/stream?app_name=lyra_personal_radio',
      externalUrl: 'https://audius.co/Example-Artist/Good-Days-Flip'
    });
  });
});
