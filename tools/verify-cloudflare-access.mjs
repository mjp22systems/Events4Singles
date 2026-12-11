import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const projectConfig = JSON.parse(readFileSync("project.config.json", "utf8"));
const cloudflare = projectConfig.cloudflare;
const credentialStore = "D:\\Config\\credential_store.ps1";
const accountConfigPath = "D:/Config/cloudflare.json";

function reportFailure(message) {
  console.error(message);
  process.exitCode = 1;
}

let accountId;
try {
  const accountConfig = JSON.parse(readFileSync(accountConfigPath, "utf8"));
  accountId = accountConfig.accounts?.dad?.account_id;
} catch {
  reportFailure("Could not read the configured Dad Cloudflare account ID.");
}

if (!accountId || accountId !== cloudflare.accountId) {
  reportFailure("Configured Dad account ID does not match project.config.json.");
  process.exit(1);
}
console.log("Account ID: matches project config.");

const credential = spawnSync(
  "powershell.exe",
  ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", credentialStore, "-Action", "Get", "-Name", cloudflare.apiTokenCredential],
  { encoding: "utf8", windowsHide: true, maxBuffer: 1024 * 1024 },
);
const token = credential.stdout?.trim();

if (credential.error || credential.status !== 0 || !token) {
  reportFailure("Could not load the project Cloudflare credential from Windows Credential Manager.");
  process.exit(1);
} else if (accountId && accountId === cloudflare.accountId) {
  const headers = { Authorization: `Bearer ${token}` };
  const requests = [
    {
      label: "Token",
      url: `https://api.cloudflare.com/client/v4/accounts/${accountId}/tokens/verify`,
    },
    {
      label: "Worker",
      url: `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/workers/${cloudflare.workerName}`,
    },
    {
      label: "Worker deployment",
      url: `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/scripts/${cloudflare.workerName}/deployments?per_page=5`,
    },
    {
      label: "D1",
      url: `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${cloudflare.databaseId}`,
    },
  ];

  for (const request of requests) {
    try {
      const response = await fetch(request.url, { headers });
      const body = await response.json().catch(() => null);
      if (!response.ok || body?.success === false) {
        const codes = Array.isArray(body?.errors)
          ? body.errors.map((error) => error.code).filter((code) => Number.isInteger(code)).join(",")
          : "";
        console.error(`${request.label}: denied (HTTP ${response.status}${codes ? `, code ${codes}` : ""}).`);
        process.exitCode = 1;
        continue;
      }

      if (request.label === "Token") {
        const active = body?.result?.status === "active";
        console.log(`Token: ${active ? "active" : "not active"}.`);
        if (!active) process.exitCode = 1;
      } else if (request.label === "Worker") {
        console.log(`Worker ${cloudflare.workerName}: accessible.`);
      } else if (request.label === "Worker deployment") {
        const latest = body?.result?.deployments?.[0];
        if (!latest || typeof latest.created_on !== "string" || !Array.isArray(latest.versions)) {
          console.log("Worker deployment: no active deployment details returned.");
          process.exitCode = 1;
          continue;
        }
        const versions = latest.versions
          .filter((version) => typeof version.version_id === "string" && typeof version.percentage === "number")
          .map((version) => `${version.version_id} (${version.percentage}%)`)
          .join(", ");
        console.log(`Worker deployment: ${latest.created_on}; ${versions || "version details unavailable"}.`);
      } else {
        const database = body?.result;
        const matches = database?.uuid === cloudflare.databaseId && database?.name === cloudflare.databaseName;
        console.log(`D1 ${cloudflare.databaseName}: ${matches ? "accessible; ID matches project config" : "not confirmed"}.`);
        if (!matches) process.exitCode = 1;
      }
    } catch {
      console.error(`${request.label}: request failed; details suppressed.`);
      process.exitCode = 1;
    }
  }
}

// The token is kept in process memory only and is never printed or written to disk.
