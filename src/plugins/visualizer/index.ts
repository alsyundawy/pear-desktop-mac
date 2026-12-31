import emptyStyle from './empty-player.css?inline';
import { createPlugin } from '@/utils';
import { type Visualizer } from './visualizers/visualizer';
import {
  ButterchurnVisualizer as butterchurn,
  VudioVisualizer as vudio,
  WaveVisualizer as wave,
} from './visualizers';
import { t } from '@/i18n';

type WaveColor = {
  gradient: string[];
  rotate?: number;
};

export type VisualizerPluginConfig = {
  enabled: boolean;
  type: 'butterchurn' | 'vudio' | 'wave';
  butterchurn: {
    preset: string;
    blendTimeInSeconds: number;
  };
  vudio: {
    effect: 'waveform' | 'circlewave' | 'circlebar' | 'lighting';
    accuracy: number;
    lighting: {
      maxHeight: number;
      maxSize: number;
      lineWidth: number;
      color: string;
      shadowBlur: number;
      shadowColor: string;
      fadeSide: boolean;
      prettify: boolean;
      horizontalAlign: string;
      verticalAlign: string;
      dottify: boolean;
    };
  };
  wave: {
    animations: {
      type: string;
      config: {
        bottom?: boolean;
        top?: boolean;
        count?: number;
        cubeHeight?: number;
        lineWidth?: number;
        diameter?: number;
        fillColor?: string | WaveColor;
        lineColor?: string | WaveColor;
        radius?: number;
        frequencyBand?: string;
      };
    }[];
  };
};

type RenderProps = {
  visualizerInstance: Visualizer | null;
  audioContext: AudioContext | null;
  audioSource: MediaElementAudioSourceNode | null;
  observer: ResizeObserver | null;
};

const defaultProps: RenderProps = {
  visualizerInstance: null,
  audioContext: null,
  audioSource: null,
  observer: null,
};

const defaultConfig: VisualizerPluginConfig = {
  enabled: false,
  type: 'butterchurn',
  // Config per visualizer
  butterchurn: {
    preset: 'martin [shadow harlequins shape code] - fata morgana',
    blendTimeInSeconds: 2.7,
  },
  vudio: {
    effect: 'lighting',
    accuracy: 128,
    lighting: {
      maxHeight: 160,
      maxSize: 12,
      lineWidth: 1,
      color: '#49f3f7',
      shadowBlur: 2,
      shadowColor: 'rgba(244,244,244,.5)',
      fadeSide: true,
      prettify: false,
      horizontalAlign: 'center',
      verticalAlign: 'middle',
      dottify: true,
    },
  },
  wave: {
    animations: [
      {
        type: 'Cubes',
        config: {
          bottom: true,
          count: 30,
          cubeHeight: 5,
          fillColor: { gradient: ['#FAD961', '#F76B1C'] },
          lineColor: 'rgba(0,0,0,0)',
          radius: 20,
        },
      },
      {
        type: 'Cubes',
        config: {
          top: true,
          count: 12,
          cubeHeight: 5,
          fillColor: { gradient: ['#FAD961', '#F76B1C'] },
          lineColor: 'rgba(0,0,0,0)',
          radius: 10,
        },
      },
      {
        type: 'Circles',
        config: {
          lineColor: {
            gradient: ['#FAD961', '#FAD961', '#F76B1C'],
            rotate: 90,
          },
          lineWidth: 4,
          diameter: 20,
          count: 10,
          frequencyBand: 'base',
        },
      },
    ],
  },
};

