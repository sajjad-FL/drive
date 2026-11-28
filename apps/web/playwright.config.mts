import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const root = process.cwd();
const stateDir = path.join(root, "e2e", ".state");
const fixture = readFileSync(path.join(root, "../api/test/env-fixture.ts"), "utf8");
const accessSecret = /AUTH_ACCESS_SECRET:\s*"([^"]+)"/.exec(fixture)?.[1];
if (!accessSecret) throw new Error("The API test fixture has no access secret");

const chosen = await publishedPorts();
const apiPort = chosen.apiPort;
const webPort = chosen.webPort;
const origin = `http://127.0.0.1:${webPort}`;
const api = `http://127.0.0.1:${apiPort}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  use: {
    baseURL: origin,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "pnpm --dir ../api exec tsx src/e2e/server.ts",
      url: `${api}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        PORT: String(apiPort),
        E2E_WEB_ORIGIN: origin,
        E2E_STATE_DIR: stateDir,
      },
    },
    {
      command: "node e2e/dev-server.mjs",
      url: origin,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        ...process.env,
        API_URL: api,
        AUTH_ACCESS_SECRET: accessSecret,
        NEXT_DIST_DIR: ".next-e2e",
        WEB_PORT: String(webPort),
      },
    },
  ],
});

async function publishedPorts(): Promise<{ apiPort: number; webPort: number }> {
  mkdirSync(stateDir, { recursive: true });
  const portFile = path.join(stateDir, "ports.json");
  const lockFile = path.join(stateDir, "ports.lock");
  const fresh = readFresh(portFile);
  if (fresh) return fresh;
  let owned = false;
  try {
    writeFileSync(lockFile, String(process.pid), { flag: "wx" });
    owned = true;
  } catch {
    owned = false;
  }
  if (!owned) {
    const started = Date.now();
    while (Date.now() - started < 15_000) {
      const saved = readFresh(portFile);
      if (saved) return saved;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error("Timed out waiting for the test ports");
  }
  try {
    const again = readFresh(portFile);
    if (again) return again;
    const taken = new Set<number>([4000]);
    const api = await freePort(taken);
    taken.add(api);
    const web = await freePort(taken);
    const saved = { apiPort: api, webPort: web, at: Date.now() };
    writeFileSync(portFile, JSON.stringify(saved));
    return saved;
  } finally {
    try {
      unlinkSync(lockFile);
    } catch {
      /* the next run can replace a stale lock */
    }
  }
}

function readFresh(portFile: string): { apiPort: number; webPort: number } | null {
  if (!existsSync(portFile)) return null;
  const saved = JSON.parse(readFileSync(portFile, "utf8")) as {
    apiPort: number;
    webPort: number;
    at: number;
  };
  if (Date.now() - saved.at > 120_000) return null;
  if (
    saved.apiPort === 4000 ||
    saved.webPort === 4000 ||
    saved.apiPort === saved.webPort
  ) {
    return null;
  }
  return saved;
}

function freePort(used: Set<number>): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = address && typeof address !== "string" ? address.port : 0;
      server.close(() => {
        if (port === 0 || used.has(port)) {
          resolve(freePort(used));
          return;
        }
        resolve(port);
      });
    });
  });
}
