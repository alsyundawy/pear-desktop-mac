/**
 * The MCP tools: one per operation, with their own names, descriptions and
 * schemas. They call the same operations the API surface calls, so the two
 * surfaces can differ in shape without copying work; each tool only maps the
 * outcome to text.
 */
import { z } from '@hono/zod-openapi';

import type { SongInfo } from '@/providers/song-info';
import type { RepeatMode, VolumeState } from '@/types/datahost-get-state';

export type Outcome<T = undefined> =
  | { ok: true; value: T }
  | { ok: false; status?: number; error: string };

export type McpToolResult = {
  content: { type: 'text'; text: string }[];
  isError?: boolean;
};

export type McpTool = {
  name: string;
  description: string;
  input: z.ZodType;
  readOnly?: boolean;
  run: (args: Record<string, unknown>) => Promise<McpToolResult>;
};

export const PlayVideoSchema = z.object({
  videoId: z.string().describe('YouTube video id'),
});

export const DownloadVideoSchema = z.object({
  videoId: z
    .string()
    .optional()
    .describe('YouTube video id (defaults to current)'),
});

export const SearchSchema = z.object({
  query: z.string().describe('Search query'),
  params: z.string().optional(),
  continuation: z.string().optional(),
  raw: z.boolean().optional(),
});

export const BrowseRequestSchema = z.object({
  browseId: z.string().optional(),
  continuation: z.string().optional(),
  raw: z.boolean().optional(),
});

export const LyricsQuerySchema = z.object({
  videoId: z.string().optional(),
});

export const LyricsTranslationRequestSchema = z.object({
  language: z.string().describe('Target language code (e.g. "en", "es", "ja")'),
  videoId: z.string().optional(),
});

export const SetPlaybackSpeedSchema = z.object({
  speed: z.number().min(0.25).max(2).describe('Playback speed (1.0 = normal)'),
});

export const SeekSchema = z.object({
  seconds: z.number().describe('Target position or offset in seconds'),
});

export const SetShuffleSchema = z.object({
  enabled: z.boolean().describe('Whether shuffle should be enabled'),
});

export const SetRepeatSchema = z.object({
  mode: z.enum(['NONE', 'ALL', 'ONE']).describe('Repeat mode'),
});

export const SetVolumeSchema = z.object({
  volume: z.number().min(0).max(100).describe('Volume level from 0 to 100'),
});

export const SetMuteSchema = z.object({
  muted: z.boolean().describe('Whether the player should be muted'),
});

export const SetLikeStateSchema = z.object({
  state: z.enum(['LIKE', 'DISLIKE', 'INDIFFERENT']).describe('Like state'),
});

export const QueueIndexParamSchema = z.object({
  index: z.number().int().min(0).describe('Zero-based queue item index'),
});

export const MoveInQueueSchema = z.object({
  toIndex: z.number().int().min(0).describe('Destination zero-based index'),
});

export const AddToQueueSchema = z.object({
  videoIds: z.array(z.string()).optional(),
  playlistIds: z.array(z.string()).optional(),
  insertPosition: z
    .enum(['INSERT_AFTER_CURRENT_VIDEO', 'INSERT_AT_END'])
    .optional(),
});

export const SetQueueIndexSchema = z.object({
  index: z.number().int().min(0).describe('Zero-based queue index to jump to'),
});

export const ConfigSchema = z
  .record(z.string(), z.unknown())
  .describe('Partial config object');

export const FeatureFlagOverridesSchema = z
  .record(z.string(), z.unknown())
  .describe('Map of feature flag names to their overridden values');

export const FeatureFlagDeleteSchema = z.object({
  flags: z.array(z.string()).describe('List of feature flag names to revert'),
});

