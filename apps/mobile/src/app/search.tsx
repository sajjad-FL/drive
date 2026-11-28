import { useLocalSearchParams } from "expo-router";
import { StyleSheet, Text } from "react-native";
import { SearchForm } from "@/customer/search-form";
import { t } from "@/i18n";
import { Card, Screen, type } from "@/ui";

/** Opened from the Home search bar and the Car / Bike / Scooty row. */
export default function SearchScreen() {
  const params = useLocalSearchParams<{ type?: string }>();
  const kind = Array.isArray(params.type) ? (params.type[0] ?? "") : (params.type ?? "");
  return (
    <Screen>
      <Text style={[type.muted, styles.intro]}>{t("searchIntro")}</Text>
      <Card>
        <SearchForm initialType={kind} title={false} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: 4 },
});
