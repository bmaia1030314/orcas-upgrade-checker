#!/usr/bin/env node

import { execSync, spawn } from "child_process";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { existsSync } from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(__dirname, "..");

const APP_NAME = "Orcas Upgrade Checker";
const DEFAULT_PORT = 3000;

// ── Helpers ────────────────────────────────────────────────────────────

function printBanner() {
  console.log(`
╔══════════════════════════════════════════════╗
║         🐳 ${APP_NAME}          ║
║   Azure Database Upgrade Readiness Tool      ║
╚══════════════════════════════════════════════╝
`);
}

function printHelp() {
  console.log(`Usage: orcas-upgrade-checker [options]

Options:
  --port, -p <number>   Port to listen on (default: ${DEFAULT_PORT}, or PORT env var)
  --help, -h            Show this help message

Prerequisites:
  1. Node.js 18 or later
  2. Azure CLI installed (https://aka.ms/install-azure-cli)
  3. Logged in: az login

Examples:
  npx orcas-upgrade-checker
  npx orcas-upgrade-checker --port 8080
  PORT=8080 npx orcas-upgrade-checker
`);
}

function fatal(message) {
  console.error(`\n❌ ${message}\n`);
  process.exit(1);
}

function parsePort(args) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--port" || args[i] === "-p") {
      const val = parseInt(args[i + 1], 10);
      if (isNaN(val) || val < 1 || val > 65535) {
        fatal(`Invalid port: ${args[i + 1]}`);
      }
      return val;
    }
  }
  return parseInt(process.env.PORT, 10) || DEFAULT_PORT;
}

// ── Preflight checks ──────────────────────────────────────────────────

function checkNodeVersion() {
  const [major] = process.versions.node.split(".").map(Number);
  if (major < 18) {
    fatal(
      `Node.js 18+ is required (current: ${process.versions.node}).\n` +
        `   Download: https://nodejs.org`
    );
  }
}

function checkAzureCli() {
  try {
    execSync("az version", { stdio: "pipe", timeout: 10_000 });
  } catch {
    fatal(
      `Azure CLI is not installed or not in PATH.\n\n` +
        `   Install: https://aka.ms/install-azure-cli\n` +
        `   Then run: az login`
    );
  }
}

function checkAzureLogin() {
  try {
    const out = execSync("az account show --output json", {
      stdio: "pipe",
      timeout: 15_000,
    });
    const account = JSON.parse(out.toString());
    console.log(
      `✅ Azure CLI authenticated (${account.user?.name || "unknown"}, subscription: ${account.name || account.id})`
    );
  } catch {
    fatal(
      `Not logged into Azure CLI.\n\n` +
        `   Run: az login\n` +
        `   Then retry: npx orcas-upgrade-checker`
    );
  }
}

// ── Main ───────────────────────────────────────────────────────────────

const args = process.argv.slice(2);

if (args.includes("--help") || args.includes("-h")) {
  printHelp();
  process.exit(0);
}

printBanner();

checkNodeVersion();

const port = parsePort(args);

console.log("🔍 Checking prerequisites...\n");
checkAzureCli();
checkAzureLogin();

// Locate standalone server
const serverPath = resolve(
  packageRoot,
  ".next",
  "standalone",
  "server.js"
);

if (!existsSync(serverPath)) {
  fatal(
    `Standalone server not found at ${serverPath}.\n` +
      `   This package may not have been built correctly.\n` +
      `   Try reinstalling: npm install -g orcas-upgrade-checker`
  );
}

console.log(`\n🚀 Starting ${APP_NAME} on http://localhost:${port}\n`);
console.log("   Press Ctrl+C to stop.\n");
console.log("─".repeat(50));

// Start the server
const child = spawn(process.execPath, [serverPath], {
  env: {
    ...process.env,
    PORT: String(port),
    HOSTNAME: "0.0.0.0",
  },
  stdio: "inherit",
  cwd: resolve(packageRoot, ".next", "standalone"),
});

// Forward signals for clean shutdown
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    child.kill(signal);
  });
}

child.on("error", (err) => {
  fatal(`Failed to start server: ${err.message}`);
});

child.on("exit", (code) => {
  process.exit(code ?? 1);
});
