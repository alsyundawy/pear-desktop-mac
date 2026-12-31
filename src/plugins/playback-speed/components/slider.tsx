export interface PlaybackSpeedSliderProps {
  speed: number;
  title: string;
  onImmediateValueChanged?: (value: CustomEvent<{ value: number }>) => void;
  onWheel?: (event: WheelEvent) => void;
}

export const PlaybackSpeedSlider = (props: PlaybackSpeedSliderProps) => (
  <div
    aria-disabled="false"
    aria-selected="false"
    class="style-scope menu-item ytmusic-menu-popup-renderer"
    role="option"
    tabindex="-1"
  >
    <div
      class="yt-simple-endpoint style-scope ytmusic-menu-navigation-item-renderer"
      id="navigation-endpoint"
      tabindex="-1"
    >
      <tp-yt-paper-slider
        aria-disabled="false"
        aria-label={props.title}
        aria-valuemax="2"
        aria-valuemin="0"
        aria-valuenow={props.speed}
        class="volume-slider style-scope ytmusic-player-bar on-hover"
        dir="ltr"
        max="2"
        min="0"
        on:immediate-value-changed={(e) => props.onImmediateValueChanged?.(e)}
        onWheel={(e) => props.onWheel?.(e)}
        role="slider"
        step="0.125"
        style={{ 'display': 'inherit' }}
        tabindex="0"
        title={props.title}
        value={props.speed}
      >
        <div class="style-scope tp-yt-paper-slider" id="sliderContainer">
          <div class="bar-container style-scope tp-yt-paper-slider">
            <tp-yt-paper-progress
              aria-disabled="false"
              aria-hidden="true"
              aria-valuemax="2"
              aria-valuemin="0"
              aria-valuenow={props.speed}
              class="style-scope tp-yt-paper-slider"
              id="sliderBar"
              role="progressbar"
              style={{ 'touch-action': 'none' }}
              value={props.speed}
            >
              <div
                class="style-scope tp-yt-paper-progress"
                id="progressContainer"
              >
                <div
                  class="style-scope tp-yt-paper-progress"
                  hidden={true}
                  id="secondaryProgress"
                  style={{ 'transform': 'scaleX(0)' }}
                />
                <div
                  class="style-scope tp-yt-paper-progress"
                  id="primaryProgress"
                  style={{
                    'transform': `scaleX(${Math.min(1, Math.max(0, props.speed / 2))})`,
                  }}
                />
              </div>
            </tp-yt-paper-progress>
          </div>
          <div
            class="slider-knob style-scope tp-yt-paper-slider"
            id="sliderKnob"
            style={{
              'left': `${Math.min(100, Math.max(0, props.speed * 50))}%`,
              'touch-action': 'none',
            }}
          >
            <input
              aria-label={props.title}
              class="slider-knob-inner style-scope tp-yt-paper-slider"
              readOnly
              value={props.speed}
            />
          </div>
        </div>
      </tp-yt-paper-slider>
      <div
        class="text style-scope ytmusic-menu-navigation-item-renderer"
        id="ytmcustom-playback-speed"
      >
        {props.title} ({props.speed})
      </div>
    </div>
  </div>
);
