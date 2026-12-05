import { useState } from "react";
import { hoursOn, openAtWall, type WeekHour } from "@drivekhom/shared";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { fill, t } from "@/i18n";
import { colors, radius } from "@/ui";

/* The vehicle screen's dates, edited in place. The same picker as the website's
   components/trip-dates.tsx: day chips, time chips and a trip length stepper. */

const TIMES = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map(
  (hour) => `${String(hour).padStart(2, "0")}:00`,
);
const EVERY_HOUR = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);

/** Whole hours the shop is open on a day; the usual daytime hours when it set none. */
function openTimes(day: string, week: readonly WeekHour[]): string[] {
  if (week.length === 0) return TIMES;
  return EVERY_HOUR.filter((slot) => openAtWall(`${day}T${slot}`, week));
}
const LENGTHS = [12, 24, 48, 72, 96, 120, 144, 168, 240, 336, 504, 720];
const DAY_CHIPS = 10;
const IST_OFFSET_MS = 330 * 60 * 1000;

/** India wall time right now, "YYYY-MM-DDTHH:mm". */
export function kolkataNow(): string {
  return toWall(Date.now() + IST_OFFSET_MS);
}

/** An instant as India wall time, "YYYY-MM-DDTHH:mm". */
export function wallOf(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? "" : toWall(ms + IST_OFFSET_MS);
}

export function TripDates({
  pickup,
  ret,
  now,
  hours = [],
  open,
  onOpen,
  onClose,
  onChange,
}: {
  /** "YYYY-MM-DDTHH:mm", India wall time. */
  pickup?: string;
  ret?: string;
  now: string;
  /** The shop's week. Pick-up and return must both fall when it is open. */
  hours?: readonly WeekHour[];
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onChange: (pickup: string, ret: string) => void;
}) {
  const chosen = Boolean(pickup && ret);
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.title}>
          ▦ {chosen ? t("yourDates") : t("chooseYourDates")}
        </Text>
        {chosen && !open ? (
          <Pressable
            accessibilityRole="button"
            onPress={onOpen}
            hitSlop={6}
            style={({ pressed }) => [styles.edit, pressed ? styles.pressed : null]}
          >
            <Text style={styles.editText}>▦ {t("edit")}</Text>
          </Pressable>
        ) : null}
      </View>
      {chosen && pickup && ret && !open ? <Summary pickup={pickup} ret={ret} /> : null}
      {open || !chosen ? (
        <Picker
          pickup={pickup}
          ret={ret}
          now={now}
          week={hours}
          onCancel={chosen ? onClose : undefined}
          onChange={onChange}
        />
      ) : null}
    </View>
  );
}

function Summary({ pickup, ret }: { pickup: string; ret: string }) {
  return (
    <View style={styles.summary}>
      <View style={styles.end}>
        <Text style={styles.endLabel}>{t("pickup")}</Text>
        <Text style={styles.endDay}>{dayLabel(pickup.slice(0, 10))}</Text>
        <Text style={styles.endTime}>{timeLabel(pickup.slice(11, 16))}</Text>
      </View>
      <View style={styles.middle}>
        <Text style={styles.length}>{lengthLabel(hoursBetween(pickup, ret))}</Text>
        <Text style={styles.arrow}>→</Text>
      </View>
      <View style={[styles.end, styles.endRight]}>
        <Text style={styles.endLabel}>{t("return")}</Text>
        <Text style={styles.endDay}>{dayLabel(ret.slice(0, 10))}</Text>
        <Text style={styles.endTime}>{timeLabel(ret.slice(11, 16))}</Text>
      </View>
    </View>
  );
}

