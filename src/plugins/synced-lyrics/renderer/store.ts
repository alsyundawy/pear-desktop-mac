import { createMemo, runWithOwner } from 'solid-js';
import { createStore } from 'solid-js/store';

import { getSongInfo } from '@/providers/song-info-front';

import { reactiveOwner } from './reactive-root';

import {
  type ProviderName,
  providerNames,
  type ProviderState,
} from '../providers';
import { providers } from '../providers/renderer';

import type { LyricProvider } from '../types';
import type { SongInfo } from '@/providers/song-info';

type LyricsStore = {
  provider: ProviderName;
  current: ProviderState;
  lyrics: Record<ProviderName, ProviderState>;
};

const initialData = () =>
  providerNames.reduce(
    (acc, name) => {
      acc[name] = { state: 'fetching', data: null, error: null };
      return acc;
    },
    {} as LyricsStore['lyrics'],
  );

export const [lyricsStore, setLyricsStore] = createStore<LyricsStore>({
  provider: providerNames[0],
  lyrics: initialData(),
  get current(): ProviderState {
    return this.lyrics[this.provider];
  },
});

const _currentLyrics = runWithOwner(reactiveOwner, () => {
  const memo = createMemo(() => {
    const provider = lyricsStore.provider;
    return lyricsStore.lyrics[provider];
  });
  return memo;
});
export const currentLyrics = _currentLyrics!;

type SearchCacheData = Record<ProviderName, ProviderState>;
interface SearchCache {
  state: 'loading' | 'done';
  data: SearchCacheData;
}

const MAX_SEARCH_CACHE_SIZE = 50;
const LOADING_RETRY_MS = 150;
const MAX_LOADING_RETRIES = 40;

const cloneSearchData = (data: SearchCacheData): SearchCacheData => {
  const cloned = {} as SearchCacheData;
  for (const name of providerNames) {
    const entry = data[name];
    cloned[name] = {
      state: entry.state,
      data: entry.data ? { ...entry.data } : null,
      error: entry.error,
    };
  }
  return cloned;
};

const setSearchCache = (videoId: string, cache: SearchCache) => {
  if (searchCache.has(videoId)) {
    searchCache.delete(videoId);
  }
  searchCache.set(videoId, cache);
  while (searchCache.size > MAX_SEARCH_CACHE_SIZE) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey === undefined) break;
    searchCache.delete(oldestKey);
  }
};

// Note: localStorage could be used for caching in future iterations.
const searchCache = new Map<string, SearchCache>();
export const fetchLyrics = (info: SongInfo, attempt = 0) => {
  if (searchCache.has(info.videoId)) {
    const cache = searchCache.get(info.videoId)!;

    if (cache.state === 'loading') {
      if (attempt < MAX_LOADING_RETRIES) {
        setTimeout(() => {
          fetchLyrics(info, attempt + 1);
        }, LOADING_RETRY_MS);
      }
      return;
    }

    setSearchCache(info.videoId, cache);
    if (getSongInfo().videoId === info.videoId) {
      setLyricsStore('lyrics', () => cloneSearchData(cache.data));
    }

    return;
  }

  const cache: SearchCache = {
    state: 'loading',
    data: initialData(),
  };

  setSearchCache(info.videoId, cache);
  if (getSongInfo().videoId === info.videoId) {
    setLyricsStore('lyrics', () => cloneSearchData(cache.data));
  }

  const tasks: Promise<void>[] = [];

  // prettier-ignore
  for (
    const [providerName, provider] of Object.entries(providers) as [
    ProviderName,
    LyricProvider,
  ][]
    ) {
    const pCache = cache.data[providerName];

    tasks.push(
      provider
        .search(info)
        .then((res) => {
          pCache.state = 'done';
          pCache.data = res;

          if (getSongInfo().videoId === info.videoId) {
            setLyricsStore('lyrics', (old) => {
              return {
                ...old,
                [providerName]: {
                  state: 'done',
                  data: res ? { ...res } : null,
                  error: null,
                },
              };
            });
          }
        })
        .catch((error: Error) => {
          pCache.state = 'error';
          pCache.error = error;

          console.error(error);

          if (getSongInfo().videoId === info.videoId) {
            setLyricsStore('lyrics', (old) => {
              return {
                ...old,
                [providerName]: { state: 'error', error, data: null },
              };
            });
          }
        }),
    );
  }

  void Promise.allSettled(tasks).then(() => {
    cache.state = 'done';
    setSearchCache(info.videoId, cache);
  });
};

export const retrySearch = (provider: ProviderName, info: SongInfo) => {
  setLyricsStore('lyrics', (old) => {
    const pCache = {
      state: 'fetching',
      data: null,
      error: null,
    };

    return {
      ...old,
      [provider]: pCache,
    };
  });

  const targetProvider = (
    providers as Record<string, LyricProvider | undefined>
  )[provider];
  if (!targetProvider) return;

  targetProvider
    .search(info)
    .then((res) => {
      setLyricsStore('lyrics', (old) => {
        return {
          ...old,
          [provider]: { state: 'done', data: res, error: null },
        };
      });
    })
    .catch((error: unknown) => {
      setLyricsStore('lyrics', (old) => {
        return {
          ...old,
          [provider]: {
            state: 'error',
            data: null,
            error: error instanceof Error ? error : new Error(String(error)),
          },
        };
      });
    });
};
