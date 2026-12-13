// Draws the PNG icons the web app manifest and iOS need (public/icon-*.png, apple-touch-icon.png) from the same
// mark as src/app/icon.svg. Run again only if the mark changes:  node scripts/make-pwa-icons.mjs
import sharp from "sharp";

const BG = "#4f46e5";
const GLYPH = `<g fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5"/></g>`;

/** The mark on a square of the app's colour of `size` px. `glyph` is the share of the square the 24-unit drawing fills; `radius` rounds the square (0 = full bleed). */
function icon(size, glyph, radius) {
  const g = size * glyph;
  const o = (size - g) / 2;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="${BG}"/><g transform="translate(${o} ${o}) scale(${g / 24})">${GLYPH}</g></svg>`,
  );
}

const out = [
  ["public/icon-192.png", 192, 0.625, 192 * 0.22],
  ["public/icon-512.png", 512, 0.625, 512 * 0.22],
  // Android crops "maskable" icons to a circle or squircle: the mark stays inside the central 60 %.
  ["public/icon-maskable-512.png", 512, 0.5, 0],
  // iOS rounds the corners itself.
  ["public/apple-touch-icon.png", 180, 0.625, 0],
];
for (const [file, size, glyph, radius] of out) await sharp(icon(size, glyph, radius), { density: 300 }).resize(size, size).png().toFile(file);
console.log(out.map(([f]) => f).join("\n"));
