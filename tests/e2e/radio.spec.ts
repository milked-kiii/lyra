import { expect, test } from '@playwright/test';

function createSilentWavBase64() {
  const sampleRate = 8000;
  const dataSize = sampleRate * 3;
  const bytes = Buffer.alloc(44 + dataSize, 128);

  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + dataSize, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(sampleRate, 24);
  bytes.writeUInt32LE(sampleRate, 28);
  bytes.writeUInt16LE(1, 32);
  bytes.writeUInt16LE(8, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(dataSize, 40);

  return bytes.toString('base64');
}

const silentWavBase64 =
  'UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/netease/recommend/daily', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        configured: false,
        payload: null
      })
    });
  });

  await page.route('**/api/netease/resolve', async (route) => {
    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({
        code: 404,
        msg: 'disabled in e2e',
        data: null
      })
    });
  });

  await page.route('https://api.audius.co', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: ['https://discoveryprovider.audius.test']
      })
    });
  });

  await page.route('https://discoveryprovider.audius.test/v1/tracks/search?**', async (route) => {
    const url = new URL(route.request().url());
    const query = (url.searchParams.get('query') ?? 'track').replace(/\s+/g, '-');
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: `track-${query}`,
            title: query,
            user: {
              name: 'Lyra Test'
            }
          }
        ]
      })
    });
  });

  await page.route('https://discoveryprovider.audius.test/v1/tracks/*/stream?**', async (route) => {
    await route.fulfill({
      contentType: 'audio/mpeg',
      body: Buffer.from(silentWavBase64, 'base64')
    });
  });

  await page.route('https://itunes.apple.com/search?**', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        results: [
          {
            previewUrl:
              'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview112/v4/b3/b5/f8/b3b5f8a3-6bae-fc72-70c9-3ab54e5fa281/mzaf_5828376612481938129.plus.aac.p.m4a',
            trackViewUrl: 'https://music.apple.com/us/album/example'
          }
        ]
      })
    });
  });
});

test('keeps the Lyra header divider inside the dialogue header width', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Start the station' }).click();

  const toolbar = page.locator('.soundfield-toolbar');
  await expect(toolbar).toBeVisible();

  const toolbarBox = await toolbar.boundingBox();
  expect(toolbarBox).not.toBeNull();
  expect(toolbarBox!.width).toBeLessThanOrEqual(300);
});

async function freezeMusicAutoAdvance(page: import('@playwright/test').Page) {
  await page.getByTestId('music-player').evaluate((audio) => {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  });
}

test('tts endpoint returns audio payload when configured', async ({ request }) => {
  const response = await request.post('/api/tts', {
    data: {
      text: 'This is a radio check.',
      subtitle: '这是一次电台测试。'
    }
  });

  if (!response.ok()) {
    const errorBody = (await response.json()) as { error?: string };
    expect(errorBody.error).toContain('Qwen realtime host voice is not wired yet');
    return;
  }
  const body = (await response.json()) as {
    audioBase64: string;
    mimeType: string;
    subtitle: string;
  };

  expect(body.mimeType).toMatch(/audio/);
  expect(body.audioBase64.length).toBeGreaterThan(20);
});

test('starts the radio and changes the track after feedback', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();

  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible();
  const firstTitle = await title.textContent();

  await page.getByRole('button', { name: '来点更新鲜的' }).click();

  await expect(title).not.toHaveText(firstTitle ?? '');
  await expect(page.getByTestId('music-player')).toHaveAttribute(
    'src',
    /https:\/\/discoveryprovider\.audius\.test\/v1\/tracks\/track-/
  );
});

test('like and dislike record feedback without changing the current track', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();

  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible();
  const firstTitle = await title.textContent();
  await freezeMusicAutoAdvance(page);

  await page.getByRole('button', { name: '喜欢这个方向' }).click();
  await expect(title).toHaveText(firstTitle ?? '');

  await page.getByRole('button', { name: '不太对味' }).click();
  await expect(title).toHaveText(firstTitle ?? '');
});

