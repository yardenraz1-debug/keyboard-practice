// Draw the app icon (piano keys with a music note, in the soft pastel theme) and export PNGs: node scripts/make-icons.mjs
import sharp from "sharp";
import { writeFileSync } from "node:fs";

const keys = (scale = 1) => {
  // 5 white keys with 3 black keys between them (a C-D-E / F-G pattern).
  const white = [0, 1, 2, 3, 4]
    .map((i) => `<rect x="${116 + i * 56}" y="250" width="52" height="150" rx="8" fill="#ffffff"/>`)
    .join("");
  const black = [0, 1, 3]
    .map((i) => `<rect x="${152 + i * 56}" y="250" width="32" height="92" rx="5" fill="#3a2530"/>`)
    .join("");
  return `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <rect x="106" y="240" width="300" height="170" rx="16" fill="#a8325a"/>
    ${white}${black}
    <path d="M300 104v108" stroke="#ffffff" stroke-width="14" stroke-linecap="round"/>
    <path d="M300 104c24 6 44 18 52 40" stroke="#ffffff" stroke-width="14" stroke-linecap="round" fill="none"/>
    <ellipse cx="278" cy="214" rx="28" ry="21" transform="rotate(-20 278 214)" fill="#ffffff"/>
  </g>`;
};

const svg = (rounded, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="#e07a98"/>
  ${keys(scale)}
</svg>`;

const out = async (s, size, file) => writeFileSync(file, await sharp(Buffer.from(s)).resize(size, size).png().toBuffer());
await out(svg(true, 1), 192, "public/icons/icon-192.png");
await out(svg(true, 1), 512, "public/icons/icon-512.png");
// Maskable: full-bleed background, artwork inside the safe zone.
await out(svg(false, 0.8), 512, "public/icons/maskable-512.png");
// iPhone home screen icon: no transparency, iOS rounds the corners itself.
await out(svg(false, 1), 180, "src/app/apple-icon.png");
await out(svg(true, 1), 64, "src/app/icon.png");
console.log("icons written");
