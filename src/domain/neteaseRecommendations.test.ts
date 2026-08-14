import { describe, expect, it } from 'vitest';
import { mapNeteaseDailyTracks } from './neteaseRecommendations';

describe('netease recommendations', () => {
  it('maps daily recommendation songs into playable Lyra tracks', () => {
    const tracks = mapNeteaseDailyTracks({
      data: [
        {
          originalId: 1390430687,
          id: '4829076701213BA752254833065783C1',
          name: 'Underground',
          duration: 262347,
          artists: [{ name: 'Lindsey Stirling' }],
          playFlag: true,
          visible: true
        }
      ]
    });

    expect(tracks).toEqual([
      expect.objectContaining({
        id: 'netease-daily-1390430687',
        title: 'Underground',
        artist: 'Lindsey Stirling',
        language: 'en',
        source: 'netease-daily',
        externalUrl: 'https://music.163.com/#/song?id=1390430687',
        playable: true
      })
    ]);
  });

  it('detects Chinese tracks and skips malformed records', () => {
    const tracks = mapNeteaseDailyTracks({
      data: [
        {
          originalId: 1330348068,
          name: '起风了',
          artists: [{ name: '买辣椒也用券' }],
          playFlag: true
        },
        {
          originalId: null,
          name: '',
          artists: []
        }
      ]
    });

    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toEqual(
      expect.objectContaining({
        language: 'zh',
        playable: true
      })
    );
  });
});
