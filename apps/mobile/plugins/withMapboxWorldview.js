const { withAppDelegate, withMainApplication } = require("expo/config-plugins");

const MARK = "drivekhom-worldview";

const ANDROID_SETUP = `    // ${MARK}: India boundaries. @rnmapbox/maps sets language only.
    com.mapbox.common.SettingsServiceFactory.getInstance(
      com.mapbox.common.SettingsServiceStorageType.PERSISTENT,
    ).set(
      com.mapbox.common.MapboxCommonSettings.WORLDVIEW,
      com.mapbox.bindgen.Value("IN"),
    )`;

const IOS_SETUP = `    // ${MARK}: India boundaries. @rnmapbox/maps sets language only.
    _ = SettingsServiceFactory.getInstance(storageType: .persistent)
      .set(key: MapboxCommonSettings.worldview, value: "IN")`;

function insertAndroid(contents) {
  if (contents.includes(MARK)) return contents;
  const needle = "super.onCreate()";
  if (!contents.includes(needle)) return contents;
  return contents.replace(needle, `${needle}\n${ANDROID_SETUP}`);
}

function insertIos(contents) {
  if (contents.includes(MARK)) return contents;
  const needle =
    "return super.application(application, didFinishLaunchingWithOptions: launchOptions)";
  if (!contents.includes(needle)) return contents;
  let next = contents;
  if (!next.includes("import MapboxMaps")) {
    next = next.replace(
      "import ReactAppDependencyProvider",
      "import ReactAppDependencyProvider\nimport MapboxMaps",
    );
  }
  return next.replace(needle, `${IOS_SETUP}\n    ${needle}`);
}

function withMapboxWorldview(config) {
  config = withMainApplication(config, (mod) => {
    mod.modResults.contents = insertAndroid(mod.modResults.contents);
    return mod;
  });
  return withAppDelegate(config, (mod) => {
    mod.modResults.contents = insertIos(mod.modResults.contents);
    return mod;
  });
}

module.exports = withMapboxWorldview;
module.exports.insertAndroid = insertAndroid;
module.exports.insertIos = insertIos;
