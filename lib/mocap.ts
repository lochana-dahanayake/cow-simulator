// Dances, from motion capture.
//
// Real human dances, already turned into cow and saved in public/dances/ as
// small files holding nothing but the cow's own motion. scripts/bake-dances.mjs
// makes them, and scripts/retarget.ts explains how a person becomes a cow. This
// file fetches them, deals them out, and plays the current one back.

import * as THREE from "three";
import { DANCE_PARTS, decodeDance, HEIGHTS, TURNS, type DanceData } from "./danceFile";
import type { PartName } from "./poses";
import { BACK_RIG } from "./locomotion";
import { pick } from "./reactions";

/** One dance, loaded and ready to play. */
export interface Dance extends DanceData {
  name: string;
}

// ---------------------------------------------------------------------------
// loading
// ---------------------------------------------------------------------------

const loaded = new Map<string, Promise<Dance | null>>();
let names: string[] | null = null;
let listing: Promise<string[]> | null = null;

/** Every dance there is, by file name without the extension. */
export function danceNames(): Promise<string[]> {
  listing ??= fetch("/dances/index.json")
    .then((r) => (r.ok ? r.json() : []))
    .then((list: string[]) => (names = list))
    .catch(() => (names = []));
  return listing;
}

export function loadDance(name: string): Promise<Dance | null> {
  let p = loaded.get(name);
  if (p) return p;
  p = fetch(`/dances/${name}.bin`)
    .then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.arrayBuffer();
    })
    .then((buf) => ({ name, ...decodeDance(buf) }))
    .catch((e) => {
      console.warn(`dance ${name} failed to load`, e);
      return null;
    });
  loaded.set(name, p);
  return p;
}

// ---------------------------------------------------------------------------
// which dance is on
// ---------------------------------------------------------------------------

let current: Dance | null = null;
let startedAt = 0;
/** Dances that have finished loading, by name. */
const ready = new Map<string, Dance>();

/** The dance clock: seconds, on the same clock the store's timers measure. */
function clock(): number {
  return performance.now() / 1000;
}

/**
 * Pick the next dance and start it — one of `prefer`, if any of those are
 * loaded. Returns how long it should run, in ms, or
 * 0 if none has loaded yet (the caller then falls back on the hand-made one).
 * Dealt like the lines are: every dance comes up once before any comes up twice.
 */
export function startDance(prefer?: string[]): number {
  if (ready.size === 0) {
    void danceNames().then(preloadAll);
    return 0;
  }
  const preferred = prefer ? [...ready.values()].filter((d) => prefer.includes(d.name)) : [];
  const d = preferred.length ? pick("title-dances", preferred) : pick("dances", [...ready.values()]);
  current = d;
  startedAt = clock();
  return danceLength(d) * 1000;
}

/** Load every dance in the background, so the first press is not a wait. */
export function preloadAll(list: string[] = names ?? []) {
  for (const n of list) {
    void loadDance(n).then((d) => {
      if (d) ready.set(n, d);
    });
  }
}

export function hasDances(): boolean {
  return ready.size > 0;
}

export function currentDance(): Dance | null {
  return current;
}

/** How long the current dance should run as a gag: a few loops of a short clip, one pass of a long one. */
export function danceLength(d: Dance): number {
  return d.duration < 4 ? d.duration * Math.ceil(8 / d.duration) : d.duration;
}

// ---------------------------------------------------------------------------
// playing it back
// ---------------------------------------------------------------------------

export interface CowTarget {
  /** Local rotation for every part the dance drives. */
  quat: Partial<Record<PartName, THREE.Quaternion>>;
  bodyPos: THREE.Vector3;
  /** How high the cow's lowest point should be off the ground. */
  low: number;
  /** Where along the loop's travel the cow should be, in its own space. */
  travel: THREE.Vector3;
}

const out: CowTarget = {
  quat: {},
  bodyPos: new THREE.Vector3(),
  low: 0,
  travel: new THREE.Vector3(),
};

const next = new THREE.Quaternion();

/** The cow's pose right now in the current dance, or null if none is on. */
export function sampleDance(): CowTarget | null {
  const d = current;
  if (!d) return null;
  const t = Math.max(0, clock() - startedAt);
  const at = ((t % d.duration) / d.duration) * (d.frames - 1);
  const a = Math.min(Math.floor(at), d.frames - 2);
  const mix = at - a;

  DANCE_PARTS.forEach((part, i) => {
    const o = a * TURNS + i * 4;
    // fromArray does not undo the int16 scaling, but normalizing does.
    const q = (out.quat[part] ??= new THREE.Quaternion()).fromArray(d.turns, o).normalize();
    q.slerp(next.fromArray(d.turns, o + TURNS).normalize(), mix);
  });

  const h = (k: number) => THREE.MathUtils.lerp(d.heights[a * HEIGHTS + k], d.heights[(a + 1) * HEIGHTS + k], mix);
  // The hips stay over the cow's own position, and everywhere the dancer's
  // hips go across the floor is handed back as travel instead — so it is the
  // whole cow that moves, fences and camera included, not just its body
  // wandering off from where the game thinks it is. Thriller crosses two
  // metres of stage; a cow body two metres from its own position walks
  // straight through the fence.
  out.bodyPos.set(0, BACK_RIG.hipY, BACK_RIG.hipZ).applyQuaternion(out.quat.body!).negate();
  out.bodyPos.y += h(0);
  out.low = h(1);
  const loops = Math.floor(t / d.duration);
  out.travel.set(h(2) + d.driftX * loops, 0, h(3) + d.driftZ * loops);
  return out;
}

// Dev only: `__dance("moonwalk")` puts a particular dance on, from the start.
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __dance?: (name: string) => Promise<boolean> }).__dance = async (name) => {
    const d = await loadDance(name);
    if (!d) return false;
    current = d;
    startedAt = clock();
    return true;
  };
}

if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __danceName?: () => string | null }).__danceName = () => current?.name ?? null;
}
