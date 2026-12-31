/**
 * The MCP tool table's wiring: every tool is named for the operation it calls,
 * and its handler passes the validated arguments and maps the outcome.
 */
import { expect, test } from '@playwright/test';

import {
  createDefaultOperations,
  createMcpTools,
  type Operations,
  type Outcome,
  type SongController,
} from '@/plugins/api-server/backend/mcp-tools';
import type { SongInfo } from '@/providers/song-info';

const createFakeOperations = () => {
  const calls: { name: string; args: unknown[] }[] = [];

  const record = (name: string, result?: unknown) => {
    return (...args: unknown[]) => {
      calls.push({ name, args });
      return result;
    };
  };

  return {
    calls,
    operations: {
      play: record('play'),
      nextVideo: record('nextVideo'),
      previousVideo: record('previousVideo'),
      setPlaybackSpeed: record('setPlaybackSpeed'),
      moveInQueue: record('moveInQueue'),
      playing: () => true,
      volume: () => 40,
      downloadVideo: record(
        'downloadVideo',
        Promise.resolve<Outcome>({ ok: true, value: undefined }),
      ),
      lyrics: record(
        'lyrics',
        Promise.resolve<Outcome>({
          ok: false,
          status: 404,
          error: 'The synced-lyrics plugin is disabled.',
        }),
      ),
    } as unknown as Operations,
  };
};

const tool = (name: string) => {
  const { calls, operations } = createFakeOperations();
  const found = createMcpTools(operations).find((it) => it.name === name);
  if (!found) throw new Error(`no tool named ${name}`);

  return { calls, run: found.run };
};

test('every tool has a unique snake-case name and a description', () => {
  const { operations } = createFakeOperations();
  const tools = createMcpTools(operations);
  const names = tools.map(({ name }) => name);

  expect(new Set(names).size).toBe(names.length);
  expect(names.length).toBe(49);
  for (const { name, description } of tools) {
    expect(name).toMatch(/^[a-z][a-z0-9_]*$/);
    expect(description.length).toBeGreaterThan(0);
  }
});

test('query-like tools take real booleans, not query strings', () => {
  const { operations } = createFakeOperations();
  const tools = createMcpTools(operations);
  const inputOf = (name: string) => tools.find((it) => it.name === name)?.input;

  expect(inputOf('queue')?.safeParse({ raw: true }).success).toBe(true);
  expect(
    inputOf('playback_position')?.safeParse({ percentage: true }).success,
  ).toBe(true);
  expect(inputOf('autoplay')?.safeParse({ raw: true }).success).toBe(true);
  expect(inputOf('queue')?.safeParse({ raw: 'true' }).success).toBe(false);
});

test('getters are marked read-only, commands are not', () => {
  const { operations } = createFakeOperations();
  const tools = createMcpTools(operations);
  const readOnly = (name: string) =>
    tools.find((it) => it.name === name)?.readOnly;

  expect(readOnly('playing')).toBe(true);
  expect(readOnly('play')).toBeUndefined();
});

test('a command tool calls its operation', async () => {
  const { calls, run } = tool('play');

  await run({});

  expect(calls).toEqual([{ name: 'play', args: [] }]);
});

test('a tool passes its arguments through to the operation', async () => {
  const { calls, run } = tool('move_in_queue');

  await run({ index: 2, toIndex: 9 });

  expect(calls).toEqual([{ name: 'moveInQueue', args: [2, 9] }]);
});

test('a getter tool answers with the operation value', async () => {
  const { run } = tool('volume');

  expect(await run({})).toEqual({
    content: [{ type: 'text', text: JSON.stringify({ volume: 40 }) }],
  });
});

test('an operation failure becomes a tool error with its message', async () => {
  const { run } = tool('lyrics');

  expect(await run({})).toEqual({
    isError: true,
    content: [{ type: 'text', text: 'The synced-lyrics plugin is disabled.' }],
  });
});

test('a successful command answers "Success"', async () => {
  const { run } = tool('download_video');

  expect(await run({ videoId: 'abc' })).toEqual({
    content: [{ type: 'text', text: 'Success' }],
  });
});

