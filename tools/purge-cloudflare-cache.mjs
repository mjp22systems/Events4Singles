import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const projectConfig = JSON.parse(readFileSync(new URL("../project.config.json", import.meta.url), "utf8"));
const tokenRef = projectConfig.cloudflare.apiTokenCredential;
const zoneId = projectConfig.cloudflare.zoneId;
let token;
try {
  token = execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "D:\\Config\\credential_store.ps1", "-Action", "Get", "-Name", tokenRef], {
    encoding: "utf8",
    windowsHide: true,
  }).trim();
} catch {
  console.error("Events4Singles Cloudflare credential is missing from Windows Credential Manager.");
  process.exit(1);
}

process.env.NODE_USE_SYSTEM_CA ??= "1";

if (!token) {
  console.error("Events4Singles Cloudflare credential is missing from Windows Credential Manager.");
  process.exit(1);
}

if (process.argv.includes("--dry-run")) {
  console.log(`Would purge Cloudflare cache for zone ${zoneId}.`);
  process.exit(0);
}

const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ purge_everything: true }),
});

const body = await response.json();
if (!response.ok || !body.success) {
  console.error(JSON.stringify(body, null, 2));
  process.exit(1);
}

console.log(`Purged Cloudflare cache for zone ${zoneId}.`);
