import type { ImageSourcePropType } from "react-native";

/** Illustrations cropped from the DriveKhom asset pack. Sizes keep their ratios. */
export const art: Record<
  | "roadScene"
  | "scooterBlue"
  | "bikeClassic"
  | "featureBrowse"
  | "featureBook"
  | "featurePay"
  | "featureConfirmed",
  ImageSourcePropType
> = {
  roadScene: require("../assets/images/art/road-scene.png"),
  scooterBlue: require("../assets/images/art/scooter-blue.png"),
  bikeClassic: require("../assets/images/art/bike-classic.png"),
  featureBrowse: require("../assets/images/art/feature-browse.png"),
  featureBook: require("../assets/images/art/feature-book.png"),
  featurePay: require("../assets/images/art/feature-pay.png"),
  featureConfirmed: require("../assets/images/art/feature-confirmed.png"),
};

export const ratio = {
  road: 1348 / 248,
  scooter: 290 / 224,
  bike: 336 / 224,
  feature: 240 / 224,
};