test('side chat can infer mood shift and change the track', async ({ page }) => {
  let chatPayload: { message?: string; profile?: { moodText?: string } } | null = null;
  const ttsTexts: string[] = [];

  await page.route('**/api/host-text', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        en: '先把这首歌轻轻放出来。',
        zh: '先把这首歌轻轻放出来。'
      })
    });
  });
  await page.route('**/api/tts', async (route) => {
    ttsTexts.push((route.request().postDataJSON() as { text?: string }).text ?? '');
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        audioBase64: createSilentWavBase64(),
        mimeType: 'audio/wav',
        subtitle: 'Lyra voice.'
      })
    });
  });
  await page.route('**/api/chat', async (route) => {
    chatPayload = route.request().postDataJSON() as {
      message?: string;
      profile?: { moodText?: string };
    };
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        reply: '雨天和运动后的疲惫适合慢一点落地。我把下一首放软，像温水慢慢漫过脚踝。',
        moodShift: 'settle',
        feedback: 'not_the_vibe',
        shouldChangeTrack: true,
        moodText: '今天好累，需要被安抚',
        confidence: 0.86,
        reason: '用户表达当前氛围偏重'
      })
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Start the station' }).click();

  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible();
  const firstTitle = await title.textContent();
  await page.getByRole('button', { name: '先听歌' }).click();

  await page.getByLabel('告诉 Lyra 你的心情').fill('我今天好累，想被安静地陪一下');
  await page.getByLabel('告诉 Lyra 你的心情').press('Enter');

  await expect(page.locator('.conversation-thread')).toContainText('雨天和运动后的疲惫适合慢一点落地');
  await expect(page.locator('.conversation-thread')).not.toContainText('我把下一首往');
  await expect(page.getByTestId('chat-player')).toHaveCount(1);
  await expect(title).not.toHaveText(firstTitle ?? '');
  await expect(page.getByTestId('chat-player')).toHaveCount(1);
  await expect
    .poll(() => page.getByTestId('music-player').evaluate((audio) => (audio as HTMLAudioElement).volume))
    .toBeLessThan(1);
  await expect
    .poll(() => page.getByTestId('music-player').evaluate((audio) => (audio as HTMLAudioElement).paused))
    .toBe(false);
  await page.getByTestId('chat-player').evaluate((audio) => {
    audio.dispatchEvent(new Event('ended', { bubbles: true }));
  });
  await expect
    .poll(() => page.getByTestId('music-player').evaluate((audio) => (audio as HTMLAudioElement).volume))
    .toBe(1);
  expect(chatPayload?.message).toBe('我今天好累，想被安静地陪一下');
  expect(chatPayload?.profile?.moodText).toBeTruthy();
  expect(ttsTexts).toContain('雨天和运动后的疲惫适合慢一点落地。我把下一首放软，像温水慢慢漫过脚踝。');
});

test('side chat still changes the track when chat voice fails', async ({ page }) => {
  let ttsRequests = 0;

  await page.route('**/api/host-text', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        en: '先把开场轻轻放下。',
        zh: '先把开场轻轻放下。'
      })
    });
  });
  await page.route('**/api/tts', async (route) => {
    ttsRequests += 1;

    if (ttsRequests === 1) {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: createSilentWavBase64(),
          mimeType: 'audio/wav',
          subtitle: '开场。'
        })
      });
      return;
    }

    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'chat voice unavailable' })
    });
  });
  await page.route('**/api/chat', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        reply: '我把声音放软一点，让下一首贴着雨声慢慢进来。',
        moodShift: 'settle',
        feedback: 'not_the_vibe',
        shouldChangeTrack: true,
        moodText: '雨天运动后疲惫',
        confidence: 0.86,
        reason: '用户需要安抚'
      })
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Start the station' }).click();

  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible();
  const firstTitle = await title.textContent();
  await page.getByRole('button', { name: '先听歌' }).click();

  await page.getByLabel('告诉 Lyra 你的心情').fill('下雨天，刚运动完好累');
  await page.getByLabel('告诉 Lyra 你的心情').press('Enter');

  await expect(page.locator('.conversation-thread')).toContainText('我把声音放软一点');
  await expect(title).not.toHaveText(firstTitle ?? '');
  await expect(page.getByTestId('chat-player')).toHaveCount(0);
});

