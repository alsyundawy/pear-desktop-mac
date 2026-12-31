import { t } from '@/i18n';
import { getSongInfo } from '@/providers/song-info-front';

import { lyricsStore, retrySearch } from '../store';

interface ErrorDisplayProps {
  error: Error;
}

// prettier-ignore
export const ErrorDisplay = (props: ErrorDisplayProps) => {
  return (
    <div style={{ 'margin-bottom': '5%' }}>
      <pre
        style={{
          'background-color': 'var(--ytmusic-color-black1)',
          'border-radius': '8px',
          'color': '#58f000',
          'max-width': '100%',
          'margin-top': '1em',
          'margin-bottom': '0',
          'padding': '0.5em',
          'font-family': 'serif',
          'font-size': '1rem',
          'white-space': 'pre-wrap',
          'overflow-wrap': 'break-word',
          'overflow-x': 'auto',
        }}
      >
        {t('plugins.synced-lyrics.errors.fetch')}
      </pre>
      <details style={{ 'margin-top': '0.5em' }}>
        <summary
          style={{
            'color': '#f0a500',
            'cursor': 'pointer',
            'font-size': '0.875rem',
          }}
        >
          {props.error?.message || 'Error details'}
        </summary>
        <pre
          style={{
            'background-color': 'var(--ytmusic-color-black1)',
            'border-radius': '8px',
            'color': '#f0a500',
            'white-space': 'pre-wrap',
            'overflow-wrap': 'break-word',
            'overflow-x': 'auto',
            'max-width': '100%',
            'margin-top': '0.5em',
            'padding': '0.5em',
            'font-family': 'monospace',
            'font-size': '0.75rem',
          }}
        >
          {props.error?.stack ?? props.error?.message ?? String(props.error)}
        </pre>
      </details>

      <yt-button-renderer
        data={{
          icon: { iconType: 'REFRESH' },
          isDisabled: false,
          style: 'STYLE_DEFAULT',
          text: {
            simpleText: t('plugins.synced-lyrics.refetch-btn.normal'),
          },
        }}
        onClick={() => retrySearch(lyricsStore.provider, getSongInfo())}
        style={{
          'margin-top': '1em',
          'width': '100%',
        }}
      />
    </div>
  );
};
