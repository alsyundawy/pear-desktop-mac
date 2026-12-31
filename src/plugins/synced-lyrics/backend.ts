import { net } from 'electron';

import { createBackend } from '@/utils';

const ALLOWED_LYRICS_HOSTS = new Set([
  'lrclib.net',
  'api-lyrics.simpmusic.org',
  'lrchub.coreone.work',
  'apic-desktop.musixmatch.com',
  'www.musixmatch.com',
  'music.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com',
  'ytmbrowseproxy.zvz.be',
  'genius.com',
  'www.megalobiz.com',
]);

const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const ALLOWED_METHODS = new Set(['GET', 'POST', 'HEAD']);

const isAllowedLyricsUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' && ALLOWED_LYRICS_HOSTS.has(parsed.hostname)
    );
  } catch {
    return false;
  }
};

const handlers = {
  // Note: Only used for Forbidden headers (User-Agent, Cookie, etc.) on allowlisted lyrics hosts.
  async fetch(
    url: string,
    init?: RequestInit,
  ): Promise<[number, string, Record<string, string>]> {
    if (typeof url !== 'string' || !isAllowedLyricsUrl(url)) {
      return [403, 'Disallowed lyrics provider URL', {}];
    }

    const method = (init?.method ?? 'GET').toUpperCase();
    if (!ALLOWED_METHODS.has(method)) {
      return [405, 'Disallowed HTTP method', {}];
    }

    const res = await net.fetch(url, {
      ...init,
      method,
      signal: init?.signal ?? AbortSignal.timeout(12_000),
    });

    const contentLength = Number(res.headers.get('content-length') ?? 0);
    if (contentLength > MAX_RESPONSE_BYTES) {
      return [502, 'Lyrics response too large', {}];
    }

    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > MAX_RESPONSE_BYTES) {
      return [502, 'Lyrics response too large', {}];
    }

    return [res.status, text, Object.fromEntries(res.headers.entries())];
  },
};

export const backend = createBackend({
  start(ctx) {
    ctx.ipc.handle('synced-lyrics:fetch', (url: string, init: RequestInit) =>
      handlers.fetch(url, init),
    );
  },
  stop(ctx) {
    ctx.ipc.removeHandler('synced-lyrics:fetch');
  },
});
