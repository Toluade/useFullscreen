import { MouseEvent, useEffect, useRef, useState } from "react";

/**
 * "fullscreen" is one word throughout this package, matching the Fullscreen API
 * spec. The `moz*` members below are the exception: they keep their capital S
 * because that is how Firefox actually named them before the API was
 * unprefixed, so they are not ours to normalise.
 */
declare global {
  interface Document {
    mozCancelFullScreen?: () => Promise<void>;
    msExitFullscreen?: () => Promise<void>;
    webkitExitFullscreen?: () => Promise<void>;
    mozFullScreenElement?: Element;
    msFullscreenElement?: Element;
    webkitFullscreenElement?: Element;
  }

  interface HTMLElement {
    msRequestFullscreen?: () => Promise<void>;
    mozRequestFullScreen?: () => Promise<void>;
    webkitRequestFullscreen?: () => Promise<void>;
  }
}

/**
 * The events browsers use to announce a fullscreen transition. Modern browsers
 * fire the unprefixed one; the rest are kept for older Safari, Firefox and IE.
 */
const FULLSCREEN_EVENTS = [
  "fullscreenchange",
  "webkitfullscreenchange",
  "mozfullscreenchange",
  "MSFullscreenChange",
];

/**
 * The element currently displayed fullscreen, or null when the document is not
 * in fullscreen mode. Reading this is what makes the state accurate — deriving
 * it from window dimensions misreports on multi-monitor setups and under
 * browser zoom.
 */
function getFullscreenElement(): Element | null {
  return (
    document.fullscreenElement ??
    document.webkitFullscreenElement ??
    document.mozFullScreenElement ??
    document.msFullscreenElement ??
    null
  );
}

/**
 * The value returned by {@link useFullscreen}.
 *
 * Declared explicitly rather than inferred so that the `@deprecated` tags below
 * survive into the emitted declaration file and reach consumers' editors.
 */
export interface UseFullscreenResult {
  /**
   * Toggles the element named by `containerId` between fullscreen and normal
   * mode. Pass the event to stop its propagation.
   */
  toggleFullscreen: (e?: MouseEvent | null) => void;

  /** Exits fullscreen mode. */
  exitFullscreen: () => void;

  /** `true` while the document is in fullscreen mode. */
  isFullscreen: boolean;

  /**
   * @deprecated Renamed to `toggleFullscreen` in 1.2.0, so that the whole
   * package spells "fullscreen" as one word. This alias will be removed in
   * 2.0.0.
   */
  toggleFullScreen: (e?: MouseEvent | null) => void;

  /**
   * @deprecated Renamed to `isFullscreen` in 1.2.0, so that the whole package
   * spells "fullscreen" as one word. This alias will be removed in 2.0.0.
   */
  isFullScreen: boolean;
}

/**
 * @author ToluAde
 *
 * A custom react hook for fullscreen mode.
 *
 * @param containerId - The id of the element to be set to fullscreen
 */
function useFullscreen(containerId: string): UseFullscreenResult {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const screenLockRef = useRef<WakeLockSentinel | null>(null);

  function enterFullscreen(element: HTMLElement) {
    if (element.requestFullscreen) {
      element.requestFullscreen();
    } else if (element.mozRequestFullScreen) {
      element.mozRequestFullScreen(); // Firefox
    } else if (element.webkitRequestFullscreen) {
      element.webkitRequestFullscreen(); // Safari
    } else if (element.msRequestFullscreen) {
      element.msRequestFullscreen(); // IE/Edge
    }
  }

  const exitFullscreen = () => {
    if (document.exitFullscreen) {
      document.exitFullscreen();
    } else if (document.mozCancelFullScreen) {
      document.mozCancelFullScreen();
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    } else if (document.msExitFullscreen) {
      document.msExitFullscreen();
    }
  };

  const fullscreenMode = () => {
    const container = document.getElementById(containerId);
    if (container !== null) {
      enterFullscreen(container);
    }
  };

  const toggleFullscreen = (e: MouseEvent | null = null) => {
    if (e !== null) {
      e.stopPropagation();
    }
    if (isFullscreen) {
      exitFullscreen();
    } else {
      fullscreenMode();
    }
  };

  function isScreenLockSupported() {
    return "wakeLock" in navigator;
  }

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(getFullscreenElement()));
    };

    FULLSCREEN_EVENTS.forEach((event) => {
      document.addEventListener(event, handleFullscreenChange);
    });

    // The document may already be fullscreen when this hook mounts.
    handleFullscreenChange();

    return () => {
      FULLSCREEN_EVENTS.forEach((event) => {
        document.removeEventListener(event, handleFullscreenChange);
      });
    };
  }, []);

  useEffect(() => {
    /**
     * The sentinel is kept in a ref so the lock taken on entering fullscreen is
     * the one released on leaving it. Requesting a fresh lock in order to
     * release it would leave the original held forever.
     */
    async function requestScreenLock() {
      if (!isScreenLockSupported() || screenLockRef.current) {
        return;
      }

      try {
        screenLockRef.current = await navigator.wakeLock.request("screen");
      } catch {
        // The browser can refuse the lock (hidden page, low battery). Fullscreen
        // still works without it, so this is non-fatal.
        screenLockRef.current = null;
      }
    }

    async function releaseScreenLock() {
      const screenLock = screenLockRef.current;
      if (!screenLock) {
        return;
      }

      screenLockRef.current = null;

      try {
        await screenLock.release();
      } catch {
        // Already released by the browser.
      }
    }

    if (isFullscreen) {
      void requestScreenLock();
    } else {
      void releaseScreenLock();
    }
  }, [isFullscreen]);

  useEffect(() => {
    // Never leave a wake lock held after the consumer unmounts.
    return () => {
      const screenLock = screenLockRef.current;
      screenLockRef.current = null;
      void screenLock?.release().catch(() => {});
    };
  }, []);

  return {
    toggleFullscreen,
    exitFullscreen,
    isFullscreen,

    // Pre-1.2.0 spellings. Deprecated on UseFullscreenResult above; kept so that
    // existing code keeps working until 2.0.0 removes them.
    toggleFullScreen: toggleFullscreen,
    isFullScreen: isFullscreen,
  };
}

export default useFullscreen;