export type Operations = {
  video: () => Promise<Outcome<unknown>>;
  nextVideo: () => void;
  previousVideo: () => void;
  playVideo: (videoId: string) => void;
  downloadVideo: (videoId?: string) => Promise<Outcome<unknown>>;
  search: (args: unknown) => Promise<Outcome<unknown>>;
  browse: (args: unknown) => Promise<Outcome<unknown>>;
  lyrics: (videoId?: string) => Promise<Outcome<unknown>>;
  lyricsTranslations: (videoId?: string) => Promise<Outcome<unknown>>;
  translateLyrics: (args: unknown) => Promise<Outcome<unknown>>;
  playing: () => boolean;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  playbackSpeed: () => number;
  setPlaybackSpeed: (speed: number) => void;
  playbackPosition: (percentage?: boolean) => Promise<Outcome<unknown>>;
  seekTo: (seconds: number) => void;
  seekBy: (seconds: number) => void;
  shuffleState: () => boolean;
  shuffle: () => void;
  setShuffle: (enabled: boolean) => void;
  repeatMode: () => string;
  setRepeat: (mode: string) => void;
  switchRepeat: () => void;
  volume: () => number;
  setVolume: (volume: number) => void;
  muteState: () => boolean;
  setMute: (muted: boolean) => void;
  toggleMute: () => void;
  likeState: () => string;
  setLikeState: (state: string) => void;
  like: () => void;
  dislike: () => void;
  unlike: () => void;
  queue: (raw?: boolean) => Promise<Outcome<unknown>>;
  addToQueue: (
    videoIds?: string[],
    playlistIds?: string[],
    insertPosition?: string,
  ) => void;
  moveInQueue: (index: number, toIndex: number) => void;
  removeFromQueue: (index: number) => void;
  setQueueIndex: (index: number) => void;
  autoplay: (raw?: boolean, continuation?: string) => Promise<Outcome<unknown>>;
  clearQueue: () => void;
  getConfig: () => unknown;
  patchConfig: (patch: Record<string, unknown>) => void;
  appMeta: () => Promise<unknown>;
  featureFlags: () => Promise<unknown>;
  patchFeatureFlags: (patch: Record<string, unknown>) => Promise<void>;
  deleteFeatureFlags: (flags: string[]) => Promise<void>;
};

const ok = (data?: unknown): McpToolResult => ({
  content: [
    {
      type: 'text',
      text:
        data === undefined
          ? 'Success'
          : typeof data === 'string'
            ? data
            : JSON.stringify(data),
    },
  ],
});

const fail = (message: string): McpToolResult => ({
  isError: true,
  content: [{ type: 'text', text: message }],
});

const fromOutcome = <T>(result: Outcome<T>, empty: string): McpToolResult => {
  if (!result.ok) {
    return fail(result.error);
  }

  return ok(result.value === undefined ? empty : result.value);
};

const NO_ARGS = z.object({});

const tool = <S extends z.ZodType = typeof NO_ARGS>(
  name: string,
  description: string,
  run: (args: z.infer<S>) => McpToolResult | Promise<McpToolResult>,
  { input, readOnly }: { input?: S; readOnly?: boolean } = {},
): McpTool => ({
  name,
  description,
  input: input ?? NO_ARGS,
  readOnly,
  run: async (args) => run(args as z.infer<S>),
});

const raw = z
  .boolean()
  .optional()
  .describe("Include each item's raw YouTube Music renderer");

const percentage = z
  .boolean()
  .optional()
  .describe('Report a 0..1 fraction of the song instead of seconds');

const continuation = z
  .string()
  .optional()
  .describe('Fetch the next page from this token');

const queueIndex = z.object({ index: QueueIndexParamSchema.shape.index });
const moveInQueue = z.object({
  index: QueueIndexParamSchema.shape.index,
  toIndex: MoveInQueueSchema.shape.toIndex,
});

