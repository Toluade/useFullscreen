import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import useFullscreen from "./index";

const CONTAINER_ID = "fullscreen-container";

const FULLSCREEN_EVENTS = [
  "fullscreenchange",
  "webkitfullscreenchange",
  "mozfullscreenchange",
  "MSFullscreenChange",
];

/** jsdom implements no part of the Fullscreen API, so the document is faked. */
let fullscreenElement: Element | null;
let container: HTMLDivElement;
let requestFullscreen: ReturnType<typeof vi.fn>;
let exitFullscreen: ReturnType<typeof vi.fn>;

/** A stand-in for WakeLockSentinel that records whether it was released. */
function createSentinel() {
  const sentinel = {
    released: false,
    release: vi.fn(async () => {
      sentinel.released = true;
    }),
  };
  return sentinel;
}

let sentinels: ReturnType<typeof createSentinel>[];
let wakeLockRequest: ReturnType<typeof vi.fn>;

/** Drive the hook's state the way a browser would: mutate the element, then announce it. */
function fireFullscreenChange(element: Element | null) {
  fullscreenElement = element;
  act(() => {
    document.dispatchEvent(new Event("fullscreenchange"));
  });
}

beforeEach(() => {
  fullscreenElement = null;
  sentinels = [];

  container = document.createElement("div");
  container.id = CONTAINER_ID;
  document.body.appendChild(container);

  requestFullscreen = vi.fn();
  exitFullscreen = vi.fn();
  (container as HTMLElement).requestFullscreen = requestFullscreen;

  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    get: () => fullscreenElement,
  });
  Object.defineProperty(document, "exitFullscreen", {
    configurable: true,
    writable: true,
    value: exitFullscreen,
  });

  wakeLockRequest = vi.fn(async () => {
    const sentinel = createSentinel();
    sentinels.push(sentinel);
    return sentinel;
  });
  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: { request: wakeLockRequest },
  });
});

afterEach(() => {
  container.remove();
  delete (document as Partial<Document>).fullscreenElement;
  delete (document as Partial<Document>).exitFullscreen;
  delete (navigator as Partial<Navigator>).wakeLock;
  vi.restoreAllMocks();
});

