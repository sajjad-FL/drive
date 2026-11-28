import { useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { publicConfig } from "@/config";
import { t } from "@/i18n";
import { colors, Notice } from "@/ui";

type Maps = typeof import("@rnmapbox/maps").default;

export function FleetMap({
  points,
}: {
  points: { id: string; latitude: number; longitude: number }[];
}) {
  const token = publicConfig().mapboxToken;
  const blocked =
    Platform.OS === "web" ||
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
  const [maps, setMaps] = useState<Maps | null>(null);
  const [failed, setFailed] = useState(false);
  const first = points[0];

  useEffect(() => {
    if (blocked || !token || points.length === 0) return;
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
  }, [blocked, points, token]);

  if (blocked) return <Notice fill={false} text={t("mapNeedsBuild")} />;
  if (!token) return <Notice fill={false} text={t("mapMissingToken")} />;
  if (failed || !maps || !first)
    return <Notice fill={false} text={failed ? t("mapFailed") : t("loading")} />;

  const MapView = maps.MapView;
  const Camera = maps.Camera;
  const PointAnnotation = maps.PointAnnotation;
  return (
    <View style={styles.map}>
      <MapView style={styles.map}>
        <Camera centerCoordinate={[first.longitude, first.latitude]} zoomLevel={12} />
        {points.map((point) => (
          <PointAnnotation
            key={point.id}
            id={point.id}
            coordinate={[point.longitude, point.latitude]}
          >
            <View style={styles.pin} />
          </PointAnnotation>
        ))}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: 280, borderRadius: 16, overflow: "hidden" },
  pin: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.blue,
    borderWidth: 2,
    borderColor: colors.white,
  },
});
