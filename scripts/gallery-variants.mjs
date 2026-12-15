// Pre-sized WebP variants of public/images/gallery/*.webp for the custom image loader (lib/image-loader.ts),
// so pages never wait on the on-demand optimizer. Only widths below the original are written; the loader
// serves the original file for anything larger. Run after adding or replacing a photo:
//   node scripts/gallery-variants.mjs
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const WIDTHS = [256, 384, 640, 828];
const dir = path.join(process.cwd(), "public/images/gallery");
const manifest = {};
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".webp")).sort()) {
  const { width } = await sharp(path.join(dir, f)).metadata();
  manifest[f] = WIDTHS.filter((w) => w < width);
  for (const w of manifest[f]) {
    const out = path.join(dir, "w", String(w), f);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await sharp(path.join(dir, f)).resize({ width: w }).webp({ quality: 74 }).toFile(out);
  }
}
fs.writeFileSync(path.join(process.cwd(), "lib/gallery-variants.json"), JSON.stringify(manifest, null, 1) + "\n");
console.log("done");
