import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const port = process.env.WEB_PORT;
if (!port) {
  process.stderr.write("WEB_PORT is required\n");
  process.exit(1);
}

const child = spawn(
  process.execPath,
  [nextBin, "dev", "--hostname", "127.0.0.1", "--port", port],
  { stdio: ["ignore", "inherit", "inherit"], env: process.env },
);

child.on("exit", (code) => {
  process.exit(code ?? 1);
});
