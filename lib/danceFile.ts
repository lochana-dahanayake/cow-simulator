// The file format for a baked dance, shared by the script that writes them
// (scripts/bake-dances.mjs) and the game that plays them (lib/mocap.ts).
//
// A dance is the COW's motion, already worked out: one rotation for each part it
// drives, plus how high the hips and the lowest point are and how far it has
// travelled. The human skeleton it came from is not in here.
//
//   header   4 x float32   duration, frame count, drift x, drift z
//   heights  4 x float32   per frame: hip height, low, travel x, travel z
//   turns   56 x int16     per frame: 14 quaternions, xyzw, scaled by 32767

import type { PartName } from "./poses";

/** The parts a dance drives. Everything else (ears, tail, jaw) keeps its own motion. */
export const DANCE_PARTS: PartName[] = [
  "body", "head",
  "legFL", "kneeFL", "shinFL", "legFR", "kneeFR", "shinFR",
  "legBL", "kneeBL", "shinBL", "legBR", "kneeBR", "shinBR",
];

export const TURNS = DANCE_PARTS.length * 4;
export const HEIGHTS = 4;
const HEADER = 4;

export interface DanceData {
  /** Seconds in one loop. Frames are evenly spaced from the start to the very end of it. */
  duration: number;
  frames: number;
  /** How far one loop carries the cow, in metres. */
  driftX: number;
  driftZ: number;
  heights: Float32Array;
  turns: Int16Array;
}

export function encodeDance(d: DanceData): ArrayBuffer {
  const buf = new ArrayBuffer((HEADER + d.heights.length) * 4 + d.turns.length * 2);
  new Float32Array(buf, 0, HEADER).set([d.duration, d.frames, d.driftX, d.driftZ]);
  new Float32Array(buf, HEADER * 4, d.heights.length).set(d.heights);
  new Int16Array(buf, (HEADER + d.heights.length) * 4).set(d.turns);
  return buf;
}

export function decodeDance(buf: ArrayBuffer): DanceData {
  const [duration, frames, driftX, driftZ] = new Float32Array(buf, 0, HEADER);
  const size = (HEADER + frames * HEIGHTS) * 4 + frames * TURNS * 2;
  if (!(duration > 0) || !(frames > 1) || buf.byteLength !== size) throw new Error("not a baked dance");
  return {
    duration,
    frames,
    driftX,
    driftZ,
    heights: new Float32Array(buf, HEADER * 4, frames * HEIGHTS),
    turns: new Int16Array(buf, (HEADER + frames * HEIGHTS) * 4, frames * TURNS),
  };
}