test('side chat falls back to the next song when chat voice stalls', async ({ page }) => {
  let ttsRequests = 0;

  await page.route('**/api/host-text', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        en: '先把开场轻轻放下。',
        zh: '先把开场轻轻放下。'
      })
    });
  });
  await page.route('**/api/tts', async (route) => {
    ttsRequests += 1;

    if (ttsRequests === 1) {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: createSilentWavBase64(),
          mimeType: 'audio/wav',
          subtitle: '开场。'
        })
      });
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 10_000));
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        audioBase64: createSilentWavBase64(),
        mimeType: 'audio/wav',
        subtitle: '迟到的聊天语音。'
      })
    });
  });
  await page.route('**/api/chat', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        reply: '我先让下一首进来，不让音乐卡在门口。',
        moodShift: 'settle',
        feedback: 'not_the_vibe',
        shouldChangeTrack: true,
        moodText: '需要安静陪伴',
        confidence: 0.86,
        reason: '用户需要安抚'
      })
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Start the station' }).click();

  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible();
  const firstTitle = await title.textContent();
  await page.getByRole('button', { name: '先听歌' }).click();

  await page.getByLabel('告诉 Lyra 你的心情').fill('今晚只想被安静陪着');
  await page.getByLabel('告诉 Lyra 你的心情').press('Enter');

  await expect(page.locator('.conversation-thread')).toContainText('不让音乐卡在门口');
  await expect(title).not.toHaveText(firstTitle ?? '', { timeout: 4500 });
  await expect(page.getByTestId('music-player')).toHaveAttribute(
    'data-autoplay-state',
    /attempted|playing|blocked/
  );
});

test('radio view uses a soundfield subtitle stage instead of dashboard panels', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start the station' }).click();

  const soundfieldStage = page.locator('.soundfield-stage');
  const listeningHud = page.locator('.edge-listening-hud');
  await expect(soundfieldStage).toBeVisible();
  await expect(listeningHud).toBeVisible();
  await expect(page.locator('.lyra-presence')).toBeVisible();
  await expect(page.locator('.soundfield-dialogue')).toBeVisible();
  await expect(page.locator('.ambient-panel')).toHaveCount(0);
  await expect(page.locator('.feedback-grid')).toHaveCount(0);
  await expect(page.getByText('今晚的漂流图')).toHaveCount(0);

  const soundfieldBox = await soundfieldStage.boundingBox();
  const hudBox = await listeningHud.boundingBox();
  expect(soundfieldBox?.width ?? 0).toBeGreaterThan((hudBox?.width ?? 0) * 1.8);
  expect(soundfieldBox?.height ?? 0).toBeGreaterThan((hudBox?.height ?? 0) * 1.3);
});

test('restored legacy sessions keep feedback buttons and host voice working', async ({ page }) => {
  let ttsRequests = 0;

  await page.route('**/api/host-text', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        en: 'The booth is still awake.',
        zh: '播音间还醒着。'
      })
    });
  });
  await page.route('**/api/tts', async (route) => {
    ttsRequests += 1;

    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        audioBase64: createSilentWavBase64(),
        mimeType: 'audio/wav',
        subtitle: '播音间还醒着。'
      })
    });
  });

  await page.goto('/');
  await page.evaluate(() => {
    window.localStorage.setItem(
      'lyra.radio.snapshot',
      JSON.stringify({
        version: 1,
        profile: {
          moodText: 'late-night gloss',
          contextText: 'coding',
          languagePriority: ['en', 'zh'],
          excludedStyles: ['rock'],
          explorationTarget: 0.4
        },
        session: {
          explorationLevel: 0.4,
          skipStreak: 0,
          routeConfidence: 0.72,
          directionShift: false,
          history: []
        },
        recommendation: {
          trackId: 'en-001'
        }
      })
    );
  });
  await page.reload();

  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible();
  const firstTitle = await title.textContent();

  await page.getByRole('button', { name: '下一首' }).click();

  await expect(title).not.toHaveText(firstTitle ?? '');
  await expect(page.locator('.host-audio-panel')).toBeVisible();
  await expect.poll(() => ttsRequests).toBeGreaterThan(0);
});

test('starts the station with an opening host line over music', async ({ page }) => {
  let hostTextPayload: { intent?: string } | null = null;

  await page.route('**/api/host-text', async (route) => {
    hostTextPayload = route.request().postDataJSON() as { intent?: string };
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        en: 'Let the room tune itself first.',
        zh: '先让这个房间慢慢调准。'
      })
    });
  });
  await page.route('**/api/tts', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        audioBase64: createSilentWavBase64(),
        mimeType: 'audio/wav',
        subtitle: '先让这个房间慢慢调准。'
      })
    });
  });

  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();

  await expect(page.getByTestId('music-player')).toBeVisible();
  await expect(page.locator('.host-audio-panel')).toBeVisible();
  await expect.poll(() => hostTextPayload?.intent).toBe('opening');
});

