import { Schema } from "mongoose";

/** Private object-storage key. Never a public URL. */
export function fileKey(required = true) {
  return {
    type: String,
    required,
    trim: true,
    validate: {
      validator: (value: string) => value.length > 0 && !/^https?:\/\//i.test(value),
      message: "Store a private file key, not a URL",
    },
  };
}

export function paise(required = true) {
  return {
    type: Number,
    required,
    min: 0,
    validate: {
      validator: (value: number) => Number.isInteger(value),
      message: "Money must be an integer number of paise",
    },
  };
}

export function wholeNumber(required = true, min = 0) {
  return {
    type: Number,
    required,
    min,
    validate: {
      validator: (value: number) => Number.isInteger(value),
      message: "Expected a whole number",
    },
  };
}

/** GeoJSON Point. Coordinates are [longitude, latitude]. */
export const pointSchema = new Schema(
  {
    type: {
      type: String,
      enum: ["Point"],
      required: true,
    },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator(value: number[]) {
          const longitude = value[0];
          const latitude = value[1];
          return (
            value.length === 2 &&
            longitude !== undefined &&
            latitude !== undefined &&
            Number.isFinite(longitude) &&
            Number.isFinite(latitude) &&
            longitude >= -180 &&
            longitude <= 180 &&
            latitude >= -90 &&
            latitude <= 90
          );
        },
        message: "coordinates must be [longitude, latitude]",
      },
    },
  },
  { _id: false },
);

export const testDataFields = {
  isTestData: { type: Boolean, required: true, default: false },
  seedKey: { type: String, trim: true },
};
