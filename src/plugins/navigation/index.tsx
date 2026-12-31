import { render } from 'solid-js/web';

import { IconChevronLeft } from '@mdui/icons/chevron-left.js';
import { IconChevronRight } from '@mdui/icons/chevron-right.js';

import { createPlugin } from '@/utils';

import { t } from '@/i18n';
import { LitElementWrapper } from '@/solit';

export default createPlugin({
  name: () => t('plugins.navigation.name'),
  description: () => t('plugins.navigation.description'),
  restartNeeded: false,
  config: {
    enabled: true,
  },
  renderer: {
    buttonContainer: document.createElement('div'),
    disposeRender: null as (() => void) | null,
    start() {
      if (!this.buttonContainer) {
        this.buttonContainer = document.createElement('div');
      }

      this.disposeRender?.();
      this.disposeRender = render(
        () => (
          <>
            <mdui-tooltip
              content={t('plugins.navigation.templates.back.title')}
            >
              <mdui-button-icon
                aria-label={t('plugins.navigation.templates.back.title')}
                onClick={() => history.back()}
              >
                <LitElementWrapper
                  elementClass={IconChevronLeft}
                  props={{ style: { padding: '5px', scale: '1.5' } }}
                />
              </mdui-button-icon>
            </mdui-tooltip>
            <mdui-tooltip
              content={t('plugins.navigation.templates.forward.title')}
            >
              <mdui-button-icon
                aria-label={t('plugins.navigation.templates.forward.title')}
                onClick={() => history.forward()}
              >
                <LitElementWrapper
                  elementClass={IconChevronRight}
                  props={{ style: { padding: '5px', scale: '1.5' } }}
                />
              </mdui-button-icon>
            </mdui-tooltip>
          </>
        ),
        this.buttonContainer,
      );
      const menu = document.querySelector('#right-content');
      menu?.prepend(this.buttonContainer);
    },
    stop() {
      this.disposeRender?.();
      this.disposeRender = null;
      this.buttonContainer.remove();
    },
  },
});