/** Builds the 49-tool list from operations. */
export const createMcpTools = (operations: Operations): McpTool[] => [
  // Video
  tool(
    'video',
    'Get the current track info.',
    async () => fromOutcome(await operations.video(), 'No track is playing'),
    { readOnly: true },
  ),
  tool('next_video', 'Play the next track.', () => {
    operations.nextVideo();
    return ok();
  }),
  tool('previous_video', 'Play the previous track.', () => {
    operations.previousVideo();
    return ok();
  }),
  tool(
    'play_video',
    'Play this video now, replacing the queue.',
    ({ videoId }) => {
      operations.playVideo(videoId);
      return ok();
    },
    { input: PlayVideoSchema },
  ),
  tool(
    'download_video',
    'Download a video, or the current track, with the downloader plugin.',
    async ({ videoId }) =>
      fromOutcome(await operations.downloadVideo(videoId), 'Success'),
    { input: DownloadVideoSchema },
  ),
  tool(
    'search',
    'Search YouTube Music.',
    async (args) => fromOutcome(await operations.search(args), 'No results'),
    { input: SearchSchema },
  ),
  tool(
    'browse',
    'Browse a YouTube Music page by browse id or continuation token.',
    async (args) => fromOutcome(await operations.browse(args), 'No results'),
    { input: BrowseRequestSchema, readOnly: true },
  ),
  tool(
    'lyrics',
    "Get the current track's lyrics from every provider.",
    async ({ videoId }) =>
      fromOutcome(await operations.lyrics(videoId), 'No lyrics available'),
    { input: LyricsQuerySchema, readOnly: true },
  ),
  tool(
    'lyrics_translations',
    "Get the cached translations of the current track's lyrics.",
    async ({ videoId }) =>
      fromOutcome(await operations.lyricsTranslations(videoId), 'No entries'),
    { input: LyricsQuerySchema, readOnly: true },
  ),
  tool(
    'translate_lyrics',
    'Translate the lyrics into a language and cache the result.',
    async (args) =>
      fromOutcome(await operations.translateLyrics(args), 'Success'),
    { input: LyricsTranslationRequestSchema },
  ),

  // Playback
  tool(
    'playing',
    'Check whether playback is running.',
    () => ok({ playing: operations.playing() }),
    { readOnly: true },
  ),
  tool('play', 'Start playback.', () => {
    operations.play();
    return ok();
  }),
  tool('pause', 'Pause playback.', () => {
    operations.pause();
    return ok();
  }),
  tool('toggle_play', 'Toggle between play and pause.', () => {
    operations.togglePlay();
    return ok();
  }),
  tool(
    'playback_speed',
    'Get the playback speed.',
    () => ok({ speed: operations.playbackSpeed() }),
    { readOnly: true },
  ),
  tool(
    'set_playback_speed',
    'Set the playback speed, where 1 is normal.',
    ({ speed }) => {
      operations.setPlaybackSpeed(speed);
      return ok();
    },
    { input: SetPlaybackSpeedSchema },
  ),
  tool(
    'playback_position',
    'Get the playback position in seconds, or a 0..1 fraction.',
    async ({ percentage: asFraction }) =>
      fromOutcome(
        await operations.playbackPosition(asFraction ?? false),
        'No position info',
      ),
    { input: z.object({ percentage }), readOnly: true },
  ),
  tool(
    'seek_to',
    'Seek to a time in seconds.',
    ({ seconds }) => {
      operations.seekTo(seconds);
      return ok();
    },
    { input: SeekSchema },
  ),
  tool(
    'seek_by',
    'Seek forward or backward by a number of seconds.',
    ({ seconds }) => {
      operations.seekBy(seconds);
      return ok();
    },
    { input: SeekSchema },
  ),
  tool(
    'shuffle_state',
    'Check whether shuffle is on.',
    () => ok({ shuffle: operations.shuffleState() }),
    { readOnly: true },
  ),
  tool('shuffle', 'Shuffle the queue.', () => {
    operations.shuffle();
    return ok();
  }),
  tool(
    'set_shuffle',
    'Turn shuffle on or off.',
    ({ enabled }) => {
      operations.setShuffle(enabled);
      return ok();
    },
    { input: SetShuffleSchema },
  ),
  tool(
    'repeat_mode',
    'Get the repeat mode.',
    () => ok({ mode: operations.repeatMode() }),
    { readOnly: true },
  ),
  tool(
    'set_repeat',
    'Set the repeat mode.',
    ({ mode }) => {
      operations.setRepeat(mode);
      return ok();
    },
    { input: SetRepeatSchema },
  ),
  tool('switch_repeat', 'Cycle to the next repeat mode.', () => {
    operations.switchRepeat();
    return ok();
  }),

  // Volume
  tool('volume', 'Get the volume.', () => ok({ volume: operations.volume() }), {
    readOnly: true,
  }),
  tool(
    'set_volume',
    'Set the volume, 0-100.',
    ({ volume }) => {
      operations.setVolume(volume);
      return ok();
    },
    { input: SetVolumeSchema },
  ),
  tool(
    'mute_state',
    'Check whether the player is muted.',
    () => ok({ muted: operations.muteState() }),
    { readOnly: true },
  ),
  tool(
    'set_mute',
    'Mute or unmute the player.',
    ({ muted }) => {
      operations.setMute(muted);
      return ok();
    },
    { input: SetMuteSchema },
  ),
  tool('unmute', 'Unmute the player.', () => {
    operations.setMute(false);
    return ok();
  }),
  tool('toggle_mute', 'Toggle mute.', () => {
    operations.toggleMute();
    return ok();
  }),

  // Rating
  tool(
    'like_state',
    'Get the like state of the current track.',
    () => ok({ state: operations.likeState() }),
    { readOnly: true },
  ),
  tool(
    'set_like_state',
    'Set the like state of the current track.',
    ({ state }) => {
      operations.setLikeState(state);
      return ok();
    },
    { input: SetLikeStateSchema },
  ),
  tool('like', 'Like the current track.', () => {
    operations.like();
    return ok();
  }),
  tool('dislike', 'Dislike the current track.', () => {
    operations.dislike();
    return ok();
  }),
  tool('unlike', 'Clear the like state of the current track.', () => {
    operations.unlike();
    return ok();
  }),

  // Queue
  tool(
    'queue',
    'Get the queue.',
    async ({ raw: includeRaw }) =>
      fromOutcome(await operations.queue(includeRaw ?? false), 'No queue info'),
    { input: z.object({ raw }), readOnly: true },
  ),
  tool(
    'add_to_queue',
    'Add videos or playlists to the queue.',
    ({ videoIds, playlistIds, insertPosition }) => {
      operations.addToQueue(
        videoIds ?? [],
        playlistIds ?? [],
        insertPosition ?? 'INSERT_AFTER_CURRENT_VIDEO',
      );
      return ok();
    },
    { input: AddToQueueSchema },
  ),
  tool(
    'move_in_queue',
    'Move a queue item to another position.',
    ({ index, toIndex }) => {
      operations.moveInQueue(index, toIndex);
      return ok();
    },
    { input: moveInQueue },
  ),
  tool(
    'remove_from_queue',
    'Remove a queue item.',
    ({ index }) => {
      operations.removeFromQueue(index);
      return ok();
    },
    { input: queueIndex },
  ),
  tool(
    'set_queue_index',
    'Jump to a queue position.',
    ({ index }) => {
      operations.setQueueIndex(index);
      return ok();
    },
    { input: SetQueueIndexSchema },
  ),
  tool(
    'autoplay',
    'Get the autoplay entries.',
    async ({ raw: includeRaw, continuation: token }) =>
      fromOutcome(
        await operations.autoplay(includeRaw ?? false, token),
        'No autoplay entries',
      ),
    { input: z.object({ raw, continuation }), readOnly: true },
  ),
  tool('clear_queue', 'Clear the queue.', () => {
    operations.clearQueue();
    return ok();
  }),

  // Config
  tool('config', 'Get the app config.', () => ok(operations.getConfig()), {
    readOnly: true,
  }),
  tool(
    'patch_config',
    'Deep-merge a partial config into the app config.',
    (patch) => {
      operations.patchConfig(patch);
      return ok();
    },
    { input: ConfigSchema },
  ),
  tool(
    'app_meta',
    'Get app version, platform and hardware info.',
    async () => ok(await operations.appMeta()),
    { readOnly: true },
  ),
  tool(
    'feature_flags',
    'Get the feature flags this app sets.',
    async () => ok({ flags: await operations.featureFlags() }),
    { readOnly: true },
  ),
  tool(
    'patch_feature_flags',
    'Set feature flag overrides.',
    async (patch) => {
      await operations.patchFeatureFlags(patch);
      return ok();
    },
    { input: FeatureFlagOverridesSchema },
  ),
  tool(
    'delete_feature_flags',
    'Remove feature flag overrides.',
    async ({ flags }) => {
      await operations.deleteFeatureFlags(flags);
      return ok();
    },
    { input: FeatureFlagDeleteSchema },
  ),
];