test('createDefaultOperations wires real playback, position, seek, repeat, mute, config, and validation', async () => {
  const calls: { name: string; args: unknown[] }[] = [];
  const controller: SongController = {
    previous: () => calls.push({ name: 'previous', args: [] }),
    next: () => calls.push({ name: 'next', args: [] }),
    play: () => calls.push({ name: 'play', args: [] }),
    pause: () => calls.push({ name: 'pause', args: [] }),
    playPause: () => calls.push({ name: 'playPause', args: [] }),
    like: () => calls.push({ name: 'like', args: [] }),
    dislike: () => calls.push({ name: 'dislike', args: [] }),
    seekTo: (s) => calls.push({ name: 'seekTo', args: [s] }),
    goBack: (s) => calls.push({ name: 'goBack', args: [s] }),
    goForward: (s) => calls.push({ name: 'goForward', args: [s] }),
    setVolume: (v) => calls.push({ name: 'setVolume', args: [v] }),
    switchRepeat: (n) => calls.push({ name: 'switchRepeat', args: [n] }),
    shuffle: () => calls.push({ name: 'shuffle', args: [] }),
    muteUnmute: () => calls.push({ name: 'muteUnmute', args: [] }),
    addSongToQueue: (id, pos) =>
      calls.push({ name: 'addSongToQueue', args: [id, pos] }),
    moveSongInQueue: (from, to) =>
      calls.push({ name: 'moveSongInQueue', args: [from, to] }),
    removeSongFromQueue: (i) =>
      calls.push({ name: 'removeSongFromQueue', args: [i] }),
    setQueueIndex: (i) => calls.push({ name: 'setQueueIndex', args: [i] }),
    clearQueue: () => calls.push({ name: 'clearQueue', args: [] }),
  };

  let patched: Record<string, unknown> | undefined;
  let speed = 1;
  const song: SongInfo = {
    title: 'Track',
    artist: 'Artist',
    views: 100,
    songDuration: 200,
    elapsedSeconds: 50,
    isPaused: false,
    videoId: 'dQw4w9WgXcQ',
    mediaType: 'AUDIO' as SongInfo['mediaType'],
  };

  const ops = createDefaultOperations(
    controller,
    () => ({
      options: { tray: true },
      plugins: {
        'api-server': { enabled: true, secret: 'top-secret-value' },
        'downloader': { enabled: false },
        'synced-lyrics': { enabled: false },
      },
    }),
    () => song,
    () => 'NONE',
    () => ({ state: 60, isMuted: false }),
    {
      getPlaybackSpeed: () => speed,
      setPlaybackSpeed: (s) => {
        speed = s;
      },
      getShuffleState: () => false,
      patchConfig: (p) => {
        patched = p;
      },
    },
  );

  // Real playback position fraction
  expect(await ops.playbackPosition(true)).toEqual({
    ok: true,
    value: { position: 50, duration: 200, percentage: 0.25 },
  });

  // Negative seekBy delegates to goBack
  ops.seekBy(-15);
  expect(calls.at(-1)).toEqual({ name: 'goBack', args: [15] });

  // Repeat transition NONE -> ONE requires 2 clicks
  ops.setRepeat('ONE');
  expect(calls.at(-1)).toEqual({ name: 'switchRepeat', args: [2] });

  // Mute already false -> no-op; mute true -> toggles once
  ops.setMute(false);
  expect(calls.filter((c) => c.name === 'muteUnmute').length).toBe(0);
  ops.setMute(true);
  expect(calls.filter((c) => c.name === 'muteUnmute').length).toBe(1);

  // Speed clamped
  ops.setPlaybackSpeed(5);
  expect(ops.playbackSpeed()).toBe(2);

  // Disabled plugins fail honestly with 404
  expect(await ops.downloadVideo()).toEqual({
    ok: false,
    status: 404,
    error: 'The downloader plugin is disabled.',
  });
  expect(await ops.lyrics()).toEqual({
    ok: false,
    status: 404,
    error: 'The synced-lyrics plugin is disabled.',
  });

  // Invalid videoId rejected
  expect(() => ops.playVideo('bad')).toThrow('Invalid YouTube video ID.');

  // Secret redaction in getConfig
  const cfg = ops.getConfig() as {
    plugins: { 'api-server': { secret: string } };
  };
  expect(cfg.plugins['api-server'].secret).toBe('[REDACTED]');

  // Prototype-pollution and auth secret mutation blocked
  const maliciousPatch = JSON.parse(
    '{"__proto__":{"polluted":true},"options":{"tray":false},"plugins":{"api-server":{"secret":"hacked"}}}',
  ) as Record<string, unknown>;
  ops.patchConfig(maliciousPatch);
  expect(patched).toEqual({ options: { tray: false }, plugins: { 'api-server': {} } });
});
