# Dialogue-First Radio UI Handoff

## Goal

把 Lyra Radio 的主体验从“歌曲卡片 + 一排控制按钮”改成“主持人对话框”为主元素的私人音乐电台。

用户进入后，应该感觉自己不是在操作一个普通音乐播放器，而是在和一个懂氛围的电台主持人一起听歌。音乐持续播放；主持人以中文说话；主持人说话时音乐压低；用户主要通过对话框附近的少量按钮表达反馈和调频。

## Product Shape

主视觉中心是一个对话框，不是专辑封面，也不是传统播放器。

对话框承载：

- 主持人的中文开场、插播、转场。
- 当前正在播放的歌曲信息。
- 用户可做的下一步反馈。
- 主持人语音状态，例如生成中、正在说、语音失败。
- 轻量的电台状态，例如新鲜度、路线是否在调整。

音乐播放器应该退到次要位置。可以显示很小的播放状态，但不要让默认 `<audio controls>` 成为视觉核心。

## Current Product Logic

当前已经存在的核心逻辑：

- 首次进入是 onboarding，用户回答情绪、场景、新鲜度。
- 点击开始后进入 radio 模式，并立刻生成一段开场主持词。
- 每次切歌后，请求 `/api/host-text` 生成主持词，再请求 `/api/tts` 生成主持人音频。
- 主持人音频播放时，音乐音量会从 `1` 压到 `0.25`。
- 主持人音频结束或失败后，音乐音量恢复。
- 音乐播放结束后自动下一首。
- 每自动听完 3 首歌，会触发一次主持人插播。
- 喜欢和不喜欢按钮只记录反馈，不切歌。
- “太熟了 / 来点更新鲜的 / 下一首”会切歌，并触发主持人转场。
- 旧播放器字段仍叫 `en` 和 `zh`，但现在两个字段都装同一段中文主持词。

## Required Main Areas

### 1. Host Dialogue Box

这是页面主元素。

必须展示：

- 主持人名称：`Lyra`
- 当前主持词正文：中文，允许较长，像电台口播。
- 主持人状态：
  - `生成主持词中`
  - `主持人准备开口`
  - `Lyra 正在说`
  - `语音暂时失败，音乐继续`
- 当前对话意图：
  - `开场`
  - `换歌转场`
  - `中途插播`

设计建议：

- 对话框不应该像客服聊天气泡，更像电台播音间的一块发光面板。
- 主持词可以逐段排版，有呼吸感。
- 不要显示“字幕”概念，因为现在主持人直接说中文。
- 如果同一段中文同时存在于 `line` 和 `subtitle`，只显示一次。

### 2. Current Track Mini Panel

歌曲信息是重要内容，但不是主视觉核心。

必须展示：

- 歌名
- 歌手
- 语言：中文 / English
- 1-2 个风格标签
- 新鲜度，例如 `73% fresh`
- 音频状态：
  - `正在找音源`
  - `正在播放`
  - `浏览器阻止自动播放`
  - `当前音源不可用`

设计建议：

- 可以放在对话框下方或侧边，像“正在播出”小条。
- 不要把专辑封面做得太大，除非后续真的有稳定封面源。
- 如果音源不可用，给用户一个 `打开歌曲来源` 的轻量链接。

### 3. Feedback Buttons

这些按钮都要保留，但视觉层级要重新组织。

#### 喜欢这个方向

行为：

- 记录用户喜欢当前方向。
- 不切歌。
- 不触发主持人新语音。
- 当前歌曲继续播放。

UI 反馈：

- 按钮给一个短暂确认，例如 `收到，我们沿着这个方向多走一会儿`。
- 不要弹大提示，不要打断音乐。

#### 不太对味

行为：

- 记录用户不喜欢当前方向。
- 不切歌。
- 不触发主持人新语音。
- 当前歌曲继续播放。

UI 反馈：

