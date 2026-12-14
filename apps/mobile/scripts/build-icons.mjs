/*
 * Builds the app icons and splash image from the EstateOS mark (the web's src/app/icon.svg:
 * three white bars on brand teal). Run from the repository root after changing the mark:
 *
 *   node apps/mobile/scripts/build-icons.mjs
 *
 * Uses sharp, which the web app already installs. Writes:
 *   assets/images/icon.png                     1024 px, full bleed (stores and older iOS)
 *   assets/images/android-icon-background.png  adaptive icon background (brand gradient)
 *   assets/images/android-icon-foreground.png  adaptive icon bars, inside Android's safe circle
 *   assets/images/android-icon-monochrome.png  themed (Material You) icon bars
 *   assets/images/splash-icon.png              the rounded mark for the splash screen
 *   assets/expo.icon/Assets/estateos-bars.svg  the bars for the iOS 26 Liquid Glass icon
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const images = join(root, "assets", "images");
const TEAL_LIGHT = "#12a483";
const TEAL = "#087563";

/** The bars on the web mark's 64-unit grid. */
const BARS = [
  { x: 15, y: 31, height: 19 },
  { x: 28, y: 14, height: 36 },
  { x: 41, y: 24, height: 26 },
];
const BAR_WIDTH = 9;
const BAR_RADIUS = 2;

/** The bars, scaled by `scale` around the mark's centre, as SVG rects. */
function bars(scale, fill = "#ffffff") {
  const shift = (1 - scale) * 32;
  return BARS.map(bar => `<rect x="${shift + bar.x * scale}" y="${shift + bar.y * scale}" width="${BAR_WIDTH * scale}" height="${bar.height * scale}" rx="${BAR_RADIUS * scale}" fill="${fill}"/>`).join("");
}

const gradient = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${TEAL_LIGHT}"/><stop offset="1" stop-color="${TEAL}"/></linearGradient></defs>`;

async function png(svg, size, file) {
  await sharp(Buffer.from(svg), { density: 72 * (size / 64) }).resize(size, size).png().toFile(join(images, file));
  console.log(`wrote ${file} (${size} px)`);
}

const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`;

// Full-bleed icon: the platforms round the corners themselves.
await png(svg(`${gradient}<rect width="64" height="64" fill="url(#g)"/>${bars(1)}`), 1024, "icon.png");
// Android adaptive icon: only the central 61% is always visible, so the bars are drawn at 72%.
await png(svg(`${gradient}<rect width="64" height="64" fill="url(#g)"/>`), 512, "android-icon-background.png");
await png(svg(bars(0.72)), 512, "android-icon-foreground.png");
await png(svg(bars(0.72)), 432, "android-icon-monochrome.png");
// Splash: the mark as the web shows it, a rounded tile.
await png(svg(`${gradient}<rect width="64" height="64" rx="17" fill="url(#g)"/>${bars(1)}`), 512, "splash-icon.png");

// iOS 26 icon layer: the bars at the size Icon Composer places them on its 1024 pt canvas.
const unit = 16;
const left = BARS[0].x;
const top = Math.min(...BARS.map(bar => bar.y));
const bottom = Math.max(...BARS.map(bar => bar.y + bar.height));
const width = (BARS[2].x + BAR_WIDTH - left) * unit;
const height = (bottom - top) * unit;
const layer = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" xmlns="http://www.w3.org/2000/svg">\n${BARS.map(bar => `<rect x="${(bar.x - left) * unit}" y="${(bar.y - top) * unit}" width="${BAR_WIDTH * unit}" height="${bar.height * unit}" rx="${BAR_RADIUS * unit}" fill="white"/>`).join("\n")}\n</svg>\n`;
const layerPath = join(root, "assets", "expo.icon", "Assets", "estateos-bars.svg");
mkdirSync(dirname(layerPath), { recursive: true });
writeFileSync(layerPath, layer);
console.log("wrote expo.icon/Assets/estateos-bars.svg");
