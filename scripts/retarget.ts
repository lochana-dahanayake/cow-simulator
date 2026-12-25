// Turns a recording of a human dancer into a cow. Runs only when baking (see
// bake-dances.mjs); the game itself plays the result and never sees a person.
//
// The cow is not a person, so this is not a bone-for-bone copy. It is a mapping
// of DIRECTIONS, which does not care that the two skeletons have different
// proportions or different resting poses:
//
//   - the cow's body points the way the dancer's torso points (hips to neck),
//     leaning forward the way the cow does when it rears up anyway;
//   - each segment of a front leg points the way the matching piece of the
//     dancer's arm points, so the hooves become hands;
//   - each segment of a hind leg points the way the dancer's thigh and shin do;
//   - the head turns the way the dancer's head turns.
//
// Then the whole cow is lifted or lowered so its lowest point is as high off the
// ground as the dancer's lowest point — feet in a moonwalk, the head in a
// headspin — and any distance the dancer travels (a moonwalk goes backwards)
// moves the cow through the world.

import * as THREE from "three";
import { DANCE_PARTS, encodeDance, HEIGHTS, TURNS } from "../lib/danceFile";
import { BACK_REST, FRONT_REST, STAND_HIP_Y, STAND_TILT } from "../lib/locomotion";
import type { PartName } from "../lib/poses";

/** One recording, loaded and ready to sample. */
interface Recording {
  duration: number;
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  joints: Record<Joint, THREE.Object3D>;
  /** The head's world rotation in the rest (T) pose, to measure turns from. */
  headBind: THREE.Quaternion;
  /** Hip height and lowest point in the rest pose, in the file's units. */
  hip0: number;
  low0: number;
  /** Where the hips are at the start of the loop, and how far they go in one loop. */
  start: THREE.Vector3;
  drift: THREE.Vector3;
}

const JOINTS = {
  hips: "Hips",
  chest: "Spine2",
  neck: "Neck",
  head: "Head",
  headTop: "HeadTop_End",
  lArm: "LeftArm",
  lFore: "LeftForeArm",
  lHand: "LeftHand",
  lFinger: "LeftHandMiddle1",
  rArm: "RightArm",
  rFore: "RightForeArm",
  rHand: "RightHand",
  rFinger: "RightHandMiddle1",
  lThigh: "LeftUpLeg",
  lKnee: "LeftLeg",
  lFoot: "LeftFoot",
  lToe: "LeftToeBase",
  rThigh: "RightUpLeg",
  rKnee: "RightLeg",
  rFoot: "RightFoot",
  rToe: "RightToeBase",
} as const;
type Joint = keyof typeof JOINTS;

/** The points that can touch the ground, for keeping the cow on it. */
const CONTACTS: Joint[] = ["lToe", "rToe", "lFoot", "rFoot", "lHand", "rHand", "headTop", "head", "lKnee", "rKnee", "lFore", "rFore", "hips", "chest"];

export function prepare(name: string, root: THREE.Object3D): Recording {
  const clip = root.animations[0];
  if (!clip) throw new Error(`${name}: no animation in the file`);
  const joints = {} as Record<Joint, THREE.Object3D>;
  for (const [key, bone] of Object.entries(JOINTS)) {
    // Mixamo names its bones "mixamorig:Hips"; three strips the colon.
    const o = root.getObjectByName(`mixamorig${bone}`) ?? root.getObjectByName(`mixamorig:${bone}`);
    if (!o) throw new Error(`${name}: no ${bone} bone`);
    joints[key as Joint] = o;
  }
  // The bones sit in the rest pose until the clip is played.
  root.updateMatrixWorld(true);
  const headBind = joints.head.getWorldQuaternion(new THREE.Quaternion());
  const hip0 = joints.hips.getWorldPosition(new THREE.Vector3()).y;
  const low0 = lowest(joints);

  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(clip).play();
  const dance: Recording = {
    duration: clip.duration,
    root,
    mixer,
    joints,
    headBind,
    hip0,
    low0,
    start: new THREE.Vector3(),
    drift: new THREE.Vector3(),
  };
  dance.start.copy(hipsAt(dance, 0));
  dance.drift.copy(hipsAt(dance, clip.duration - 1e-3)).sub(dance.start);
  dance.drift.y = 0;
  return dance;
}

