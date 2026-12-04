import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { t } from "@/i18n";
import { useNotificationOpens } from "@/push";
import { colors } from "@/ui";

// Home stays under every deep link, so the tab bar and sign-in can return to it.
export const unstable_settings = { initialRouteName: "index" };

export default function RootLayout() {
  useNotificationOpens();
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.white },
          headerTintColor: colors.navy,
          headerTitleStyle: { fontWeight: "800", color: colors.navy },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: "minimal",
          contentStyle: { backgroundColor: colors.mist },
        }}
      >
        <Stack.Screen
          name="index"
          options={{ headerShown: false, title: t("appName") }}
        />
        <Stack.Screen name="search" options={{ title: t("findVehicleTitle") }} />
        <Stack.Screen name="results" options={{ title: t("resultsTitle") }} />
        <Stack.Screen
          name="partners/[id]"
          options={{ headerShown: false, title: t("dealer") }}
        />
        <Stack.Screen name="vehicles/[id]" options={{ title: t("bookingTitle") }} />
        <Stack.Screen
          name="booked/[id]"
          options={{
            headerShown: false,
            gestureEnabled: false,
            title: t("bookingConfirmed"),
          }}
        />
        <Stack.Screen name="licence" options={{ title: t("licenceTitle") }} />
        <Stack.Screen name="delete-account" options={{ title: t("deleteAccount") }} />
        <Stack.Screen
          name="bookings/index"
          options={{ headerShown: false, animation: "none", title: t("myBookings") }}
        />
        <Stack.Screen name="bookings/[id]" options={{ title: t("bookingDetails") }} />
        <Stack.Screen
          name="profile"
          options={{ headerShown: false, animation: "none", title: t("tabProfile") }}
        />
        <Stack.Screen name="notifications" options={{ headerShown: false, title: t("notificationsTitle") }} />
        <Stack.Screen name="partner/calendar" options={{ title: t("calendar") }} />
        <Stack.Screen name="partner/vehicle" options={{ title: t("vehicles") }} />
        <Stack.Screen name="partner/handover/[id]" options={{ title: t("handover") }} />
        <Stack.Screen
          name="partner/return/[id]"
          options={{ title: t("returnVehicle") }}
        />
        <Stack.Screen name="sos" options={{ title: t("sos") }} />
        <Stack.Screen name="map" options={{ title: t("map") }} />
      </Stack>
    </>
  );
}
