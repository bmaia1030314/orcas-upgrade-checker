/**
 * Prepack script — runs before `npm pack` and `npm publish`.
 * 
 * 1. Builds the Next.js app with standalone output
 * 2. Copies .next/static into .next/standalone/.next/static
 * 3. Copies public/ into .next/standalone/public (if it exists)
 */

import { execSync } from "child_process";
import { cpSync, existsSync, mkdirSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

function log(msg) {
  console.log(`[prepack] ${msg}`);
}

// 1. Build
log("Building Next.js (standalone output)...");
execSync("npm run build", { cwd: root, stdio: "inherit" });

// 2. Copy static assets into standalone
const staticSrc = resolve(root, ".next", "static");
const staticDest = resolve(root, ".next", "standalone", ".next", "static");

if (existsSync(staticSrc)) {
  log("Copying .next/static → .next/standalone/.next/static");
  mkdirSync(staticDest, { recursive: true });
  cpSync(staticSrc, staticDest, { recursive: true });
} else {
  log("Warning: .next/static not found — build may be incomplete");
}

// 3. Copy public/ into standalone (if present)
const publicSrc = resolve(root, "public");
const publicDest = resolve(root, ".next", "standalone", "public");

if (existsSync(publicSrc)) {
  log("Copying public/ → .next/standalone/public");
  mkdirSync(publicDest, { recursive: true });
  cpSync(publicSrc, publicDest, { recursive: true });
} else {
  log("No public/ directory — skipping");
}

log("Done ✓");
