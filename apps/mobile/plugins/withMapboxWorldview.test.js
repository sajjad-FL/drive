const assert = require("node:assert/strict");
const test = require("node:test");
const { insertAndroid, insertIos } = require("./withMapboxWorldview");

const android = `  override fun onCreate() {
    super.onCreate()
    DefaultNewArchitectureEntryPoint.releaseLevel = try {
      ReleaseLevel.valueOf(BuildConfig.REACT_NATIVE_RELEASE_LEVEL.uppercase())
    } catch (e: IllegalArgumentException) {
      ReleaseLevel.STABLE
    }
    loadReactNative(this)
  }`;

const ios = `import React
import ReactAppDependencyProvider

  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let delegate = ReactNativeDelegate()
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }`;

test("android startup sets the India worldview once", () => {
  const once = insertAndroid(android);
  assert.match(once, /MapboxCommonSettings\.WORLDVIEW/);
  assert.match(once, /Value\("IN"\)/);
  assert.equal(once.indexOf("super.onCreate()"), once.lastIndexOf("super.onCreate()"));
  assert.ok(once.indexOf("WORLDVIEW") < once.indexOf("loadReactNative"));
  assert.equal(insertAndroid(once), once);
});

test("ios startup sets the India worldview once", () => {
  const once = insertIos(ios);
  assert.match(once, /import MapboxMaps/);
  assert.match(once, /MapboxCommonSettings\.worldview/);
  assert.match(once, /value: "IN"/);
  assert.ok(once.indexOf("worldview") < once.indexOf("return super.application"));
  assert.equal(insertIos(once), once);
});

test("leaves an unrecognised template untouched", () => {
  assert.equal(insertAndroid("class Main {}\n"), "class Main {}\n");
  assert.equal(insertIos("class AppDelegate {}\n"), "class AppDelegate {}\n");
});