function Picker({
  pickup,
  ret,
  now,
  week,
  onCancel,
  onChange,
}: {
  pickup?: string;
  ret?: string;
  now: string;
  week: readonly WeekHour[];
  onCancel?: () => void;
  onChange: (pickup: string, ret: string) => void;
}) {
  const today = now.slice(0, 10);
  const tomorrow = addDays(today, 1);
  const shut = (value: string) => !hoursOn(value, week);
  // A new search starts on the first open day from tomorrow, at the first open hour.
  const firstOpen =
    Array.from({ length: 14 }, (_, index) => addDays(tomorrow, index)).find(
      (value) => !shut(value),
    ) ?? tomorrow;
  const [day, setDay] = useState(
    pickup && pickup.slice(0, 10) >= today ? pickup.slice(0, 10) : firstOpen,
  );
  const [time, setTime] = useState(() => {
    if (pickup) return pickup.slice(11, 16);
    const open = openTimes(firstOpen, week);
    return open.includes("09:00") ? "09:00" : (open[0] ?? "09:00");
  });
  const [hours, setHours] = useState(
    pickup && ret ? Math.max(1, hoursBetween(pickup, ret)) : 24,
  );

  const days = Array.from({ length: DAY_CHIPS }, (_, index) => addDays(today, index));
  if (!days.includes(day)) days.push(day);
  const dayTimes = openTimes(day, week);
  const times = dayTimes.includes(time) || shut(day) ? dayTimes : [...dayTimes, time].sort();
  const lengths = LENGTHS.includes(hours) ? LENGTHS : [...LENGTHS, hours].sort((a, b) => a - b);
  const step = lengths.indexOf(hours);

  const start = `${day}T${time}`;
  // Only lengths that bring it back while the shop is open.
  const fits = (length: number) => openAtWall(addHours(start, length), week);
  const shorter = lengths.slice(0, step).reverse().find(fits);
  const longer = lengths.slice(step + 1).find(fits);
  const end = addHours(start, hours);
  const past = start <= now;
  const closedStart = !openAtWall(start, week);
  const closedEnd = !openAtWall(end, week);
  const blocked = past || closedStart || closedEnd;
  const unchanged = start === pickup && end === ret;
  const shopDay = week.length > 0 ? hoursOn(day, week) : null;

  function pickDay(value: string) {
    setDay(value);
    // Keep the time if the shop is open then and it is still ahead; else the first that is.
    const open = openTimes(value, week).filter((slot) => `${value}T${slot}` > now);
    if (!open.includes(time) && open[0]) setTime(open[0]);
  }

  return (
    <View style={styles.picker}>
      <Text style={styles.legend}>{t("pickupDay").toUpperCase()}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {days.map((value) => {
          const on = value === day;
          const closed = shut(value);
          const label = value === today ? `${t("today")}, ${dayLabel(value)}` : dayLabel(value);
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: closed }}
              accessibilityLabel={closed ? `${label}, ${t("shopClosed")}` : label}
              disabled={closed}
              onPress={() => pickDay(value)}
              style={[
                styles.chip,
                styles.dayChip,
                on ? styles.chipOn : null,
                closed ? styles.chipGone : null,
              ]}
            >
              <Text style={[styles.chipSmall, on ? styles.chipTextOn : null]}>
                {value === today ? t("today") : value === tomorrow ? t("tmrw") : format(value, { weekday: "short" })}
              </Text>
              <Text style={[styles.chipBig, on ? styles.chipTextOn : null]}>
                {Number(value.slice(8, 10))}
              </Text>
              <Text style={[styles.chipSmall, on ? styles.chipTextOn : null]}>
                {closed ? t("closed") : format(value, { month: "short" })}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Text style={styles.legend}>
        {t("pickupTime").toUpperCase()}
        {shopDay ? (
          <Text style={styles.legendNote}>
            {"  · "}
            {fill(t("shopOpenFromTo"), {
              opens: timeLabel(shopDay.opens),
              closes: timeLabel(shopDay.closes),
            })}
          </Text>
        ) : null}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {times.map((value) => {
          const on = value === time;
          const gone = `${day}T${value}` <= now;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: gone }}
              disabled={gone}
              onPress={() => setTime(value)}
              style={[styles.chip, on ? styles.chipOn : null, gone ? styles.chipGone : null]}
            >
              <Text style={[styles.timeText, on ? styles.chipTextOn : null]}>{timeLabel(value)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Text style={styles.legend}>{t("howLong").toUpperCase()}</Text>
      <View style={styles.stepper}>
        <StepButton
          label={t("shorter")}
          disabled={shorter === undefined}
          onPress={() => setHours(shorter ?? hours)}
        >
          −
        </StepButton>
        <View style={styles.stepMiddle} accessibilityLiveRegion="polite">
          <Text style={styles.stepValue}>{lengthLabel(hours)}</Text>
          <Text style={styles.stepSub}>
            {fill(t("returnsAt"), {
              day: dayLabel(end.slice(0, 10)),
              time: timeLabel(end.slice(11, 16)),
            })}
          </Text>
        </View>
        <StepButton
          label={t("longer")}
          disabled={longer === undefined}
          onPress={() => setHours(longer ?? hours)}
        >
          +
        </StepButton>
      </View>

      {blocked ? (
        <Text accessibilityRole="alert" style={styles.past}>
          {past ? t("timePassed") : closedStart ? t("shopClosedPickup") : t("shopClosedReturn")}
        </Text>
      ) : null}

      <View style={styles.buttons}>
        {onCancel ? (
          <Pressable
            accessibilityRole="button"
            onPress={onCancel}
            style={({ pressed }) => [styles.cancel, pressed ? styles.pressed : null]}
          >
            <Text style={styles.cancelText}>{t("cancel")}</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: blocked || unchanged }}
          disabled={blocked || unchanged}
          onPress={() => onChange(start, end)}
          style={({ pressed }) => [
            styles.update,
            blocked || unchanged ? styles.disabled : null,
            pressed ? styles.pressed : null,
          ]}
        >
          <Text style={styles.updateText}>{pickup ? t("updatePrice") : t("seePrice")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function StepButton({
  label,
  disabled,
  onPress,
  children,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  children: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.stepButton, disabled ? styles.disabled : null]}
    >
      <Text style={styles.stepButtonText}>{children}</Text>
    </Pressable>
  );
}

/* Wall time is India time written as text. Do the sums on it as if it were UTC. */

function wallMs(wall: string): number {
  const [y = 0, mo = 1, d = 1] = wall.slice(0, 10).split("-").map(Number);
  const [h = 0, mi = 0] = (wall.slice(11, 16) || "00:00").split(":").map(Number);
  return Date.UTC(y, mo - 1, d, h, mi);
}

function toWall(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16);
}

function addDays(day: string, count: number): string {
  return toWall(wallMs(day) + count * 86_400_000).slice(0, 10);
}

function addHours(wall: string, count: number): string {
  return toWall(wallMs(wall) + count * 3_600_000);
}

function hoursBetween(from: string, to: string): number {
  return Math.round((wallMs(to) - wallMs(from)) / 3_600_000);
}

function format(day: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(wallMs(day)).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });
}

/** "Sun, 6 Dec" */
function dayLabel(day: string): string {
  return format(day, { weekday: "short", day: "numeric", month: "short" });
}

/** "9:00 AM" */
function timeLabel(time: string): string {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "12 h", "1 day", "2 days 6 h", "1 week". */
function lengthLabel(hours: number): string {
  if (hours < 24) return `${hours} h`;
  if (hours % 168 === 0) return `${hours / 168} week${hours === 168 ? "" : "s"}`;
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return `${days} ${days === 1 ? "day" : "days"}${rest ? ` ${rest} h` : ""}`;
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 16,
  },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: colors.navy, fontSize: 16, fontWeight: "800" },
  edit: {
    minHeight: 36,
    justifyContent: "center",
    borderRadius: 999,
    backgroundColor: colors.blueSoft,
    paddingHorizontal: 14,
  },
  editText: { color: colors.blue, fontSize: 14, fontWeight: "800" },
  pressed: { opacity: 0.8 },
  summary: { flexDirection: "row", alignItems: "center", gap: 8 },
  end: { flex: 1, borderRadius: 12, backgroundColor: colors.mist, paddingHorizontal: 12, paddingVertical: 8 },
  endRight: { alignItems: "flex-end" },
  endLabel: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  endDay: { color: colors.navy, fontSize: 14, fontWeight: "800" },
  endTime: { color: colors.navy, fontSize: 12 },
  middle: { alignItems: "center", gap: 2 },
  length: {
    overflow: "hidden",
    borderRadius: 999,
    backgroundColor: colors.navy,
    paddingHorizontal: 10,
    paddingVertical: 2,
    color: colors.white,
    fontSize: 11,
    fontWeight: "800",
  },
  arrow: { color: colors.muted },
  picker: { gap: 8 },
  legend: { marginTop: 4, color: colors.muted, fontSize: 12, fontWeight: "800", letterSpacing: 0.5 },
  legendNote: { fontWeight: "600", letterSpacing: 0 },
  chips: { gap: 8, paddingRight: 8, paddingBottom: 2 },
  chip: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dayChip: { minWidth: 60 },
  chipOn: { borderColor: colors.blue, backgroundColor: colors.blue },
  chipGone: { opacity: 0.35 },
  chipSmall: { color: colors.navy, fontSize: 11, fontWeight: "700", opacity: 0.8 },
  chipBig: { color: colors.navy, fontSize: 16, fontWeight: "900" },
  chipTextOn: { color: colors.white, opacity: 1 },
  timeText: { color: colors.navy, fontSize: 14, fontWeight: "700" },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 16,
    backgroundColor: colors.mist,
    padding: 8,
  },
  stepButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  stepButtonText: { color: colors.navy, fontSize: 24, fontWeight: "700" },
  stepMiddle: { flex: 1, alignItems: "center" },
  stepValue: { color: colors.navy, fontSize: 18, fontWeight: "900" },
  stepSub: { color: colors.muted, fontSize: 12 },
  past: { color: "#b42318", fontSize: 14, fontWeight: "600" },
  buttons: { flexDirection: "row", gap: 8, marginTop: 4 },
  cancel: {
    minHeight: 48,
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
  },
  cancelText: { color: colors.navy, fontSize: 15, fontWeight: "800" },
  update: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.navy,
  },
  updateText: { color: colors.white, fontSize: 15, fontWeight: "800" },
  disabled: { opacity: 0.5 },
});
