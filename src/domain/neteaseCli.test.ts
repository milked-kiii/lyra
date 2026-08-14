import { describe, expect, it, vi } from 'vitest';
import {
  createNeteaseCliClient,
  parseNeteaseCliOutput,
  resolveNeteaseCliHome
} from './neteaseCli';

describe('netease cli', () => {
  it('stores cli state in an isolated project directory by default', () => {
    expect(resolveNeteaseCliHome('D:\\Lyra')).toBe('D:\\Lyra\\.lyra\\netease-cli');
  });

  it('parses json output when the cli prints structured data', () => {
    expect(parseNeteaseCliOutput('{"ok":true,"count":2}')).toEqual({
      ok: true,
      count: 2
    });
  });

  it('falls back to the last non-empty line when the cli prints plain text', () => {
    expect(parseNeteaseCliOutput('\n提示信息\n已登录\n')).toBe('已登录');
  });

  it('checks login status through the cli', async () => {
    const execFile = vi
      .fn()
      .mockResolvedValueOnce({ stdout: '{"loggedIn":true}', stderr: '' });

    const client = createNeteaseCliClient(execFile);
    const result = await client.checkLogin({
      cwd: 'D:\\Lyra',
      appId: 'demo-app-id',
      privateKey: 'demo-private-key'
    });

    expect(execFile).toHaveBeenNthCalledWith(
      1,
      'cmd.exe',
      ['/c', 'npx.cmd', '@music163/ncm-cli', 'login', '--check', '--output', 'json'],
      expect.objectContaining({
        cwd: 'D:\\Lyra'
      })
    );
    expect(result).toEqual({
      configured: true,
      loggedIn: true,
      payload: { loggedIn: true }
    });
  });

  it('returns a not-configured status when the cli reports missing credentials', async () => {
    const client = createNeteaseCliClient(
      vi.fn().mockRejectedValueOnce(new Error('API key 未设置，请先配置'))
    );
    const result = await client.checkLogin({
      cwd: 'D:\\Lyra'
    });

    expect(result).toEqual({
      configured: false,
      loggedIn: false,
      missing: ['NETEASE_APP_ID', 'NETEASE_PRIVATE_KEY']
    });
  });

  it('runs a song search through the official cli when credentials are configured', async () => {
    const execFile = vi.fn().mockResolvedValueOnce({
        stdout: '{"songs":[{"name":"晴天","artist":"周杰伦"}]}',
        stderr: ''
      });

    const client = createNeteaseCliClient(execFile);
    const result = await client.searchSongs('晴天', {
      cwd: 'D:\\Lyra',
      appId: 'demo-app-id',
      privateKey: 'demo-private-key'
    });

    expect(execFile).toHaveBeenNthCalledWith(
      1,
      'cmd.exe',
      ['/c', 'npx.cmd', '@music163/ncm-cli', 'search', 'song', '--keyword', '晴天', '--output', 'json'],
      expect.objectContaining({
        cwd: 'D:\\Lyra'
      })
    );
    expect(result).toEqual({
      configured: true,
      keyword: '晴天',
      payload: {
        songs: [{ name: '晴天', artist: '周杰伦' }]
      }
    });
  });

  it('returns a not-configured search result when the cli reports missing credentials', async () => {
    const client = createNeteaseCliClient(
      vi.fn().mockRejectedValueOnce(new Error('API key 未设置，请先配置'))
    );

    const result = await client.searchSongs('晴天', {
      cwd: 'D:\\Lyra'
    });

    expect(result).toEqual({
      configured: false,
      keyword: '晴天',
      missing: ['NETEASE_APP_ID', 'NETEASE_PRIVATE_KEY']
    });
  });

  it('loads daily recommendations through the official cli', async () => {
    const execFile = vi.fn().mockResolvedValueOnce({
      stdout: '{"data":[{"name":"起风了","originalId":1330348068}]}',
      stderr: ''
    });

    const client = createNeteaseCliClient(execFile);
    const result = await client.getDailyRecommendations({
      cwd: 'D:\\Lyra',
      appId: 'demo-app-id',
      privateKey: 'demo-private-key'
    });

    expect(execFile).toHaveBeenNthCalledWith(
      1,
      'cmd.exe',
      ['/c', 'npx.cmd', '@music163/ncm-cli', 'recommend', 'daily', '--output', 'json'],
      expect.objectContaining({
        cwd: 'D:\\Lyra'
      })
    );
    expect(result).toEqual({
      configured: true,
      payload: {
        data: [{ name: '起风了', originalId: 1330348068 }]
      }
    });
  });
});
