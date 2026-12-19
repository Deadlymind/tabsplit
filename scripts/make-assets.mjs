// Generates the Open Graph image and the PNG app icons in `public/`.
// Run with: node scripts/make-assets.mjs
// Uses sharp, which is installed alongside Next.js. All artwork is drawn here.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "public");
await mkdir(out, { recursive: true });

const LIME = "#b4f03c";
const INK = "#17260a";
const PAPER = "#faf9f5";
const DARK = "#161922";

/** The logo mark on a 32-unit grid: a receipt cut in two. */
const mark = (bg, fg) => `
  <path d="M7.5 6.5h7.25v17.5l-1.81-1.6-1.81 1.6-1.82-1.6-1.81 1.6z" fill="${fg}"/>
  <path d="M17.25 8.5h7.25V26l-1.81-1.6-1.81 1.6-1.82-1.6-1.81 1.6z" fill="${fg}"/>
  <path d="M9.6 10.4h3.1M9.6 13.6h3.1M9.6 16.8h1.8M19.3 12.4h3.1M19.3 15.6h3.1M19.3 18.8h1.8" stroke="${bg}" stroke-width="1.5" stroke-linecap="round"/>`;

const icon = (size, { radius, scale }) => {
  const inner = 32 * scale;
  const offset = (32 - inner) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="${radius}" fill="${LIME}"/>
  <g transform="translate(${offset} ${offset}) scale(${scale})">${mark(LIME, INK)}</g>
</svg>`;
};

await sharp(Buffer.from(icon(192, { radius: 8, scale: 1 }))).png().toFile(path.join(out, "icon-192.png"));
await sharp(Buffer.from(icon(512, { radius: 8, scale: 1 }))).png().toFile(path.join(out, "icon-512.png"));
// Maskable: full-bleed background with the mark inside the safe zone.
await sharp(Buffer.from(icon(512, { radius: 0, scale: 0.72 }))).png().toFile(path.join(out, "icon-maskable.png"));
await sharp(Buffer.from(icon(180, { radius: 0, scale: 0.86 }))).png().toFile(path.join(out, "apple-touch-icon.png"));

// Open Graph image, 1200 × 630 -------------------------------------------------------------
const font = "Segoe UI, Helvetica Neue, Arial, sans-serif";
const mono = "Consolas, Menlo, monospace";
const lines = [
  ["Apartment, 3 nights", "642.00"],
  ["Seafood dinner", "133.48"],
  ["Hire car to Sintra", "97.00"],
];
// Name, bar offset from the centre line (negative: owes) and bar width, in pixels.
const balances = [
  ["Maya", 0, 105, "#1f8a5b"],
  ["Jonas", 0, 50, "#1f8a5b"],
  ["Priya", -30, 30, "#d14b34"],
  ["Theo", -125, 125, "#d14b34"],
];
let teeth = "";
for (let x = 0; x < 400; x += 20) teeth += `l10 -12 l10 12 `;
const receipt = `
  <g transform="translate(730 78) rotate(-3 200 240)">
    <path d="M0 0 h400 v470 ${teeth.replace(/l10 -12 l10 12 /g, "l-10 12 l-10 -12 ")} z" fill="#ffffff"/>
    <text x="200" y="62" text-anchor="middle" font-family="${font}" font-size="28" font-weight="800" fill="${DARK}">Lisbon long weekend</text>
    <text x="200" y="90" text-anchor="middle" font-family="${font}" font-size="15" letter-spacing="3" fill="#7b7f8c">4 PEOPLE · EUR</text>
    <path d="M30 116 H370" stroke="#b9bcc6" stroke-width="2" stroke-dasharray="6 6"/>
    ${lines
      .map(
        ([label, amount], i) => `
    <text x="30" y="${156 + i * 40}" font-family="${font}" font-size="20" font-weight="600" fill="${DARK}">${label}</text>
    <text x="370" y="${156 + i * 40}" text-anchor="end" font-family="${mono}" font-size="20" fill="${DARK}">${amount}</text>`,
      )
      .join("")}
    <path d="M30 262 H370" stroke="#b9bcc6" stroke-width="2" stroke-dasharray="6 6"/>
    ${balances
      .map(
        ([name, offset, width, color], i) => `
    <text x="30" y="${300 + i * 32}" font-family="${font}" font-size="19" fill="${DARK}">${name}</text>
    <rect x="${220 + offset}" y="${286 + i * 32}" width="${width}" height="14" rx="7" fill="${color}"/>`,
      )
      .join("")}
    <path d="M220 278 V404" stroke="#b9bcc6" stroke-width="1.5"/>
    <rect x="30" y="412" width="340" height="40" rx="10" fill="${LIME}"/>
    <text x="200" y="438" text-anchor="middle" font-family="${font}" font-size="18" font-weight="700" fill="${INK}">3 payments settle everything</text>
  </g>`;

let rules = "";
for (let y = 42; y < 630; y += 42) rules += `<path d="M0 ${y} H1200" stroke="#ffffff" stroke-opacity="0.045"/>`;

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${DARK}"/>
  ${rules}
  <g transform="translate(72 70) scale(2.25)">
    <rect width="32" height="32" rx="8" fill="${LIME}"/>${mark(LIME, INK)}
  </g>
  <text x="162" y="122" font-family="${font}" font-size="44" font-weight="800" fill="${PAPER}">TabSplit</text>
  <text x="72" y="270" font-family="${font}" font-size="76" font-weight="800" fill="${PAPER}">Split the tab,</text>
  <rect x="62" y="296" width="610" height="96" rx="16" fill="${LIME}"/>
  <text x="80" y="366" font-family="${font}" font-size="68" font-weight="800" fill="${INK}">not the friendship.</text>
  <text x="72" y="462" font-family="${font}" font-size="29" fill="#c3c6d1">Free group expense splitter for trips,</text>
  <text x="72" y="502" font-family="${font}" font-size="29" fill="#c3c6d1">flatmates and shared bills.</text>
  <text x="72" y="566" font-family="${font}" font-size="23" fill="${LIME}">No account · runs in your browser · your data stays on your device</text>
  ${receipt}
</svg>`;

await sharp(Buffer.from(og)).png({ compressionLevel: 9 }).toFile(path.join(out, "og.png"));
console.log("Wrote og.png, icon-192.png, icon-512.png, icon-maskable.png and apple-touch-icon.png to public/");