export default createPlugin({
  name: () => t('plugins.visualizer.name'),
  description: () => t('plugins.visualizer.description'),
  restartNeeded: false,
  config: defaultConfig,
  stylesheets: [emptyStyle],
  menu: async ({ getConfig, setConfig }) => {
    const config = await getConfig();
    const visualizerTypes = ['butterchurn', 'vudio', 'wave'] as const; // For bundling

    return [
      {
        label: t('plugins.visualizer.menu.visualizer-type'),
        submenu: visualizerTypes.map((visualizerType) => ({
          label: visualizerType,
          type: 'radio',
          checked: config.type === visualizerType,
          click() {
            setConfig({ type: visualizerType });
          },
        })),
      },
    ];
  },

  renderer: {
    props: defaultProps,
    audioCanPlayHandler: null as ((e: Event) => void) | null,
    activeStream: null as MediaStream | null,
    activeType: null as VisualizerPluginConfig['type'] | null,

    createVisualizer(
      this: {
        props: RenderProps;
        activeStream: MediaStream | null;
        activeType: VisualizerPluginConfig['type'] | null;
      },
      config: VisualizerPluginConfig,
    ) {
      this.props.visualizerInstance?.destroy();
      this.props.visualizerInstance = null;
      if (this.activeStream) {
        for (const track of this.activeStream.getTracks()) {
          track.stop();
        }
        this.activeStream = null;
      }

      if (!this.props.audioContext || !this.props.audioSource) return;
      if (!config.enabled) return;

      const video = document.querySelector<
        HTMLVideoElement & { captureStream(): MediaStream }
      >('video');
      if (!video) {
        return;
      }

      const visualizerContainer =
        document.querySelector<HTMLElement>('#player');
      if (!visualizerContainer) {
        return;
      }

      let canvas = document.querySelector<HTMLCanvasElement>('#visualizer');
      // A canvas cannot switch between 2D and WebGL context types, so recreate it on type change
      if (canvas && this.activeType && this.activeType !== config.type) {
        canvas.remove();
        canvas = null;
      }
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = 'visualizer';
        visualizerContainer?.prepend(canvas);
      }

      const gainNode = this.props.audioContext.createGain();
      gainNode.gain.value = 1.25;
      this.props.audioSource.connect(gainNode);

      let visualizerType: {
        new (...args: ConstructorParameters<typeof vudio>): Visualizer;
      } = vudio;
      let stream = null as unknown as MediaStream;
      if (config.type === 'wave') {
        visualizerType = wave;
      } else if (config.type === 'butterchurn') {
        visualizerType = butterchurn;
      } else {
        stream = video.captureStream();
        this.activeStream = stream;
      }
      this.activeType = config.type;
      this.props.visualizerInstance = new visualizerType(
        this.props.audioContext,
        this.props.audioSource,
        canvas,
        gainNode,
        stream,
        config,
      );

      const resizeVisualizer = () => {
        if (canvas && visualizerContainer) {
          const { width, height } =
            window.getComputedStyle(visualizerContainer);
          canvas.width = Math.ceil(parseFloat(width));
          canvas.height = Math.ceil(parseFloat(height));
        }
        if (canvas) {
          this.props.visualizerInstance?.resize(canvas.width, canvas.height);
        }
      };
      resizeVisualizer();

      this.props.observer?.disconnect();
      this.props.observer = new ResizeObserver(resizeVisualizer);
      this.props.observer.observe(visualizerContainer);
    },

    onConfigChange(newConfig) {
      this.createVisualizer(newConfig);
    },

    onPlayerApiReady(_, { getConfig }) {
      this.audioCanPlayHandler = async (event: Event) => {
        const e = event as CustomEvent<{
          audioContext: AudioContext;
          audioSource: MediaElementAudioSourceNode;
        }>;
        this.props.audioContext = e.detail.audioContext;
        this.props.audioSource = e.detail.audioSource;
        this.createVisualizer(await getConfig());
      };
      document.addEventListener(
        'peard:audio-can-play',
        this.audioCanPlayHandler,
        { passive: true },
      );
    },

    stop() {
      if (this.audioCanPlayHandler) {
        document.removeEventListener(
          'peard:audio-can-play',
          this.audioCanPlayHandler,
        );
        this.audioCanPlayHandler = null;
      }
      this.props.observer?.disconnect();
      this.props.observer = null;
      this.props.visualizerInstance?.destroy();
      this.props.visualizerInstance = null;
      if (this.activeStream) {
        for (const track of this.activeStream.getTracks()) {
          track.stop();
        }
        this.activeStream = null;
      }
      document.querySelector('#visualizer')?.remove();
      this.activeType = null;
    },
  },
});
