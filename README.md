<h1 align="center">🐄 The Cow</h1>

<p align="center"><b>It has opinions. You have hands.</b></p>

<p align="center">
  <a href="https://cow-app-xi.vercel.app"><img src="docs/the-cow.gif" width="640" alt="The cow leaps at the camera, dances on its hind legs, then complains to a police officer."></a>
</p>

<p align="center">
  <a href="https://cow-app-xi.vercel.app"><b>▶ Play it in your browser</b></a><br>
  <sub>Free. No sign-up, no download. Works on desktop and phones. Sound on.</sub>
</p>

A small 3D comedy game where you play as a cow. There is no score and no to-do list. Poke things and see what happens.

## Things you can do

- **Pet the cow.** It goes shy, then launches itself at your screen and leaves a lipstick mark.
- **Slap the cow.** Do it three times and it walks to the police station to report you.
- **Make it dance.** It knows nine dances, including the moonwalk and a headspin.
- **Gallop past the speed camera.** You will get a ticket. Three make you a wanted cow.
- **Bother the neighbours.** There are sheep, a bull, a scarecrow and somebody in the portaloo.

<table>
  <tr>
    <td width="50%"><img src="docs/complaint.jpg" alt="The cow complains to a police officer, who replies: Have you tried not standing there?"></td>
    <td width="50%"><img src="docs/kiss.jpg" alt="A large lipstick mark left on the screen after the cow kisses it."></td>
  </tr>
  <tr>
    <td align="center"><sub>The police are very helpful.</sub></td>
    <td align="center"><sub>You petted it. This is on you.</sub></td>
  </tr>
</table>

## Controls

| Desktop | Does | Phone |
| :--- | :--- | :--- |
| `W` `A` `S` `D` or arrows | Walk | Left thumb stick |
| `Shift` | Gallop | Push the stick to the edge |
| Mouse | Look around | Swipe the field |
| Scroll | Zoom | Pinch |
| `E` | Interact with what is nearby | Button appears when needed |
| `Q` / `F` / `R` | Pet / slap / dance | On-screen buttons |
| `M` / `H` | Sound / help | Buttons at the top right |

## How it works

**There are no 3D model, image or sound files behind the cow or its world.** Code builds them while the game loads. The one exception is the dance moves.

- **The body is one skin made from maths.** Simple shapes are blended into a single surface, then attached to a skeleton. See [`lib/sdf.ts`](lib/sdf.ts) and [`lib/cowBody.ts`](lib/cowBody.ts).
- **The walk is solved, not animated.** Each leg bends so its hoof lands where the stride needs it, which stops the feet sliding. See [`lib/locomotion.ts`](lib/locomotion.ts).
- **Slaps are physics.** A slap pushes a set of springs, and the head wobbles until they settle. See [`lib/physics.ts`](lib/physics.ts).
- **The dances are human motion capture on a cow.** Arms become front legs, and legs become hind legs. A script works that out ahead of time and saves only what the cow does. See [`scripts/retarget.ts`](scripts/retarget.ts).
- **The sound is synthesized live** with the Web Audio API. See [`lib/audio.ts`](lib/audio.ts) and [`lib/music.ts`](lib/music.ts).

Built with Next.js, TypeScript, three.js, React Three Fiber and Zustand.

## Run it yourself

You need Node.js 20.9 or newer.

```bash
git clone https://github.com/lochana-dahanayake/cow-simulator.git
cd cow-simulator
npm install
npm run dev
```

Then open <http://localhost:3000>.

### Adding a dance

The nine dances are ready to play, so you only need this to add or change one.

1. Download an animation from [Mixamo](https://www.mixamo.com) as FBX and put it in a folder called `mocap/`.
2. Run `node scripts/bake-dances.mjs` (needs Node.js 22.15 or newer). It writes a small file to `public/dances/`.
3. Give it music and lines in [`lib/danceInfo.ts`](lib/danceInfo.ts).

Git ignores `mocap/`. Please keep it that way: Adobe lets you use Mixamo animations inside a game, but not share the files on their own.

## Found a bug, or have an idea for the cow?

[Open an issue](https://github.com/lochana-dahanayake/cow-simulator/issues). Bad ideas are especially welcome.

If the cow made you laugh, a ⭐ helps other people find it.

## License

The code is under the [MIT License](LICENSE). The dance files in `public/dances/` are **not** covered by it. They were made from [Mixamo](https://www.mixamo.com) animations and are included only as part of this game, under [Adobe's terms](https://www.adobe.com/legal/terms.html). To use those dances in something else, get them from Mixamo yourself.
