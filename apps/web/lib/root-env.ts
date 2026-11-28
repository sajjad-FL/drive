import { readFileSync } from "node:fs";
import { resolve } from "node:path";

let file: Map<string, string> | undefined;

/** Process env, then the repo-root `.env` Next does not load on its own. */
export function rootEnv(name: string): string {
  const live = process.env[name];
  if (live) return live;
  if (!file) {
    file = new Map();
    try {
      const text = readFileSync(resolve(process.cwd(), "../../.env"), "utf8");
      for (const line of text.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq > 0) file.set(trimmed.slice(0, eq), trimmed.slice(eq + 1).trim());
      }
    } catch {
      file = new Map();
    }
  }
  return file.get(name) ?? "";
}
