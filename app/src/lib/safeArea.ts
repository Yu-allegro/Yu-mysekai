import { Capacitor } from '@capacitor/core';

/**
 * Compute fallback safe-area insets for Android edge-to-edge WebViews that report 0px via env().
 */
export function computeAndroidFallbackInsets(
  measuredTop: number,
  measuredBottom: number,
  isLandscape: boolean,
): { top: number; bottom: number } {
  return {
    top: measuredTop > 0 ? 0 : isLandscape ? 24 : 44,
    bottom: measuredBottom > 0 ? 0 : isLandscape ? 12 : 16,
  };
}

function measureEnvInsets(): { top: number; bottom: number } {
  if (typeof document === 'undefined' || !document.body) {
    return { top: 0, bottom: 0 };
  }
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
    'padding-top:env(safe-area-inset-top, 0px);padding-bottom:env(safe-area-inset-bottom, 0px);';
  document.body.appendChild(probe);
  const style = getComputedStyle(probe);
  const top = parseFloat(style.paddingTop) || 0;
  const bottom = parseFloat(style.paddingBottom) || 0;
  probe.remove();
  return { top, bottom };
}

/**
 * Apply safe-area fallback CSS variables on native Android WebViews when env(safe-area-inset-*) is 0.
 */
export function initSafeAreaFallback(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return () => {};
  }

  const apply = () => {
    const measured = measureEnvInsets();
    const isLandscape = window.innerWidth > window.innerHeight;
    const fallback = computeAndroidFallbackInsets(measured.top, measured.bottom, isLandscape);
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--safe-top-fallback', `${fallback.top}px`);
    rootStyle.setProperty('--safe-bottom-fallback', `${fallback.bottom}px`);
  };

  apply();
  const rafId = window.requestAnimationFrame(apply);
  const timerId = window.setTimeout(apply, 300);
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', apply);

  return () => {
    window.cancelAnimationFrame(rafId);
    window.clearTimeout(timerId);
    window.removeEventListener('resize', apply);
    window.removeEventListener('orientationchange', apply);
  };
}