export type SongController = {
  previous: () => void;
  next: () => void;
  play: () => void;
  pause: () => void;
  playPause: () => void;
  like: () => void;
  dislike: () => void;
  seekTo: (seconds: number) => void;
  goBack: (seconds: number) => void;
  goForward: (seconds: number) => void;
  setVolume: (volume: number) => void;
  switchRepeat: (n?: number) => void;
  shuffle: () => void;
  muteUnmute?: () => void;
  addSongToQueue?: (videoId: string, queueInsertPosition: string) => void;
  moveSongInQueue?: (fromIndex: number, toIndex: number) => void;
  removeSongFromQueue?: (index: number) => void;
  setQueueIndex?: (index: number) => void;
  clearQueue?: () => void;
};

export type DefaultOperationsDeps = {
  playVideo?: (videoId: string) => void;
  downloadVideo?: (videoId: string) => Promise<Outcome<unknown>>;
  search?: (
    query: string,
    params?: string,
    continuation?: string,
  ) => Promise<unknown>;
  browse?: (
    browseId?: string,
    continuation?: string,
    raw?: boolean,
  ) => Promise<unknown>;
  fetchLyrics?: (song: SongInfo) => Promise<Outcome<unknown>>;
  isPluginEnabled?: (pluginId: string) => boolean | Promise<boolean>;
  getPlaybackSpeed?: () => number;
  setPlaybackSpeed?: (speed: number) => void;
  getShuffleState?: () => boolean;
  getLikeState?: () => string;
  setLikeState?: (state: 'LIKE' | 'DISLIKE' | 'INDIFFERENT') => void;
  getQueue?: () => Promise<
    | {
        items?: Array<Record<string, unknown>>;
        autoPlaying?: boolean;
        continuation?: string;
      }
    | undefined
  >;
  patchConfig?: (patch: Record<string, unknown>) => void;
  getAppMeta?: () => Promise<Record<string, unknown>>;
  getFeatureFlags?: () => Promise<Record<string, unknown>>;
  setFeatureFlags?: (patch: Record<string, unknown>) => Promise<void>;
  deleteFeatureFlags?: (flags: string[]) => Promise<void>;
};

