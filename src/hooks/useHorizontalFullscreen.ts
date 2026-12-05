import { useCallback, useEffect, useRef, useState } from 'react';

interface ViewportSize {
  width: number;
  height: number;
}

function readViewport(): ViewportSize {
  if (typeof window === 'undefined') {
    return { width: 1024, height: 768 };
  }
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

/**
 * Manages fullscreen maximization with automatic horizontal orientation:
 * 1) Uses native requestFullscreen + screen.orientation.lock('landscape') when supported (e.g. Android Chrome).
 * 2) When the device remains in portrait mobile (e.g. iOS Safari or preview iframes), rotates the fullscreen
 *    stage 90deg via CSS so maximized games always play horizontally without clipping.
 */
export function useHorizontalFullscreen() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const enteredNativeFsRef = useRef(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [viewport, setViewport] = useState<ViewportSize>(readViewport);

  useEffect(() => {
    const updateViewport = () => setViewport(readViewport());
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, []);

  const exitFullscreen = useCallback(async () => {
    setIsMaximized(false);
    enteredNativeFsRef.current = false;
    try {
      const orientation = screen.orientation as { unlock?: () => void } | undefined;
      orientation?.unlock?.();
    } catch {
      // Ignore unsupported orientation unlock
    }
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }, []);

  const enterFullscreen = useCallback(async () => {
    setIsMaximized(true);
    setViewport(readViewport());
    try {
      if (!document.fullscreenElement && document.documentElement?.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        enteredNativeFsRef.current = true;
      }
    } catch {
      enteredNativeFsRef.current = false;
    }
    try {
      const orientation = screen.orientation as {
        lock?: (mode: string) => Promise<void>;
      } | undefined;
      if (orientation?.lock) {
        await orientation.lock('landscape');
      }
    } catch {
      // iOS Safari & desktop/iframe contexts use CSS horizontal rotation fallback below
    }
    setViewport(readViewport());
  }, []);

  const toggleMaximize = useCallback(async () => {
    if (isMaximized) {
      await exitFullscreen();
    } else {
      await enterFullscreen();
    }
  }, [isMaximized, enterFullscreen, exitFullscreen]);

  useEffect(() => {
    if (!isMaximized) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void exitFullscreen();
      }
    };
    const onFsChange = () => {
      if (enteredNativeFsRef.current && !document.fullscreenElement) {
        enteredNativeFsRef.current = false;
        void exitFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [isMaximized, exitFullscreen]);

  const isPortraitMobile = viewport.height > viewport.width && viewport.width < 768;
  const forceCssHorizontal = isMaximized && isPortraitMobile;

  const horizontalStyle = forceCssHorizontal
    ? {
        width: `${viewport.height}px`,
        height: `${viewport.width}px`,
        transform: `translateX(${viewport.width}px) rotate(90deg)`,
        transformOrigin: 'top left' as const,
      }
    : undefined;

  return {
    stageRef,
    isMaximized,
    forceCssHorizontal,
    horizontalStyle,
    toggleMaximize,
    exitFullscreen,
  };
}