- 短暂确认，例如 `收到，下次会避开这股味道`。
- 这个反馈要温和，不要让用户像是在“报错”。

#### 太熟了

行为：

- 记录当前歌曲太熟。
- 立即切到下一首。
- 触发主持人转场语音。
- 新歌开始播放，主持人说话时音乐压低。

UI 反馈：

- 按钮点击后进入 `调频中` 状态。
- 对话框显示主持人转场内容。

#### 来点更新鲜的

行为：

- 提高探索倾向。
- 立即切到下一首。
- 触发主持人转场语音。
- 新歌开始播放，主持人说话时音乐压低。

UI 反馈：

- 可以比“太熟了”更有冒险感。
- 但不要让界面变得混乱或像随机播放。

#### 下一首

行为：

- 立即切到下一首。
- 触发主持人转场语音。
- 新歌自动播放。

UI 反馈：

- 明确展示正在切换。
- 切歌后不要要求用户再手动点播放。

### 4. Host Controls

需要保留主持人相关控制，但要更像电台操作，不像开发调试按钮。

#### 跳过主持人

当前按钮：`Skip host interlude`

建议中文名：

- `先听歌`
- 或 `跳过这段`

行为：

- 结束当前主持人插播。
- 音乐音量恢复正常。
- 不切歌。

#### 重新调频

当前按钮：`Retune`

建议中文名：

- `重新调频`

行为：

- 清除本地电台状态。
- 回到 onboarding。
- 不需要清除 API key 或环境配置。

#### 打开歌曲来源

只在当前音频不可用时出现。

行为：

- 打开 `track.externalUrl`。
- 不改变当前电台状态。

### 5. Onboarding Interactions

这一轮可以保留当前三问结构，但视觉也可以做成对话框。

必须保留：

- 情绪选择
  - `late-night gloss`
  - `soft city walk`
  - `clean focus`
  - `warm little weirdness`
  - 自定义输入
- 场景选择
  - `coding`
  - `walking`
  - `commuting`
  - `quiet room`
  - 自定义输入
- 新鲜度选择
  - `Keep one foot familiar`
  - `Balanced, but surprise me`
  - `Go stranger`
- 开始按钮：`Start the station`

建议：

- 可以把英文选项翻译成中文，但需要保留内部 value 不变。
- 开始按钮建议中文名：`开始调频`。

## Interaction Flow

### First Entry

1. 用户看到 Lyra 的对话式 onboarding。
2. 用户回答情绪、场景、新鲜度。
3. 用户点击 `开始调频`。
4. 系统选出第一首歌。
5. 音乐开始播放。
6. Lyra 生成中文开场白。
7. Lyra 开口时音乐压低。
8. Lyra 说完后音乐恢复正常音量。

### User Likes Or Dislikes Without Switching

1. 用户点 `喜欢这个方向` 或 `不太对味`。
2. 系统记录反馈。
3. 当前歌曲继续播放。
4. UI 给短确认。
5. 不触发新主持词。
6. 不切歌。

### User Requests A New Track

1. 用户点 `太熟了`、`来点更新鲜的` 或 `下一首`。
2. 系统记录反馈。
3. 系统选出下一首。
4. 新歌自动播放。
5. Lyra 生成中文转场。
6. Lyra 说话时音乐压低。
7. Lyra 说完后音乐恢复正常。

### Auto Advance

1. 当前歌曲播放结束。
2. 系统自动切下一首。
3. 默认不每首都插播。
4. 每听完 3 首后触发一次中文插播。
5. 插播期间音乐继续，只是音量压低。

### Host Voice Failure

1. 主持词或 TTS 失败。
2. 音乐继续播放。
3. 对话框显示轻量错误，例如 `Lyra 这次没连上声音，音乐先继续。`
4. 不阻塞按钮。
5. 不阻塞切歌。

## State Model For UI

前端设计 agent 不需要重写业务状态，但需要理解这些状态。

### App Mode

