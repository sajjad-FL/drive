import { useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { publicConfig } from "@/config";
import { t } from "@/i18n";
import { colors, Notice } from "@/ui";

type Maps = typeof import("@rnmapbox/maps").default;

export default function MapScreen() {
  const token = publicConfig().mapboxToken;
  const expoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
  const native = Platform.OS === "ios" || Platform.OS === "android";
  const [maps, setMaps] = useState<Maps | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!native || expoGo || !token) return;
    let alive = true;
    void import("@rnmapbox/maps")
      .then((mod) => {
        void mod.default.setAccessToken(token);
        if (alive) setMaps(mod.default);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [expoGo, native, token]);

  if (!native || expoGo) return <Notice text={t("mapNeedsBuild")} />;
  if (!token) return <Notice text={t("mapMissingToken")} />;
  if (failed || !maps) {
    return <Notice text={failed ? t("mapFailed") : t("loading")} />;
  }
  const MapView = maps.MapView;
  const Camera = maps.Camera;

  return (
    <View style={styles.fill}>
      <MapView style={styles.fill}>
        <Camera centerCoordinate={[91.7362, 26.1445]} zoomLevel={12} />
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
});
