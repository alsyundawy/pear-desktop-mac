import { createPlugin } from '@/utils';
import { t } from '@/i18n';

export default createPlugin<
  unknown,
  unknown,
  {
    didToggle: boolean;
    getCompactSidebar: () => HTMLElement | null;
    isCompactSidebarDisabled: () => boolean;
    toggleGuide: () => void;
  }
>({
  name: () => t('plugins.compact-sidebar.name'),
  description: () => t('plugins.compact-sidebar.description'),
  restartNeeded: false,
  config: {
    enabled: false,
  },
  renderer: {
    didToggle: false,
    getCompactSidebar: () => document.querySelector('#mini-guide'),
    isCompactSidebarDisabled() {
      const compactSidebar = this.getCompactSidebar();
      return (
        compactSidebar === null ||
        window.getComputedStyle(compactSidebar).display === 'none'
      );
    },
    toggleGuide() {
      document
        .querySelector<HTMLButtonElement>(
          'ytmusic-nav-bar #guide-button #button, ytmusic-nav-bar #button',
        )
        ?.click();
    },
    start() {
      if (this.isCompactSidebarDisabled()) {
        this.toggleGuide();
        this.didToggle = true;
      }
    },
    stop() {
      if (this.didToggle && !this.isCompactSidebarDisabled()) {
        this.toggleGuide();
      }
      this.didToggle = false;
    },
    onConfigChange() {
      if (this.isCompactSidebarDisabled()) {
        this.toggleGuide();
        this.didToggle = true;
      }
    },
  },
});
