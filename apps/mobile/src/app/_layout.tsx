import { Stack } from "expo-router";
import { t } from "@/i18n";
import { useNotificationOpens } from "@/push";

export default function RootLayout() {
  useNotificationOpens();
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: t("appName") }} />
      <Stack.Screen name="results" options={{ title: t("nearest") }} />
      <Stack.Screen name="partners/[id]" options={{ title: t("book") }} />
      <Stack.Screen name="vehicles/[id]" options={{ title: t("book") }} />
      <Stack.Screen name="licence" options={{ title: t("licenceTitle") }} />
      <Stack.Screen name="delete-account" options={{ title: t("deleteAccount") }} />
      <Stack.Screen name="bookings/index" options={{ title: t("myBookings") }} />
      <Stack.Screen name="bookings/[id]" options={{ title: t("bookings") }} />
      <Stack.Screen name="partner/calendar" options={{ title: t("calendar") }} />
      <Stack.Screen name="partner/vehicle" options={{ title: t("vehicles") }} />
      <Stack.Screen name="partner/handover/[id]" options={{ title: t("handover") }} />
      <Stack.Screen name="partner/return/[id]" options={{ title: t("returnVehicle") }} />
      <Stack.Screen name="sos" options={{ title: t("sos") }} />
      <Stack.Screen name="map" options={{ title: t("map") }} />
    </Stack>
  );
}
