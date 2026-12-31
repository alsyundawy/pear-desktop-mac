import { injectCpuTamerByAnimationFrame } from './cpu-tamer-by-animationframe';
import { injectCpuTamerByDomMutation } from './cpu-tamer-by-dom-mutation';

const isGPUAccelerationAvailable = () => {
  // https://gist.github.com/cvan/042b2448fcecefafbb6a91469484cdf8
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (gl && 'getExtension' in gl) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return true;
    }
    return false;
  } catch {
    return false;
  }
};

export const injectCpuTamer = () => {
  if (isGPUAccelerationAvailable()) {
    injectCpuTamerByAnimationFrame(null);
  } else {
    injectCpuTamerByDomMutation(null);
  }
};
