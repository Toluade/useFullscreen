import { MouseEvent, useEffect, useRef, useState } from "react";

/**
 * @author ToluAde
 *
 * A custom react hook for fullscreen mode. Returns an object.
 * @param {containerId} - The id of the element to be set to fullscreen
 * @returns {toggleFullScreen} - A function that toggles fullscreen mode. @param {event}
 * @returns {exitFullscreen} - A function that exits fullscreen mode
 * @returns {isFullScreen} - A boolean value. Returns true when in fullscreen mode or false if otherwise.
 *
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

function useFullScreen(containerId: string) {
  const [isFullScreen, setIsFullScreen] = useState(false);
  const screenLockRef = useRef<WakeLockSentinel | null>(null);

  function enterFullScreen(element: HTMLElement) {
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

  const fullScreenMode = () => {
    const container = document.getElementById(containerId);
    if (container !== null) {
      enterFullScreen(container);
    }
  };

  const toggleFullScreen = (e: MouseEvent | null = null) => {
    if (e !== null) {
      e.stopPropagation();
    }
    if (isFullScreen) {
      exitFullscreen();
    } else {
      fullScreenMode();
    }
  };

  function isScreenLockSupported() {
    return "wakeLock" in navigator;
  }

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullScreen(Boolean(getFullscreenElement()));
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

    if (isFullScreen) {
      void requestScreenLock();
    } else {
      void releaseScreenLock();
    }
  }, [isFullScreen]);

  useEffect(() => {
    // Never leave a wake lock held after the consumer unmounts.
    return () => {
      const screenLock = screenLockRef.current;
      screenLockRef.current = null;
      void screenLock?.release().catch(() => {});
    };
  }, []);

  return {
    toggleFullScreen,
    isFullScreen,
    exitFullscreen,
  };
}

export default useFullScreen;