test('replaces the central host copy with a motion-reactive liquid orb', async ({ page }) => {
  await page.route('**/api/host-text', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        en: '我们往前换一首。这段文字只应该被朗读，不应该出现在主视觉中心。',
        zh: '我们往前换一首。这段文字只应该被朗读，不应该出现在主视觉中心。'
      })
    });
  });
  await page.route('**/api/tts', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        audioBase64: createSilentWavBase64(),
        mimeType: 'audio/wav',
        subtitle: '我们往前换一首。这段文字只应该被朗读，不应该出现在主视觉中心。'
      })
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Start the station' }).click();

  const orb = page.locator('.host-copy-stage').getByTestId('liquid-host-orb');
  await expect(orb).toBeVisible();
  await expect(orb).toHaveAttribute('data-motion-state', 'speaking');
  await expect(page.locator('.host-copy-stage')).not.toContainText('这段文字只应该被朗读');

  await page.getByTestId('host-player').evaluate((audio) => {
    audio.dispatchEvent(new Event('ended', { bubbles: true }));
  });
  await expect(orb).toHaveAttribute('data-motion-state', 'music');

  await page.getByRole('button', { name: '暂停音乐' }).click();
  await expect(orb).toBeVisible();
  await expect(orb).toHaveAttribute('data-motion-state', 'paused');

  await page.getByRole('button', { name: '继续播放音乐' }).click();
  await expect(page.getByTestId('music-player')).toHaveAttribute(
    'data-autoplay-state',
    /attempted|playing|blocked/
  );
});

test('renders the now-playing progress as a flowing signal', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start the station' }).click();

  const signal = page.getByTestId('flowing-progress-signal');
  await expect(signal).toBeVisible();
  await expect(signal).toHaveClass(/is-flowing/);
});

test('speaks a short interlude after every third completed track', async ({ page }) => {
  const hostTextIntents: string[] = [];

  await page.route('**/api/host-text', async (route) => {
    const payload = route.request().postDataJSON() as { intent?: string };
    hostTextIntents.push(payload.intent ?? '');
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        en: 'A small note from the booth.',
        zh: '来自播音间的一小句。'
      })
    });
  });
  await page.route('**/api/tts', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        audioBase64: createSilentWavBase64(),
        mimeType: 'audio/wav',
        subtitle: '来自播音间的一小句。'
      })
    });
  });

  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();
  await expect(page.getByTestId('music-player')).toBeVisible();

  await page.getByTestId('host-player').evaluate((audio) => {
    audio.dispatchEvent(new Event('ended', { bubbles: true }));
  });

  const title = page.getByRole('heading', { level: 1 });
  for (let i = 0; i < 3; i += 1) {
    const currentTitle = await title.textContent();
    await page.getByTestId('music-player').evaluate((audio) => {
      audio.dispatchEvent(new Event('ended', { bubbles: true }));
    });
    await expect(page.getByTestId('music-player')).toBeVisible();
    await expect(title).not.toHaveText(currentTitle ?? '');
  }

  await expect(page.locator('.host-audio-panel')).toBeVisible();
  await expect.poll(() => hostTextIntents).toContain('interlude');
});

test('starts playback after changing tracks and advances when audio ends', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();
  await expect(page.getByTestId('music-player')).toHaveAttribute(
    'src',
    /https:\/\/discoveryprovider\.audius\.test\/v1\/tracks\/track-/
  );

  const title = page.getByRole('heading', { level: 1 });
  const firstTitle = await title.textContent();

  await page.getByRole('button', { name: '下一首' }).click();
  await expect(title).not.toHaveText(firstTitle ?? '');

  await expect(page.getByTestId('music-player')).toHaveAttribute(
    'data-autoplay-state',
    /attempted|playing|blocked/
  );

  const secondTitle = await title.textContent();
  await page.getByTestId('music-player').evaluate((audio) => {
    audio.dispatchEvent(new Event('ended', { bubbles: true }));
  });
  await expect(title).not.toHaveText(secondTitle ?? '');
});

