import { describe, expect, it, vi } from 'vitest';
import { extractNeteaseSongId, resolveNeteaseTrackById } from './neteaseDirectApi';

describe('netease direct api', () => {
  it('extracts a NetEase song id from a typical song url', () => {
    expect(extractNeteaseSongId('https://music.163.com/#/song?id=29004400')).toBe('29004400');
    expect(extractNeteaseSongId('orpheus://song/1330348068')).toBe('1330348068');
  });

  it('resolves a playable track payload from mocked direct api responses', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          songs: [
            {
              id: 29004400,
              name: '烟火里的尘埃',
              ar: [{ name: '华晨宇' }],
              al: {
                name: '烟火里的尘埃',
                picUrl: 'https://image.example/cover.jpg'
              }
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          lrc: { lyric: 'line one' },
          tlyric: { lyric: 'line one translated' }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            {
              id: 29004400,
              url: 'http://audio.example/song.mp3',
              size: 5143449,
              level: 'standard'
            }
          ]
        })
      });

    const result = await resolveNeteaseTrackById('29004400', 'standard', { fetcher });

    expect(result).toEqual({
      status: 200,
      songId: '29004400',
      name: '烟火里的尘埃',
      ar_name: '华晨宇',
      al_name: '烟火里的尘埃',
      pic: 'https://image.example/cover.jpg',
      url: 'https://audio.example/song.mp3',
      size: '4.91MB',
      level: '标准音质',
      lyric: 'line one',
      tlyric: 'line one translated'
    });
  });
});
