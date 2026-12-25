---
title: "The dances ship as the cow's own motion, and the Mixamo recordings stay out of the repo"
author: Lochana
date: 2026-12-25
branch: farm-pass
cost: { minutes: 14, tokens: 163552 }
id: l-4f9587a0
scope: repo
status: active
src: agent
touches:
  - lib/mocap.ts
---

## Decided
- The Mixamo recordings are kept on the owner's computer only. The repo and the site carry small baked files holding the cow's finished motion instead of a human skeleton.
- Why: Adobe's General Terms (3.6, effective 3 Oct 2025) allow its content, changed or not, inside a product you made, but never on a stand-alone basis. Mixamo's own extra terms only add a ban on training AI with it. Baking the cow's motion rather than a trimmed human skeleton keeps it clearly part of the game.
- The MIT license does not cover the baked dances, and the README says so.
- The recordings live outside the public folder. Left there, a local build would serve them, and switching to an old commit and back would delete them.

## Tried and ruled out
- Baking at 30 or 60 frames a second: some recordings have finer keys, and a leg passing straight behind the cow whips round in a few hundredths of a second. The knee came out over 100 degrees wrong for an instant. 120 brings the worst case under 7.
- Comparing old and new by screenshots alone: clouds, camera and start position differ between runs. Use a fake clock, a fixed random seed and an old-against-old run to know the noise.

## Watch out
- Adobe's Mixamo FAQ page refuses automated reading, so its wording was only seen second-hand. No Adobe statement was found on whether a public repo counts as part of the game.
- Changing the cow's leg proportions or resting angles means baking again, or the dances go stale without any error.
- The recordings are still in the git history.

In the code:
- mocap/*.fbx (gitignored), public/dances/*.bin, scripts/bake-dances.mjs, scripts/retarget.ts (FPS, restQuat), lib/danceFile.ts, lib/mocap.ts
- node scripts/bake-dances.mjs
