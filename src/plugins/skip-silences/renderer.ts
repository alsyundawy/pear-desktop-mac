import type { SkipSilencesPluginConfig } from './index';
import type { RendererContext } from '@/types/contexts';

let config: SkipSilencesPluginConfig;

let isSilent = false;
let hasAudioStarted = false;

const smoothing = 0.1;
const threshold = -100; // DB (-100 = absolute silence, 0 = loudest)
const POLL_INTERVAL_MS = 50;
const historyLength = 10;
const speakingHistory = Array.from({ length: historyLength }).fill(
  0,
) as number[];

let activeTimer: NodeJS.Timeout | undefined;
let activeAnalyser: AnalyserNode | undefined;
let activeSource: AudioNode | undefined;
let activeVideo: HTMLVideoElement | null = null;
let playOrSeekHandler: (() => void) | undefined;

const cleanupActiveInstance = () => {
  if (activeTimer) {
    clearTimeout(activeTimer);
    activeTimer = undefined;
  }
  if (activeSource && activeAnalyser) {
    try {
      activeSource.disconnect(activeAnalyser);
    } catch {
      // Already disconnected
    }
  }
  if (activeVideo && playOrSeekHandler) {
    activeVideo.removeEventListener('play', playOrSeekHandler);
    activeVideo.removeEventListener('seeked', playOrSeekHandler);
  }
  activeAnalyser = undefined;
  activeSource = undefined;
  activeVideo = null;
  playOrSeekHandler = undefined;
};

const getMaxVolume = (
  analyser: AnalyserNode,
  fftBins: Float32Array<ArrayBuffer>,
) => {
  let maxVolume = Number.NEGATIVE_INFINITY;
  analyser.getFloatFrequencyData(fftBins);

  for (let i = 4, ii = fftBins.length; i < ii; i++) {
    if (fftBins[i] > maxVolume && fftBins[i] < 0) {
      maxVolume = fftBins[i];
    }
  }

  return maxVolume;
};

const audioCanPlayListener = (e: CustomEvent<Compressor>) => {
  cleanupActiveInstance();

  const video = document.querySelector('video');
  const { audioContext } = e.detail;
  const sourceNode = e.detail.audioSource;

  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = smoothing;
  const fftBins = new Float32Array(analyser.frequencyBinCount);

  sourceNode.connect(analyser);

  activeAnalyser = analyser;
  activeSource = sourceNode;
  activeVideo = video;
  speakingHistory.fill(0);

  const skipSilence = () => {
    if (config.onlySkipBeginning && hasAudioStarted) {
      return;
    }

    if (isSilent && video && !video.paused) {
      video.currentTime += 0.2; // In s
    }
  };

  const looper = () => {
    activeTimer = setTimeout(() => {
      if (activeAnalyser !== analyser) return;

      if (!video || video.paused || video.ended) {
        looper();
        return;
      }

      const currentVolume = getMaxVolume(analyser, fftBins);

      let history = 0;
      if (currentVolume > threshold && isSilent) {
        for (
          let i = speakingHistory.length - 3;
          i < speakingHistory.length;
          i++
        ) {
          history += speakingHistory[i];
        }

        if (history >= 2) {
          isSilent = false;
          hasAudioStarted = true;
        }
      } else if (currentVolume < threshold && !isSilent) {
        for (const element of speakingHistory) {
          history += element;
        }

        if (
          history === 0 &&
          !(video.seeking || video.muted || video.volume === 0)
        ) {
          isSilent = true;
          skipSilence();
        }
      }

      speakingHistory.shift();
      speakingHistory.push(Number(currentVolume > threshold));

      looper();
    }, POLL_INTERVAL_MS);
  };

  looper();

  playOrSeekHandler = () => {
    hasAudioStarted = false;
    skipSilence();
  };

  video?.addEventListener('play', playOrSeekHandler);
  video?.addEventListener('seeked', playOrSeekHandler);
};

export const onRendererLoad = async ({
  getConfig,
}: RendererContext<SkipSilencesPluginConfig>) => {
  config = await getConfig();

  document.addEventListener('peard:audio-can-play', audioCanPlayListener, {
    passive: true,
  });
};

export const onRendererUnload = () => {
  document.removeEventListener('peard:audio-can-play', audioCanPlayListener);
  cleanupActiveInstance();
};
