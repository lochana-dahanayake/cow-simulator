"use client";

// Screen shape, fullscreen and orientation.
//
// A third-person chase camera wants a wide frame. A phone held upright gives it
// the opposite, so this module exists to (a) tell the rest of the app which
// shape it is currently in, and (b) ask the browser — politely, because it is
// allowed to say no — for a landscape fullscreen.
//
// What is actually possible, which is less than you would hope:
//   * Android Chrome/Brave/Samsung: fullscreen works, and `orientation.lock`
//     works ONCE FULLSCREEN. This is the good case.
//   * iPad Safari: fullscreen works, the lock does not.
//   * iPhone Safari: neither works in a tab. Installed to the home screen it
//     runs without browser bars (see app/manifest.ts).
//
// So an upright phone does not wait for permission: the whole page is drawn
// sideways in CSS (`.game-stage` in globals.css) from the first frame. If a
// real landscape arrives, by lock or by hand, the query below stops matching
// and the page goes back to being drawn straight.
//
// Every call below therefore fails soft: nothing here is load-bearing.

import { useCallback, useSyncExternalStore } from "react";

const PORTRAIT = "(orientation: portrait)";
/** An upright phone. Must match the queries in app/globals.css. */
const TURNED = "(orientation: portrait) and (pointer: coarse) and (max-width: 600px)";

/** True while the page is being drawn sideways on an upright phone. */
export function isStageTurned(): boolean {
  return typeof window !== "undefined" && (window.matchMedia?.(TURNED).matches ?? false);
}

/**
 * A screen-space vector as the game sees it. Pointer events always report in
 * the phone's own upright axes, so with the stage turned a quarter clockwise,
 * down the screen is the game's right and across it is the game's up.
 */
export function toStage(x: number, y: number): { x: number; y: number } {
  return isStageTurned() ? { x: y, y: -x } : { x, y };
}

interface FullscreenCapableElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

/**
 * `lock` is non-standard enough that TypeScript's DOM lib doesn't carry it, and
 * `unlock` exists there but not everywhere at runtime — so both are optional
 * here and every call site guards.
 */
interface LockableOrientation {
  lock?: (orientation: "landscape" | "portrait" | "any") => Promise<void>;
  unlock?: () => void;
}

/**
 * True while the GAME is upright (taller than it is wide). Never true on a
 * phone, where an upright screen gets the game drawn sideways instead.
 */
export function useIsPortrait(): boolean {
  const subscribe = useCallback((notify: () => void) => {
    const mq = window.matchMedia?.(PORTRAIT);
    mq?.addEventListener("change", notify);
    // Some Android browsers repaint the viewport before they flip the media
    // query, so listen to the resize as well and let React dedupe.
    window.addEventListener("resize", notify);
    return () => {
      mq?.removeEventListener("change", notify);
      window.removeEventListener("resize", notify);
    };
  }, []);

  return useSyncExternalStore(
    subscribe,
    () => (window.matchMedia?.(PORTRAIT).matches ?? false) && !isStageTurned(),
    () => false // server render: assume landscape, corrected on hydration
  );
}

/** True while the document is in fullscreen. */
export function useIsFullscreen(): boolean {
  const subscribe = useCallback((notify: () => void) => {
    document.addEventListener("fullscreenchange", notify);
    return () => document.removeEventListener("fullscreenchange", notify);
  }, []);

  return useSyncExternalStore(
    subscribe,
    () => document.fullscreenElement !== null,
    () => false
  );
}

/** Whether asking for fullscreen is worth offering at all. False on iPhone. */
export function canFullscreen(): boolean {
  if (typeof document === "undefined") return false;
  const el = document.documentElement as FullscreenCapableElement;
  return typeof (el.requestFullscreen ?? el.webkitRequestFullscreen) === "function";
}

/**
 * Go fullscreen and, if the browser allows it, turn the view landscape.
 *
 * MUST be called from inside a real user gesture, and for a finger that means
 * `click` (or the finger lifting), NOT `pointerdown`: a touch going down does
 * not count as activation, and the browser refuses both halves. Each half is tried independently, because
 * plenty of devices grant one and not the other, and half of this is still an
 * improvement over none of it.
 */
export async function enterImmersive(): Promise<void> {
  const el = document.documentElement as FullscreenCapableElement;
  try {
    if (!document.fullscreenElement) {
      await (el.requestFullscreen
        ? el.requestFullscreen({ navigationUI: "hide" })
        : el.webkitRequestFullscreen?.());
    }
  } catch {
    // Refused (iPhone, or the gesture wasn't trusted). The game plays anyway.
  }
  try {
    // Only meaningful once fullscreen was granted; harmless otherwise.
    await (screen.orientation as unknown as LockableOrientation | undefined)?.lock?.("landscape");
  } catch {
    // Unsupported, or the device is in a rotation lock. Fall back to asking.
  }
}

/** Give the screen back. Unlocks the orientation first so we don't strand it. */
export async function exitImmersive(): Promise<void> {
  try {
    (screen.orientation as unknown as LockableOrientation | undefined)?.unlock?.();
  } catch {
    // never mind
  }
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
  } catch {
    // never mind
  }
}
