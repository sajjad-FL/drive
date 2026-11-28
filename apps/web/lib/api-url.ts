import { envValue } from "./env";

/** Where the website reaches the API: API_URL from apps/web/.env*, else port 4000. */
export const API_URL = envValue("API_URL") || "http://localhost:4000";
