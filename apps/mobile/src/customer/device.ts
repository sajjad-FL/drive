import { Linking, Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { ApiError, apiJson } from "@/auth/api";
import { t } from "@/i18n";

export async function askPlace(): Promise<{
  latitude: number;
  longitude: number;
} | null> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== "granted") return null;
  const position = await Location.getCurrentPositionAsync({});
  return { latitude: position.coords.latitude, longitude: position.coords.longitude };
}

export function openDirections(latitude: number, longitude: number): void {
  const url =
    Platform.OS === "ios"
      ? `http://maps.apple.com/?daddr=${latitude},${longitude}`
      : `geo:${latitude},${longitude}?q=${latitude},${longitude}`;
  void Linking.openURL(url);
}

export function openCall(phone: string): void {
  void Linking.openURL(`tel:${phone}`);
}

export function openWhatsApp(phone: string): void {
  const digits = phone.replace(/\D/g, "");
  void Linking.openURL(`https://wa.me/${digits}`);
}

export async function takePrivatePhoto(): Promise<{
  fileKey: string;
  contentType: string;
} | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return null;
  const shot = await ImagePicker.launchCameraAsync({
    mediaTypes: ["images"],
    quality: 0.7,
  });
  if (shot.canceled || !shot.assets[0]) return null;
  const asset = shot.assets[0];
  const mimeType = asset.mimeType ?? "image/jpeg";
  const file = await fetch(asset.uri);
  const blob = await file.blob();
  const ticket = await apiJson("/uploads/documents", {
    method: "POST",
    auth: true,
    body: { contentType: mimeType, byteLength: blob.size },
  });
  if (!isTicket(ticket)) throw new ApiError(t("somethingWrong"), 200);
  const uploaded = await fetch(ticket.uploadUrl, {
    method: "PUT",
    headers: ticket.headers,
    body: blob,
  });
  if (!uploaded.ok) throw new ApiError(t("somethingWrong"), uploaded.status);
  return { fileKey: ticket.fileKey, contentType: mimeType };
}

export async function payBookingFee(
  order: { keyId: string; orderId: string; amountPaise: number; currency: "INR" },
  bookingId: string,
): Promise<void> {
  if (!nativeCheckout()) throw new ApiError(t("paymentNeedsBuild"), 0);
  const Razorpay = (await import("react-native-razorpay")).default;
  let paid: {
    razorpay_payment_id?: string;
    razorpay_order_id?: string;
    razorpay_signature?: string;
  };
  try {
    paid = await Razorpay.open({
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency,
      order_id: order.orderId,
      name: "DriveKhom",
      description: "Booking fee",
    });
  } catch {
    throw new ApiError(t("paymentClosed"), 0);
  }
  if (!paid.razorpay_payment_id || !paid.razorpay_order_id || !paid.razorpay_signature) {
    throw new ApiError(t("somethingWrong"), 200);
  }
  await apiJson(`/bookings/${bookingId}/payment/verify`, {
    method: "POST",
    auth: true,
    body: {
      razorpay_order_id: paid.razorpay_order_id,
      razorpay_payment_id: paid.razorpay_payment_id,
      razorpay_signature: paid.razorpay_signature,
    },
  });
}

function nativeCheckout(): boolean {
  return (
    (Platform.OS === "ios" || Platform.OS === "android") &&
    Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  );
}

function isTicket(value: unknown): value is {
  fileKey: string;
  uploadUrl: string;
  headers: Record<string, string>;
} {
  if (!value || typeof value !== "object") return false;
  const row = value as { fileKey?: unknown; uploadUrl?: unknown; headers?: unknown };
  return (
    typeof row.fileKey === "string" &&
    typeof row.uploadUrl === "string" &&
    !!row.headers &&
    typeof row.headers === "object"
  );
}
