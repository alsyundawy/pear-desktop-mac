import { dialog } from 'electron';

import { render } from 'solid-js/web';

import { createPlugin } from '@/utils';
import { t } from '@/i18n';

import { QualitySettingButton } from './templates/quality-setting-button';

import type { MusicPlayer } from '@/types/music-player';

export default createPlugin({
  name: () => t('plugins.quality-changer.name'),
  description: () => t('plugins.quality-changer.description'),
  restartNeeded: false,
  config: {
    enabled: false,
  },

  backend({ ipc, window }) {
    ipc.handle(
      'peard:quality-changer',
      async (qualityLabels: string[], currentIndex: number) => {
        if (!Array.isArray(qualityLabels) || qualityLabels.length === 0) {
          return { response: -1 };
        }
        const safeDefault =
          currentIndex >= 0 && currentIndex < qualityLabels.length
            ? currentIndex
            : 0;
        return await dialog.showMessageBox(window, {
          type: 'question',
          buttons: qualityLabels,
          defaultId: safeDefault,
          title: t(
            'plugins.quality-changer.backend.dialog.quality-changer.title',
          ),
          message: t(
            'plugins.quality-changer.backend.dialog.quality-changer.message',
          ),
          detail: t(
            'plugins.quality-changer.backend.dialog.quality-changer.detail',
            {
              quality: qualityLabels[safeDefault],
            },
          ),
          cancelId: -1,
        });
      },
    );
  },

  renderer: {
    qualitySettingsButtonContainer: document.createElement('div'),
    disposeRender: null as (() => void) | null,
    onPlayerApiReady(api: MusicPlayer, context) {
      const chooseQuality = async (e: MouseEvent) => {
        e.stopPropagation();

        const qualityLevels = api.getAvailableQualityLevels();
        const qualityLabels = api.getAvailableQualityLabels();
        if (qualityLevels.length === 0 || qualityLabels.length === 0) return;

        const currentIndex = qualityLevels.indexOf(api.getPlaybackQuality());

        const quality = (await context.ipc.invoke(
          'peard:quality-changer',
          qualityLabels,
          currentIndex,
        )) as {
          response: number;
        };

        if (quality.response === -1 || !qualityLevels[quality.response]) {
          return;
        }

        const newQuality = qualityLevels[quality.response];
        api.setPlaybackQualityRange(newQuality);
        api.setPlaybackQuality(newQuality);
      };

      this.disposeRender?.();
      this.disposeRender = render(
        () => (
          <QualitySettingButton
            label={t(
              'plugins.quality-changer.renderer.quality-settings-button.label',
            )}
            onClick={chooseQuality}
          />
        ),
        this.qualitySettingsButtonContainer,
      );

      const setup = () => {
        document
          .querySelector('.top-row-buttons.ytmusic-player')
          ?.prepend(this.qualitySettingsButtonContainer);
      };

      setup();
    },
    stop() {
      this.disposeRender?.();
      this.disposeRender = null;
      this.qualitySettingsButtonContainer.remove();
    },
  },
});
