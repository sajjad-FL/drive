// Expo CLI loads apps/mobile/.env (and .env.local) into process.env before
// this file runs. The shell can override both.
function setting(name) {
  return (process.env[name] ?? "").trim();
}

function siteHost() {
  try {
    const url = new URL(setting("SITE_URL"));
    if (url.protocol !== "https:") return "";
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return "";
    return url.hostname;
  } catch {
    return "";
  }
}

module.exports = ({ config }) => {
  const host = siteHost();
  const projectId = setting("EXPO_PUBLIC_EAS_PROJECT_ID");
  return {
    ...config,
    // TEMP-PREVIEW: client-only web build for the browser preview. Remove after.
    ...(process.env.DRIVEKHOM_WEB_SPA ? { web: { ...config.web, output: "single" } } : {}),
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
      mapboxToken: setting("EXPO_PUBLIC_MAPBOX_TOKEN"),
      apiUrl: setting("EXPO_PUBLIC_API_URL") || "http://localhost:4000",
      eas: {
        ...config.extra?.eas,
        ...(projectId ? { projectId } : {}),
      },
    },
  };
};
