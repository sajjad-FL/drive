import { Image, StyleSheet, View } from "react-native";
import { art } from "@/art";

/**
 * The road photo behind the "On trip now" card, washed in green (red when late): solid
 * on the left where the text is, fading out to the right so the road shows through.
 * Put it first inside a card with a borderRadius of 22.
 */
export function TripBackdrop({ late }: { late: boolean }) {
  return (
    <View pointerEvents="none" style={styles.frame}>
      <Image source={art.roadPhoto} resizeMode="cover" style={styles.photo} />
      <View style={[styles.wash, late ? styles.washLate : null]} />
    </View>
  );
}

const fill = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;

const styles = StyleSheet.create({
  frame: { ...fill, borderRadius: 22, overflow: "hidden" },
  photo: { ...fill, width: "100%", height: "100%" },
  wash: {
    ...fill,
    backgroundImage:
      "linear-gradient(to right, rgba(6,78,59,0.95) 0%, rgba(4,120,87,0.72) 50%, rgba(16,185,129,0.15) 100%)",
  },
  washLate: {
    backgroundImage:
      "linear-gradient(to right, rgba(136,19,55,0.95) 0%, rgba(190,18,60,0.75) 50%, rgba(225,29,72,0.15) 100%)",
  },
});
