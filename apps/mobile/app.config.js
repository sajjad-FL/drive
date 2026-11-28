const { readFileSync } = require("node:fs");
const { join } = require("node:path");

function fromRootEnv(name) {
  if (process.env[name]) return process.env[name];
  try {
    const text = readFileSync(join(__dirname, "../../.env"), "utf8");
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith(`${name}=`)) continue;
      return line
        .slice(name.length + 1)
        .trim()
        .replace(/^["']|["']$/g, "");
    }
  } catch {
    return "";
  }
  return "";
}

function siteHost() {
  try {
    const url = new URL(fromRootEnv("SITE_URL"));
    if (url.protocol !== "https:") return "";
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return "";
    return url.hostname;
  } catch {
    return "";
  }
}

module.exports = ({ config }) => {
  const host = siteHost();
  const projectId = fromRootEnv("EXPO_PUBLIC_EAS_PROJECT_ID");
  return {
    ...config,
    ios: {
      ...config.ios,
      ...(host ? { associatedDomains: [`applinks:${host}`] } : {}),
    },
    android: {
      ...config.android,
      ...(host
        ? {
            intentFilters: [
              {
                action: "VIEW",
                autoVerify: true,
                data: [{ scheme: "https", host, pathPrefix: "/vehicles" }],
                category: ["BROWSABLE", "DEFAULT"],
              },
            ],
          }
        : {}),
    },
    extra: {
      ...config.extra,
      mapboxToken:
        fromRootEnv("EXPO_PUBLIC_MAPBOX_TOKEN") ||
        fromRootEnv("NEXT_PUBLIC_MAPBOX_TOKEN"),
      apiUrl: fromRootEnv("EXPO_PUBLIC_API_URL") || "http://localhost:4000",
      eas: {
        ...config.extra?.eas,
        ...(projectId ? { projectId } : {}),
      },
    },
  };
};