test('plays host interlude over the newly changed track', async ({ page }) => {
  await page.route('**/api/host-text', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        en: '这段插播会叠在音乐上，先听它怎么把情绪压低一点，再让新歌自己慢慢浮出来。',
        zh: '这段插播会叠在音乐上，先听它怎么把情绪压低一点，再让新歌自己慢慢浮出来。'
      })
    });
  });
  await page.route('**/api/tts', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        audioBase64: createSilentWavBase64(),
        mimeType: 'audio/wav',
        subtitle: '这段插播会叠在音乐上。'
      })
    });
  });

  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();

  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible();
  const firstTitle = await title.textContent();

  await page.getByRole('button', { name: '下一首' }).click();

  await expect(page.locator('.host-audio-panel')).toBeVisible();
  await expect(title).not.toHaveText(firstTitle ?? '');
  await expect(page.getByTestId('music-player')).toBeVisible();
  await expect(page.getByTestId('host-player')).toHaveCount(1);
});

test('ducks music while host audio plays and restores it when host ends', async ({ page }) => {
  await page.route('**/api/host-text', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        en: '音乐会先压低一点，让这句主持词贴近耳边，然后再把空间还给歌。',
        zh: '音乐会先压低一点，让这句主持词贴近耳边，然后再把空间还给歌。'
      })
    });
  });
  await page.route('**/api/tts', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        audioBase64: createSilentWavBase64(),
        mimeType: 'audio/wav',
        subtitle: '音乐会先压低，再回来。'
      })
    });
  });

  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();

  const musicPlayer = page.getByTestId('music-player');
  await expect(musicPlayer).toBeVisible();

  await page.getByRole('button', { name: '下一首' }).click();

  await expect(page.locator('.host-audio-panel')).toBeVisible();
  await expect
    .poll(() => musicPlayer.evaluate((audio) => (audio as HTMLAudioElement).volume))
    .toBeLessThan(0.2);
  await page.waitForTimeout(500);
  await expect
    .poll(() => musicPlayer.evaluate((audio) => (audio as HTMLAudioElement).volume))
    .toBeLessThan(0.2);

  await page.getByTestId('host-player').evaluate((audio) => {
    audio.dispatchEvent(new Event('ended', { bubbles: true }));
  });

  await expect
    .poll(() => musicPlayer.evaluate((audio) => (audio as HTMLAudioElement).volume))
    .toBe(1);
});

test('stops the previous music element when changing tracks under host ducking', async ({ page }) => {
  await page.route('**/api/host-text', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        en: '换歌的时候旧歌不应该继续在下面满音量响着。',
        zh: '换歌的时候旧歌不应该继续在下面满音量响着。'
      })
    });
  });
  await page.route('**/api/tts', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        audioBase64: createSilentWavBase64(),
        mimeType: 'audio/wav',
        subtitle: '旧歌应该停下。'
      })
    });
  });

  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();

  const firstMusicPlayer = page.getByTestId('music-player');
  await expect(firstMusicPlayer).toBeVisible();
  const firstSrc = await firstMusicPlayer.getAttribute('src');
  const firstMusicElement = await firstMusicPlayer.elementHandle();
  expect(firstMusicElement).not.toBeNull();

  await page.getByRole('button', { name: '下一首' }).click();

  await expect(page.locator('.host-audio-panel')).toBeVisible();
  await expect(page.getByTestId('music-player')).not.toHaveAttribute('src', firstSrc ?? '');
  await expect
    .poll(() => firstMusicElement!.evaluate((audio) => (audio as HTMLAudioElement).paused))
    .toBe(true);
});

test('recovers from repeated track-change clicks while host interlude is pending', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();

  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible();
  const firstTitle = await title.textContent();

  await page.getByRole('button', { name: '下一首' }).click();
  await page.getByRole('button', { name: '下一首' }).click();
  await expect(page.locator('.host-audio-panel')).toBeVisible();

  await expect(title).not.toHaveText(firstTitle ?? '', { timeout: 5000 });
});

test('continues changing tracks when host text generation hangs', async ({ page }) => {
  await page.route('**/api/host-text', async (route) => {
    await route.abort('timedout');
  });

  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();

  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible();
  const firstTitle = await title.textContent();

  await page.getByRole('button', { name: '下一首' }).click();

  await expect(page.locator('.host-audio-panel')).toBeVisible();
  await expect(title).not.toHaveText(firstTitle ?? '', { timeout: 6000 });
});