describe("useFullscreen", () => {
  it("reports not fullscreen on mount", () => {
    const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

    expect(result.current.isFullscreen).toBe(false);
  });

  it("picks up a document that is already fullscreen when it mounts", () => {
    fullscreenElement = container;

    const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

    expect(result.current.isFullscreen).toBe(true);
  });

  it("requests fullscreen on the element matching containerId", () => {
    const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

    act(() => result.current.toggleFullscreen());

    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(exitFullscreen).not.toHaveBeenCalled();
  });

  it("does nothing when no element matches containerId", () => {
    const { result } = renderHook(() => useFullscreen("does-not-exist"));

    expect(() => act(() => result.current.toggleFullscreen())).not.toThrow();
    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  it("exits fullscreen when toggled while already fullscreen", () => {
    const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

    fireFullscreenChange(container);
    expect(result.current.isFullscreen).toBe(true);

    act(() => result.current.toggleFullscreen());

    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  it("stops propagation when handed an event", () => {
    const { result } = renderHook(() => useFullscreen(CONTAINER_ID));
    const stopPropagation = vi.fn();

    act(() =>
      result.current.toggleFullscreen({
        stopPropagation,
      } as unknown as Parameters<typeof result.current.toggleFullscreen>[0])
    );

    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
  });

  it("tracks isFullscreen from fullscreenchange rather than window size", () => {
    const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

    fireFullscreenChange(container);
    expect(result.current.isFullscreen).toBe(true);

    fireFullscreenChange(null);
    expect(result.current.isFullscreen).toBe(false);
  });

  it("keeps its state when the window resizes", () => {
    const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

    fireFullscreenChange(container);
    expect(result.current.isFullscreen).toBe(true);

    // State is read from the fullscreen element, not from window dimensions, so
    // a resize must not disturb it. Comparing innerHeight to screen.height would
    // report false here — the two differ under browser zoom and on secondary
    // monitors, and jsdom reports screen.height as 0.
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });

    expect(result.current.isFullscreen).toBe(true);
  });

  it("falls back to webkitRequestFullscreen when the standard method is absent", () => {
    const webkitRequestFullscreen = vi.fn();
    delete (container as Partial<HTMLElement>).requestFullscreen;
    container.webkitRequestFullscreen = webkitRequestFullscreen;

    const { result } = renderHook(() => useFullscreen(CONTAINER_ID));
    act(() => result.current.toggleFullscreen());

    expect(webkitRequestFullscreen).toHaveBeenCalledTimes(1);
  });

  it("falls back to webkitExitFullscreen when the standard method is absent", () => {
    const webkitExitFullscreen = vi.fn();
    delete (document as Partial<Document>).exitFullscreen;
    document.webkitExitFullscreen = webkitExitFullscreen;

    const { result } = renderHook(() => useFullscreen(CONTAINER_ID));
    fireFullscreenChange(container);
    act(() => result.current.toggleFullscreen());

    expect(webkitExitFullscreen).toHaveBeenCalledTimes(1);
    delete (document as Partial<Document>).webkitExitFullscreen;
  });

  it("removes each listener it registered, using the same reference", () => {
    const addEventListener = vi.spyOn(document, "addEventListener");
    const removeEventListener = vi.spyOn(document, "removeEventListener");

    const { unmount } = renderHook(() => useFullscreen(CONTAINER_ID));
    unmount();

    const isFullscreenEvent = (call: unknown[]) =>
      FULLSCREEN_EVENTS.includes(call[0] as string);
    const added = addEventListener.mock.calls.filter(isFullscreenEvent);
    const removed = removeEventListener.mock.calls.filter(isFullscreenEvent);

    expect(added.length).toBe(FULLSCREEN_EVENTS.length);
    // Passing a fresh function literal to removeEventListener is a no-op, so
    // compare handler identity rather than just counting calls.
    added.forEach(([event, handler]) => {
      expect(removed).toContainEqual([event, handler]);
    });
  });

  it("does not update state after unmount", () => {
    const { result, unmount } = renderHook(() => useFullscreen(CONTAINER_ID));
    unmount();

    fireFullscreenChange(container);

    expect(result.current.isFullscreen).toBe(false);
  });

  describe("a refused request", () => {
    it("does not throw when Permissions Policy blocks the request", () => {
      // What an iframe without allow="fullscreen" does, e.g. a CodeSandbox
      // preview pane: requestFullscreen throws synchronously.
      requestFullscreen.mockImplementation(() => {
        throw new TypeError("Disallowed by permissions policy");
      });
      const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

      expect(() => act(() => result.current.toggleFullscreen())).not.toThrow();
      expect(requestFullscreen).toHaveBeenCalledTimes(1);
    });

    it("does not leave an unhandled rejection when the request is refused", async () => {
      // No user gesture, or the element was detached: the returned promise
      // rejects. Observe it directly rather than relying on the runner to
      // notice, and give Node a couple of macrotask turns to report one — a
      // single microtask tick fires too early to catch this.
      const unhandled: unknown[] = [];
      const onUnhandled = (reason: unknown) => unhandled.push(reason);
      process.on("unhandledRejection", onUnhandled);

      // Deliberately a plain function rather than a vi.fn: vitest instruments a
      // mock's return value to populate settledResults, and that instrumentation
      // attaches its own handler — which would mask the very unhandled rejection
      // this test exists to catch.
      let calls = 0;
      container.requestFullscreen = () => {
        calls += 1;
        return Promise.reject(new TypeError("gesture required"));
      };

      const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

      act(() => result.current.toggleFullscreen());
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));

      process.off("unhandledRejection", onUnhandled);

      expect(calls).toBe(1);
      expect(unhandled).toEqual([]);
    });

    it("does not throw when exiting fullscreen is blocked", () => {
      exitFullscreen.mockImplementation(() => {
        throw new TypeError("Disallowed by permissions policy");
      });
      const { result } = renderHook(() => useFullscreen(CONTAINER_ID));
      fireFullscreenChange(container);

      expect(() => act(() => result.current.toggleFullscreen())).not.toThrow();
      expect(exitFullscreen).toHaveBeenCalledTimes(1);
    });

    it("leaves isFullscreen false when the request is refused", () => {
      requestFullscreen.mockImplementation(() => {
        throw new TypeError("Disallowed by permissions policy");
      });
      const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

      act(() => result.current.toggleFullscreen());

      // State is driven by fullscreenchange, which never fires for a refusal,
      // so the hook must not optimistically report success.
      expect(result.current.isFullscreen).toBe(false);
    });
  });

  describe("deprecated pre-1.2.0 aliases", () => {
    it("exposes toggleFullScreen as the same function as toggleFullscreen", () => {
      const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

      expect(result.current.toggleFullScreen).toBe(
        result.current.toggleFullscreen
      );
    });

    it("keeps toggleFullScreen working", () => {
      const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

      act(() => result.current.toggleFullScreen());

      expect(requestFullscreen).toHaveBeenCalledTimes(1);
    });

    it("keeps isFullScreen in step with isFullscreen", () => {
      const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

      expect(result.current.isFullScreen).toBe(false);

      fireFullscreenChange(container);

      expect(result.current.isFullScreen).toBe(true);
      expect(result.current.isFullScreen).toBe(result.current.isFullscreen);
    });
  });

  describe("screen wake lock", () => {
    it("acquires a lock when entering fullscreen", async () => {
      renderHook(() => useFullscreen(CONTAINER_ID));

      fireFullscreenChange(container);

      await waitFor(() => expect(wakeLockRequest).toHaveBeenCalledTimes(1));
      expect(wakeLockRequest).toHaveBeenCalledWith("screen");
    });

    it("releases the lock it acquired, without requesting another", async () => {
      renderHook(() => useFullscreen(CONTAINER_ID));

      fireFullscreenChange(container);
      await waitFor(() => expect(sentinels).toHaveLength(1));

      fireFullscreenChange(null);

      await waitFor(() => expect(sentinels[0].released).toBe(true));
      // Requesting a fresh lock in order to release it would leave the original
      // held forever, so exactly one lock should ever have been granted.
      expect(wakeLockRequest).toHaveBeenCalledTimes(1);
      expect(sentinels).toHaveLength(1);
    });

    it("releases the lock on unmount", async () => {
      const { unmount } = renderHook(() => useFullscreen(CONTAINER_ID));

      fireFullscreenChange(container);
      await waitFor(() => expect(sentinels).toHaveLength(1));

      unmount();

      await waitFor(() => expect(sentinels[0].released).toBe(true));
    });

    it("does not throw when the browser refuses the lock", async () => {
      wakeLockRequest.mockRejectedValue(new Error("refused"));
      const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

      fireFullscreenChange(container);

      await waitFor(() => expect(wakeLockRequest).toHaveBeenCalledTimes(1));
      expect(result.current.isFullscreen).toBe(true);
    });

    it("skips the lock when the API is unavailable", async () => {
      delete (navigator as Partial<Navigator>).wakeLock;
      const { result } = renderHook(() => useFullscreen(CONTAINER_ID));

      fireFullscreenChange(container);

      expect(result.current.isFullscreen).toBe(true);
      expect(wakeLockRequest).not.toHaveBeenCalled();
    });
  });
});