const tmp = new THREE.Vector3();

function lowest(joints: Record<Joint, THREE.Object3D>): number {
  let low = Infinity;
  for (const j of CONTACTS) low = Math.min(low, joints[j].getWorldPosition(tmp).y);
  return low;
}

function play(d: Recording, t: number) {
  d.mixer.setTime(((t % d.duration) + d.duration) % d.duration);
  d.root.updateMatrixWorld(true);
}

function hipsAt(d: Recording, t: number): THREE.Vector3 {
  play(d, t);
  return d.joints.hips.getWorldPosition(new THREE.Vector3());
}

// ---------------------------------------------------------------------------
// the retarget
// ---------------------------------------------------------------------------

interface CowPose {
  /** Local rotation for every part the dance drives. */
  quat: Partial<Record<PartName, THREE.Quaternion>>;
  /** How high the cow's hips are. */
  hip: number;
  /** How high the cow's lowest point should be off the ground. */
  low: number;
  /** How far across the floor it has gone since the loop began, in its own space. */
  travel: THREE.Vector3;
}

/** How tall the cow is (at the hip, reared up) against how tall the dancer is. */
function scaleOf(d: Recording): number {
  return STAND_HIP_Y / d.hip0;
}

/** How far a hind leg kinks at the hock, either side of the dancer's shin. */
const HOCK = 0.32;

const P = Object.fromEntries(Object.keys(JOINTS).map((k) => [k, new THREE.Vector3()])) as Record<Joint, THREE.Vector3>;
const DOWN = new THREE.Vector3(0, -1, 0);

const out: CowPose = {
  quat: {},
  hip: 0,
  low: 0,
  travel: new THREE.Vector3(),
};

const v1 = new THREE.Vector3();
const lat = new THREE.Vector3();
const up = new THREE.Vector3();
const fwd = new THREE.Vector3();
const basis = new THREE.Matrix4();
const qTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), STAND_TILT);
const qBody = new THREE.Quaternion();
const qHead = new THREE.Quaternion();
const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();

/** The angle each part rests at, which must match `BASE` in components/Cow.tsx. */
function restQuat(name: PartName): THREE.Quaternion {
  const leg = name.includes("F") ? FRONT_REST : BACK_REST;
  const x = name.startsWith("leg") ? leg.hip : name.startsWith("knee") ? leg.knee : leg.shin;
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), x);
}

function slot(name: PartName): THREE.Quaternion {
  return (out.quat[name] ??= new THREE.Quaternion());
}

/**
 * Aim a chain of bones down a list of directions. Each bone hangs along its own
 * -y; it is swung, from its resting rotation, by the smallest turn that points
 * it where the dancer's matching bone points. `parent` is the world rotation of
 * whatever the chain hangs off.
 */
function aimChain(parent: THREE.Quaternion, parts: PartName[], dirs: THREE.Vector3[]) {
  qa.copy(parent);
  parts.forEach((name, i) => {
    const world = qb.copy(qa).multiply(restQuat(name));
    const now = v1.copy(DOWN).applyQuaternion(world);
    const swing = new THREE.Quaternion().setFromUnitVectors(now, dirs[i]);
    world.premultiply(swing);
    slot(name).copy(qa).invert().multiply(world);
    qa.copy(world);
  });
}

