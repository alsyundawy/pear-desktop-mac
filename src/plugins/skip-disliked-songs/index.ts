import { t } from '@/i18n';
import { createPlugin } from '@/utils';
import { waitForElement } from '@/utils/wait-for-element';

export default createPlugin<
  unknown,
  unknown,
  {
    observer?: MutationObserver;
    active: boolean;
    start(): void;
    stop(): void;
  }
>({
  name: () => t('plugins.skip-disliked-songs.name'),
  description: () => t('plugins.skip-disliked-songs.description'),
  restartNeeded: false,
  renderer: {
    active: false,
    start() {
      this.active = true;
      void waitForElement<HTMLElement>('#like-button-renderer')
        .then((dislikeBtn) => {
          if (!this.active) return;
          this.observer = new MutationObserver(() => {
            if (dislikeBtn?.getAttribute('like-status') === 'DISLIKE') {
              document
                .querySelector<HTMLButtonElement>('yt-icon-button.next-button')
                ?.click();
            }
          });
          this.observer.observe(dislikeBtn, {
            attributes: true,
            attributeFilter: ['like-status'],
            childList: false,
            subtree: false,
          });
        })
        .catch(() => {});
    },
    stop() {
      this.active = false;
      this.observer?.disconnect();
      this.observer = undefined;
    },
  },
});