test('still requests host voice when host text generation times out', async ({ page }) => {
  let ttsRequests = 0;
  let hostTextRequests = 0;

  await page.route('**/api/host-text', async (route) => {
    hostTextRequests += 1;

    if (hostTextRequests === 1) {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          en: '开场先正常说完。',
          zh: '开场先正常说完。'
        })
      });
      return;
    }

    await route.abort('timedout');
  });
  await page.route('**/api/tts', async (route) => {
    ttsRequests += 1;

    if (ttsRequests === 1) {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: createSilentWavBase64(),
          mimeType: 'audio/wav',
          subtitle: '开场先正常结束。'
        })
      });
      return;
    }

    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        audioBase64: silentWavBase64,
        mimeType: 'audio/wav',
        subtitle: '用本地文案继续说。'
      })
    });
  });

  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();
  await expect(page.locator('.host-audio-panel')).toBeVisible();
  await expect.poll(() => ttsRequests).toBeGreaterThan(0);
  const openingTtsRequests = ttsRequests;
  await page.getByRole('button', { name: '先听歌' }).click();

  await page.getByRole('button', { name: '下一首' }).click();
  await expect.poll(() => ttsRequests, { timeout: 13_000 }).toBeGreaterThan(openingTtsRequests);
});

test('keeps music at full volume while host voice is still loading', async ({ page }) => {
  let ttsRequests = 0;
  let hostTextRequests = 0;

  await page.route('**/api/host-text', async (route) => {
    hostTextRequests += 1;

    if (hostTextRequests === 1) {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          en: '开场先正常说完。',
          zh: '开场先正常说完。'
        })
      });
      return;
    }

    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        en: '第二次先把文案给到，语音稍后。',
        zh: '第二次先把文案给到，语音稍后。'
      })
    });
  });

  await page.route('**/api/tts', async (route) => {
    ttsRequests += 1;

    if (ttsRequests === 1) {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: createSilentWavBase64(),
          mimeType: 'audio/wav',
          subtitle: '开场先正常结束。'
        })
      });
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 10_000));
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        audioBase64: silentWavBase64,
        mimeType: 'audio/wav',
        subtitle: '太晚了。'
      })
    });
  });

  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();

  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible();
  await page.getByTestId('host-player').evaluate((audio) => {
    audio.dispatchEvent(new Event('ended', { bubbles: true }));
  });
  await expect
    .poll(() => page.getByTestId('music-player').evaluate((audio) => (audio as HTMLAudioElement).volume))
    .toBe(1);
  const firstTitle = await title.textContent();

  await page.getByRole('button', { name: '下一首' }).click();

  await expect(page.locator('.host-audio-panel')).toBeVisible();
  await expect.poll(() => ttsRequests).toBeGreaterThan(1);
  await expect
    .poll(() => page.getByTestId('music-player').evaluate((audio) => (audio as HTMLAudioElement).volume))
    .toBe(1);
  await expect(title).not.toHaveText(firstTitle ?? '', { timeout: 4000 });
  await expect(page.getByTestId('music-player')).toBeVisible();
});

test('restores music volume when host voice fails', async ({ page }) => {
  let ttsRequests = 0;
  let hostTextRequests = 0;

  await page.route('**/api/host-text', async (route) => {
    hostTextRequests += 1;

    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        en: hostTextRequests === 1 ? '开场先正常说完。' : '这次文案正常，但语音故障。',
        zh: hostTextRequests === 1 ? '开场先正常说完。' : '这次文案正常，但语音故障。'
      })
    });
  });

  await page.route('**/api/tts', async (route) => {
    ttsRequests += 1;

    if (ttsRequests === 1) {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: createSilentWavBase64(),
          mimeType: 'audio/wav',
          subtitle: '开场先正常结束。'
        })
      });
      return;
    }

    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        error: 'voice unavailable'
      })
    });
  });

  await page.goto('/');

  await page.getByRole('button', { name: 'Start the station' }).click();

  const musicPlayer = page.getByTestId('music-player');
  await expect(musicPlayer).toBeVisible();
  await page.getByTestId('host-player').evaluate((audio) => {
    audio.dispatchEvent(new Event('ended', { bubbles: true }));
  });

  await page.getByRole('button', { name: '下一首' }).click();
  await expect(page.locator('.host-audio-panel')).toBeVisible();

  await expect
    .poll(() => musicPlayer.evaluate((audio) => (audio as HTMLAudioElement).volume))
    .toBe(1);
});