const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SENSITIVE_KEY_RE =
  /^(?:secret|token|apikey|api_key|password|accessToken|sessionKey)$/i;
const REPEAT_ORDER = ['NONE', 'ALL', 'ONE'] as const;

const stripSensitive = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(stripSensitive);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      if (SENSITIVE_KEY_RE.test(k) && typeof v === 'string' && v.length > 0) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = stripSensitive(v);
      }
    }
    return out;
  }
  return value;
};

const sanitizeConfigPatch = (
  value: Record<string, unknown>,
  path: string[] = [],
): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (DANGEROUS_KEYS.has(key)) continue;
    const fullPath = [...path, key].join('.');
    if (
      fullPath === 'plugins.api-server.secret' ||
      fullPath === 'plugins.api-server.authorizedClients' ||
      fullPath === 'plugins.api-server.authStrategy'
    ) {
      continue;
    }
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      out[key] = sanitizeConfigPatch(entry as Record<string, unknown>, [
        ...path,
        key,
      ]);
    } else {
      out[key] = entry;
    }
  }
  return out;
};

const summarizeQueueItem = (item: Record<string, unknown>) => {
  const wrapper = item.playlistPanelVideoWrapperRenderer as
    | {
        primaryRenderer?: {
          playlistPanelVideoRenderer?: Record<string, unknown>;
        };
      }
    | undefined;
  const renderer = (item.playlistPanelVideoRenderer ??
    wrapper?.primaryRenderer?.playlistPanelVideoRenderer) as
    | Record<string, unknown>
    | undefined;
  if (!renderer) return null;

  const titleRuns = (
    renderer.title as { runs?: { text?: string }[] } | undefined
  )?.runs;
  const bylineRuns = (
    renderer.shortBylineText as { runs?: { text?: string }[] } | undefined
  )?.runs;
  const lengthText = (
    renderer.lengthText as { runs?: { text?: string }[] } | undefined
  )?.runs;

  return {
    videoId: renderer.videoId,
    title: titleRuns?.map((r) => r.text ?? '').join(''),
    artist: bylineRuns?.[0]?.text,
    duration: lengthText?.[0]?.text,
    selected: Boolean(renderer.selected),
  };
};

