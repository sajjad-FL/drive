import { rootEnv } from "./root-env";

/**
 * Where the website reaches the API: the API_URL environment variable, then
 * API_URL in the repo-root .env (Next does not load that file), then port 4000.
 */
export const API_URL = rootEnv("API_URL") || "http://localhost:4000";
