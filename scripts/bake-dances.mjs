// Bakes the Mixamo recordings in mocap/ into the dances the game plays:
//
//   node scripts/bake-dances.mjs
//
// Put a Mixamo FBX (any character, "without skin" is enough) in mocap/ and run
// this. Each one becomes public/dances/<name>.bin, holding only what the cow
// does. The FBX files must never be committed: Adobe lets us put its motion in
// a game, but not hand out the files themselves. mocap/ is gitignored for that.
//
// Run it again after changing scripts/retarget.ts or the cow's leg proportions
// in lib/locomotion.ts, because both are baked in.
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// The game's own files are TypeScript with extensionless imports; let node read them.
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith(".") && !path.extname(spec)) return next(`${spec}.ts`, ctx);
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (!url.endsWith(".ts")) return next(url, ctx);
    const { outputText } = ts.transpileModule(fs.readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});

const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");
const { bake } = await import("./retarget.ts");

const from = path.join(process.cwd(), "mocap");
const to = path.join(process.cwd(), "public", "dances");
const files = fs.existsSync(from) ? fs.readdirSync(from).filter((f) => f.toLowerCase().endsWith(".fbx")).sort() : [];
if (!files.length) {
  console.error("No FBX files in mocap/. Nothing was changed.");
  process.exit(1);
}
fs.mkdirSync(to, { recursive: true });
for (const file of files) {
  const name = file.slice(0, -4);
  const fbx = fs.readFileSync(path.join(from, file));
  const root = new FBXLoader().parse(fbx.buffer.slice(fbx.byteOffset, fbx.byteOffset + fbx.byteLength), "");
  const baked = Buffer.from(bake(name, root));
  fs.writeFileSync(path.join(to, `${name}.bin`), baked);
  console.log(`${name}: ${Math.round(fbx.length / 1024)} KB -> ${Math.round(baked.length / 1024)} KB`);
}
await import("./dance-index.mjs");