/** Creates live operations wired to player controls, IPC, and config state. */
export const createDefaultOperations = (
  controller: SongController,
  getConfig: () => unknown,
  getSongInfo: () => SongInfo | undefined,
  getCurrentRepeatMode: () => RepeatMode | undefined,
  getVolumeState: () => VolumeState | undefined,
  deps: DefaultOperationsDeps = {},
): Operations => {
  let localPlaybackSpeed = 1;
  let localLikeState = 'INDIFFERENT';
  const localFeatureFlags = new Map<string, unknown>();
  const lyricsTranslationCache = new Map<
    string,
    Array<{ language: string; translatedAt: string; lyrics: unknown }>
  >();

  const checkPluginEnabled = async (pluginId: string): Promise<boolean> => {
    if (deps.isPluginEnabled) {
      return Boolean(await deps.isPluginEnabled(pluginId));
    }
    const cfg = getConfig() as
      | { plugins?: Record<string, { enabled?: boolean }> }
      | undefined;
    return Boolean(cfg?.plugins?.[pluginId]?.enabled);
  };

  return {
    video: () => {
      const info = getSongInfo();
      if (!info) {
        return Promise.resolve({
          ok: false,
          status: 404,
          error: 'No track is playing.',
        });
      }
      const copy = { ...info };
      delete copy.image;
      return Promise.resolve({ ok: true, value: copy });
    },
    nextVideo: () => controller.next(),
    previousVideo: () => controller.previous(),
    playVideo: (videoId) => {
      if (!YOUTUBE_VIDEO_ID_RE.test(videoId)) {
        throw new Error('Invalid YouTube video ID.');
      }
      if (deps.playVideo) {
        deps.playVideo(videoId);
      } else {
        controller.addSongToQueue?.(videoId, 'INSERT_AFTER_CURRENT_VIDEO');
        controller.next();
      }
    },
    downloadVideo: async (videoId) => {
      if (!(await checkPluginEnabled('downloader'))) {
        return {
          ok: false,
          status: 404,
          error: 'The downloader plugin is disabled.',
        };
      }
      const targetId = videoId ?? getSongInfo()?.videoId;
      if (!targetId || !YOUTUBE_VIDEO_ID_RE.test(targetId)) {
        return {
          ok: false,
          status: 400,
          error: 'No valid YouTube video ID provided or currently playing.',
        };
      }
      if (!deps.downloadVideo) {
        return {
          ok: false,
          status: 501,
          error: 'Downloader backend bridge is unavailable.',
        };
      }
      return deps.downloadVideo(targetId);
    },
    search: async (args) => {
      if (!deps.search) {
        return {
          ok: false,
          status: 501,
          error: 'Search backend bridge is unavailable.',
        };
      }
      const parsed = SearchSchema.safeParse(args);
      if (!parsed.success) {
        return { ok: false, status: 400, error: parsed.error.message };
      }
      const result = await deps.search(
        parsed.data.query,
        parsed.data.params,
        parsed.data.continuation,
      );
      if (result === undefined) {
        return {
          ok: false,
          status: 504,
          error: 'Search request timed out or player is not ready.',
        };
      }
      return { ok: true, value: result };
    },
    browse: async (args) => {
      if (!deps.browse) {
        return {
          ok: false,
          status: 501,
          error: 'Browse backend bridge is unavailable.',
        };
      }
      const parsed = BrowseRequestSchema.safeParse(args);
      if (!parsed.success) {
        return { ok: false, status: 400, error: parsed.error.message };
      }
      const result = await deps.browse(
        parsed.data.browseId,
        parsed.data.continuation,
        parsed.data.raw,
      );
      if (result === undefined) {
        return {
          ok: false,
          status: 504,
          error: 'Browse request timed out or player is not ready.',
        };
      }
      return { ok: true, value: result };
    },
    lyrics: async (videoId) => {
      if (!(await checkPluginEnabled('synced-lyrics'))) {
        return {
          ok: false,
          status: 404,
          error: 'The synced-lyrics plugin is disabled.',
        };
      }
      const info = getSongInfo();
      if (!info) {
        return { ok: false, status: 404, error: 'No track is playing.' };
      }
      if (videoId && videoId !== info.videoId) {
        return {
          ok: false,
          status: 400,
          error:
            'Lyrics lookup is currently supported for the active track only.',
        };
      }
      if (!deps.fetchLyrics) {
        return {
          ok: false,
          status: 501,
          error: 'Lyrics fetch bridge is unavailable.',
        };
      }
      return deps.fetchLyrics(info);
    },
    lyricsTranslations: async (videoId) => {
      if (!(await checkPluginEnabled('synced-lyrics'))) {
        return {
          ok: false,
          status: 404,
          error: 'The synced-lyrics plugin is disabled.',
        };
      }
      const targetId = videoId ?? getSongInfo()?.videoId;
      if (!targetId) {
        return { ok: false, status: 404, error: 'No track is playing.' };
      }
      return { ok: true, value: lyricsTranslationCache.get(targetId) ?? [] };
    },
    translateLyrics: async (args) => {
      if (!(await checkPluginEnabled('synced-lyrics'))) {
        return {
          ok: false,
          status: 404,
          error: 'The synced-lyrics plugin is disabled.',
        };
      }
      const parsed = LyricsTranslationRequestSchema.safeParse(args);
      if (!parsed.success) {
        return { ok: false, status: 400, error: parsed.error.message };
      }
      return {
        ok: false,
        status: 501,
        error:
          'Automated lyrics translation backend is not configured in this build.',
      };
    },
    playing: () => !(getSongInfo()?.isPaused ?? true),
    play: () => controller.play(),
    pause: () => controller.pause(),
    togglePlay: () => controller.playPause(),
    playbackSpeed: () => deps.getPlaybackSpeed?.() ?? localPlaybackSpeed,
    setPlaybackSpeed: (speed) => {
      const clamped = Math.min(2, Math.max(0.25, speed));
      localPlaybackSpeed = clamped;
      deps.setPlaybackSpeed?.(clamped);
    },
    playbackPosition: (percentage) => {
      const info = getSongInfo();
      if (!info) {
        return Promise.resolve({
          ok: false,
          status: 404,
          error: 'No track is playing.',
        });
      }
      const position = info.elapsedSeconds ?? 0;
      const duration = info.songDuration ?? 0;
      const fraction =
        duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0;
      return Promise.resolve({
        ok: true,
        value: {
          position,
          duration,
          percentage: percentage ? fraction : undefined,
        },
      });
    },
    seekTo: (seconds) => controller.seekTo(Math.max(0, seconds)),
    seekBy: (seconds) => {
      if (seconds < 0) {
        controller.goBack(Math.abs(seconds));
      } else {
        controller.goForward(seconds);
      }
    },
    shuffleState: () => deps.getShuffleState?.() ?? false,
    shuffle: () => controller.shuffle(),
    setShuffle: (enabled) => {
      const current = deps.getShuffleState?.();
      if (current === undefined || current !== enabled) {
        controller.shuffle();
      }
    },
    repeatMode: () => String(getCurrentRepeatMode() ?? 'NONE'),
    setRepeat: (mode) => {
      const targetIndex = REPEAT_ORDER.indexOf(
        mode as (typeof REPEAT_ORDER)[number],
      );
      if (targetIndex === -1) return;
      const currentMode = getCurrentRepeatMode() ?? 'NONE';
      const currentIndex = REPEAT_ORDER.indexOf(currentMode);
      const steps =
        (targetIndex - (currentIndex === -1 ? 0 : currentIndex) + 3) % 3;
      if (steps > 0) {
        controller.switchRepeat(steps);
      }
    },
    switchRepeat: () => controller.switchRepeat(1),
    volume: () => getVolumeState()?.state ?? 50,
    setVolume: (v) => controller.setVolume(Math.min(100, Math.max(0, v))),
    muteState: () => getVolumeState()?.isMuted ?? false,
    setMute: (muted) => {
      const current = getVolumeState()?.isMuted;
      if (current === undefined || current !== muted) {
        controller.muteUnmute?.();
      }
    },
    toggleMute: () => {
      controller.muteUnmute?.();
    },
    likeState: () => deps.getLikeState?.() ?? localLikeState,
    setLikeState: (state) => {
      if (state !== 'LIKE' && state !== 'DISLIKE' && state !== 'INDIFFERENT') {
        return;
      }
      localLikeState = state;
      if (deps.setLikeState) {
        deps.setLikeState(state);
      } else if (state === 'LIKE') {
        controller.like();
      } else if (state === 'DISLIKE') {
        controller.dislike();
      }
    },
    like: () => {
      localLikeState = 'LIKE';
      controller.like();
    },
    dislike: () => {
      localLikeState = 'DISLIKE';
      controller.dislike();
    },
    unlike: () => {
      localLikeState = 'INDIFFERENT';
      deps.setLikeState?.('INDIFFERENT');
    },
    queue: async (includeRaw) => {
      if (!deps.getQueue) {
        return {
          ok: false,
          status: 501,
          error: 'Queue backend bridge is unavailable.',
        };
      }
      const q = await deps.getQueue();
      if (!q) {
        return {
          ok: false,
          status: 504,
          error: 'Queue request timed out or player is not ready.',
        };
      }
      const items = Array.isArray(q.items) ? q.items : [];
      return {
        ok: true,
        value: includeRaw
          ? q
          : {
              items: items
                .map((item) => summarizeQueueItem(item))
                .filter(Boolean),
              autoPlaying: Boolean(q.autoPlaying),
              continuation: q.continuation,
            },
      };
    },
    addToQueue: (videoIds = [], _playlistIds = [], insertPosition) => {
      const position = insertPosition ?? 'INSERT_AFTER_CURRENT_VIDEO';
      for (const id of videoIds) {
        if (YOUTUBE_VIDEO_ID_RE.test(id)) {
          controller.addSongToQueue?.(id, position);
        }
      }
    },
    moveInQueue: (index, toIndex) => {
      controller.moveSongInQueue?.(index, toIndex);
    },
    removeFromQueue: (index) => {
      controller.removeSongFromQueue?.(index);
    },
    setQueueIndex: (index) => {
      controller.setQueueIndex?.(index);
    },
    autoplay: async (includeRaw, continuation) => {
      if (!deps.getQueue) {
        return {
          ok: false,
          status: 501,
          error: 'Queue backend bridge is unavailable.',
        };
      }
      const q = await deps.getQueue();
      if (!q) {
        return {
          ok: false,
          status: 504,
          error: 'Autoplay request timed out or player is not ready.',
        };
      }
      const items = Array.isArray(q.items) ? q.items : [];
      return {
        ok: true,
        value: {
          autoPlaying: Boolean(q.autoPlaying),
          continuation: continuation ?? q.continuation,
          items: includeRaw
            ? items
            : items.map((item) => summarizeQueueItem(item)).filter(Boolean),
        },
      };
    },
    clearQueue: () => {
      controller.clearQueue?.();
    },
    getConfig: () => stripSensitive(getConfig()),
    patchConfig: (patch) => {
      const sanitized = sanitizeConfigPatch(patch);
      if (Object.keys(sanitized).length === 0) return;
      deps.patchConfig?.(sanitized);
    },
    appMeta: async () => {
      if (deps.getAppMeta) {
        return deps.getAppMeta();
      }
      return {
        name: 'pear-desktop',
        platform: process.platform,
        arch: process.arch,
        node: process.versions.node,
      };
    },
    featureFlags: async () => {
      if (deps.getFeatureFlags) {
        return deps.getFeatureFlags();
      }
      return Object.fromEntries(localFeatureFlags.entries());
    },
    patchFeatureFlags: async (patch) => {
      const sanitized = sanitizeConfigPatch(patch);
      if (deps.setFeatureFlags) {
        await deps.setFeatureFlags(sanitized);
        return;
      }
      for (const [k, v] of Object.entries(sanitized)) {
        localFeatureFlags.set(k, v);
      }
    },
    deleteFeatureFlags: async (flags) => {
      if (deps.deleteFeatureFlags) {
        await deps.deleteFeatureFlags(flags);
        return;
      }
      for (const flag of flags) {
        localFeatureFlags.delete(flag);
      }
    },
  };
};