- `onboarding`
- `radio`

### Playback Status

- `loading`
- `ready`
- `unavailable`

### Autoplay State

- `idle`
- `attempted`
- `playing`
- `blocked`

### Host Audio Status

- `idle`
- `loading`
- `ready`
- `error`

### Host Intent

- `opening`
- `transition`
- `interlude`

## Buttons Summary

| Button | Visible When | Primary Action | Switch Track | Trigger Host Voice |
| --- | --- | --- | --- | --- |
| 开始调频 | onboarding | start station | yes, first track | yes, opening |
| 喜欢这个方向 | radio | record positive feedback | no | no |
| 不太对味 | radio | record negative feedback | no | no |
| 太熟了 | radio | avoid familiarity | yes | yes, transition |
| 来点更新鲜的 | radio | increase novelty | yes | yes, transition |
| 下一首 | radio | skip forward | yes | yes, transition |
| 先听歌 / 跳过这段 | host interlude visible | dismiss host voice panel | no | no |
| 重新调频 | radio | reset local session | returns onboarding | no |
| 打开歌曲来源 | audio unavailable | open external source | no | no |

## Copy Guidelines

整体文案要中文化。

保留内部英文 value 没问题，但用户可见文案尽量中文：

- `Start the station` → `开始调频`
- `Retune` → `重新调频`
- `Skip host interlude` → `先听歌`
- `Finding preview audio...` → `正在找这首歌的试听音源`
- `Warming up the host voice...` → `Lyra 正在准备开口`
- `Host voice unavailable` → `Lyra 这次没连上声音，音乐先继续`

主持人正文不要像功能说明：

- 不要说 `根据你的喜好`
- 不要说 `为你推荐`
- 不要说 `算法`
- 不要说 `相似`
- 不要用固定口头禅

## Visual Priorities

最高优先级：

- 主持人对话框的存在感。
- 当前音乐持续播放的安心感。
- 反馈按钮清楚、轻量、不压迫。

中优先级：

- 当前歌曲信息。
- 新鲜度和路线状态。
- 音频加载/失败状态。

低优先级：

- 大封面。
- 复杂动效。
- 播放列表。
- 历史记录。

## Do Not Build Yet

这一版前端重设计先不要做：

- 登录系统。
- 用户账号和云同步。
- 真实歌单导入。
- 完整聊天输入框。
- 让用户自由打字和主持人连续对话。
- 歌词展示。
- 评论区。
- 歌曲收藏页。
- 多电台频道管理。
- 大型设置页。
- 可视化频谱。
- 完整播放队列管理。

## Acceptance Criteria

前端设计实现后，至少满足：

- 页面主元素明显是 Lyra 的中文对话框。
- 用户不用看传统播放器也能知道现在发生了什么。
- 喜欢/不喜欢不会切歌。
- 太熟了/更新鲜/下一首会切歌。
- 切歌后音乐自动播放。
- 主持人说话时音乐压低。
- 主持人失败时音乐和按钮仍可用。
- 同一段中文主持词不会重复显示成字幕。
- 所有主要按钮在移动端也可点击、可读、不卡住。

## Current Files To Inspect

下一个前端 agent 接手时建议先看：

- `D:\Lyra\src\App.tsx`
- `D:\Lyra\src\styles.css`
- `D:\Lyra\src\domain\hostAudio.ts`
- `D:\Lyra\src\domain\hostTextProvider.ts`
- `D:\Lyra\src\domain\scripts.ts`
- `D:\Lyra\tests\e2e\radio.spec.ts`

## Short Verification For Frontend Changes

每完成一小块，先跑最短验证：

```powershell
npm.cmd run build
```

涉及按钮、切歌、主持人音频时，跑：

```powershell
npm.cmd run e2e -- tests/e2e/radio.spec.ts
```

涉及 domain 逻辑时，跑：

```powershell
npm.cmd test -- --run
```
