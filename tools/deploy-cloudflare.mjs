import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const account = JSON.parse(readFileSync("D:/Config/cloudflare.json", "utf8")).accounts.dad.account_id;
let token;
try {
  token = execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "D:\\Config\\credential_store.ps1", "-Action", "Get", "-Name", "cloudflare.project.events4singles.production"], {
    encoding: "utf8",
    windowsHide: true,
  }).trim();
} catch {
  console.error("Events4Singles Cloudflare credential is missing from Windows Credential Manager.");
  process.exit(1);
}

function capture(command, args) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    shell: process.platform === "win32",
  });

  if (result.status !== 0) {
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.stdout) process.stdout.write(result.stdout);
    process.exit(result.status ?? 1);
  }

  return result.stdout.trim();
}

function assertCleanReleaseState() {
  const branch = capture("git", ["branch", "--show-current"]);
  if (branch !== "main") {
    console.error(`Refusing to deploy from branch "${branch}". Switch to main after review/merge.`);
    process.exit(1);
  }

  const status = capture("git", ["status", "--porcelain"]);
  if (status) {
    console.error("Refusing to deploy with uncommitted changes. Commit and push first.");
    console.error(status);
    process.exit(1);
  }

  capture("git", ["fetch", "origin", "main"]);
  const local = capture("git", ["rev-parse", "HEAD"]);
  const remote = capture("git", ["rev-parse", "origin/main"]);
  if (local !== remote) {
    console.error("Refusing to deploy because local main is not exactly origin/main.");
    console.error(`local:  ${local}`);
    console.error(`origin: ${remote}`);
    process.exit(1);
  }

  console.log(`Deploy source locked to committed Git SHA ${local}`);
}

if (!token || !account) {
  console.error("Events4Singles Cloudflare credential or account metadata is missing from D:\\Config.");
  process.exit(1);
}

function run(command, args, envOverrides = {}) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: {
      ...process.env,
      ...envOverrides,
      CLOUDFLARE_API_TOKEN: token,
      CLOUDFLARE_ACCOUNT_ID: account,
      E4S_NEXT_BUILD_CPUS: process.env.E4S_NEXT_BUILD_CPUS ?? "1",
      // This Windows machine has a local certificate-chain issue with Wrangler's fetch.
      // Direct Cloudflare API calls work; this keeps Wrangler deploys unblocked here.
      NODE_USE_SYSTEM_CA: process.env.NODE_USE_SYSTEM_CA ?? "1",
    },
  });

  if (result.status !== 0) process.exit(result.status ?? 1);
}

assertCleanReleaseState();
run("npm", ["run", "build"]);
run("npm", ["run", "build:cf"]);
if (!process.env.E2E_BASE_URL) {
  run("node", ["tools/prepare-local-d1-smoke.mjs"]);
}
run("npm", ["run", "smoke:admin"],
  !process.env.E2E_BASE_URL && !process.env.E2E_ADMIN_STORAGE_STATE
    ? { E4S_ADMIN_SMOKE_MODE: "unauthenticated" }
    : {});
run("npx", ["wrangler", "deploy"]);