/** The cow's pose at `t` seconds into a recording, with the travel measured from the start of the loop. */
export function retarget(d: Recording, t: number): CowPose {
  play(d, t);
  for (const k of Object.keys(JOINTS) as Joint[]) d.joints[k].getWorldPosition(P[k]);
  const s = scaleOf(d);

  // --- the body: hips-to-neck is the cow's spine -----------------------------
  up.subVectors(P.neck, P.hips).normalize();
  lat.subVectors(P.lThigh, P.rThigh).add(v1.subVectors(P.lArm, P.rArm)).normalize();
  fwd.crossVectors(lat, up).normalize();
  lat.crossVectors(up, fwd);
  basis.makeBasis(lat, up, fwd);
  qBody.setFromRotationMatrix(basis).multiply(qTilt);
  slot("body").copy(qBody);

  // The hips stay over the cow's own position, and everywhere the dancer's
  // hips go across the floor is handed back as travel instead — so it is the
  // whole cow that moves, fences and camera included, not just its body
  // wandering off from where the game thinks it is. Thriller crosses two
  // metres of stage; a cow body two metres from its own position walks
  // straight through the fence.
  out.hip = STAND_HIP_Y + (P.hips.y - d.hip0) * s;
  out.travel.subVectors(P.hips, d.start).multiplyScalar(s);
  out.travel.y = 0;

  // --- the head ------------------------------------------------------------
  d.joints.head.getWorldQuaternion(qHead).multiply(qa.copy(d.headBind).invert());
  slot("head").copy(qBody).invert().multiply(qHead);

  // --- arms: the cow's +x side is the dancer's left ------------------------
  const dir = (a: Joint, b: Joint) => new THREE.Vector3().subVectors(P[b], P[a]).normalize();
  aimChain(qBody, ["legFR", "kneeFR", "shinFR"], [dir("lArm", "lFore"), dir("lFore", "lHand"), dir("lHand", "lFinger")]);
  aimChain(qBody, ["legFL", "kneeFL", "shinFL"], [dir("rArm", "rFore"), dir("rFore", "rHand"), dir("rHand", "rFinger")]);

  // --- legs: thigh, then the shin split into the cow's two lower bones, kinked
  // back at the hock the way a cow's hind leg is ---------------------------
  const shin = (a: Joint, b: Joint, k: number) => dir(a, b).applyAxisAngle(lat, k);
  aimChain(qBody, ["legBR", "kneeBR", "shinBR"], [dir("lThigh", "lKnee"), shin("lKnee", "lFoot", HOCK), shin("lKnee", "lFoot", -HOCK)]);
  aimChain(qBody, ["legBL", "kneeBL", "shinBL"], [dir("rThigh", "rKnee"), shin("rKnee", "rFoot", HOCK), shin("rKnee", "rFoot", -HOCK)]);

  let low = Infinity;
  for (const j of CONTACTS) low = Math.min(low, P[j].y);
  out.low = Math.max(0, (low - d.low0) * s);
  return out;
}

// ---------------------------------------------------------------------------
// baking
// ---------------------------------------------------------------------------

/**
 * Four times the usual 30, because a leg passing straight behind the cow whips
 * round in a few hundredths of a second (freezes, 5.2 s in). At 30 those moments
 * came out more than 100 degrees wrong; at 120 the worst anywhere is 7.
 */
const FPS = 120;

/** Play a recording through once and write down what the cow does. */
export function bake(name: string, root: THREE.Object3D): ArrayBuffer {
  const d = prepare(name, root);
  const s = scaleOf(d);
  const frames = Math.round(d.duration * FPS) + 1;
  const heights = new Float32Array(frames * HEIGHTS);
  const turns = new Int16Array(frames * TURNS);
  const prev = DANCE_PARTS.map(() => new THREE.Quaternion(0, 0, 0, 0));
  for (let f = 0; f < frames; f++) {
    // The very end of the loop is also its beginning, so stop just short of it.
    const pose = retarget(d, Math.min((f / (frames - 1)) * d.duration, d.duration - 1e-5));
    heights.set([pose.hip, pose.low, pose.travel.x, pose.travel.z], f * HEIGHTS);
    DANCE_PARTS.forEach((part, i) => {
      const q = pose.quat[part]!.normalize();
      // q and -q are the same turn; keep to one side so frames blend the short way.
      if (q.dot(prev[i]) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      prev[i].copy(q);
      turns.set([q.x, q.y, q.z, q.w].map((v) => Math.round(v * 32767)), f * TURNS + i * 4);
    });
  }
  return encodeDance({ duration: d.duration, frames, driftX: d.drift.x * s, driftZ: d.drift.z * s, heights, turns });
}
