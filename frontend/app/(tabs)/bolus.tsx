import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as SMS from "expo-sms";
import { useFocusEffect, useRouter } from "expo-router";
import { generateTOTP, secondsRemaining, isValidBase32 } from "../../src/totp";
import { getItem, STORAGE_KEYS, DEFAULT_PHONE } from "../../src/storage";
import { colors } from "../../src/theme";

const MIN = 0.1;
const MAX = 3.0;
const STEP = 0.1;
const QUICK = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0];

const round1 = (n: number) => Math.round(n * 10) / 10;
const fmt = (n: number) => n.toFixed(1);

export default function BolusScreen() {
  const router = useRouter();
  const [bolus, setBolus] = useState<number>(1.0);
  const [secret, setSecret] = useState<string | null>(null);
  const [phone, setPhone] = useState<string>(DEFAULT_PHONE);
  const [now, setNow] = useState<number>(Date.now());
  const [otp, setOtp] = useState<string>("------");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const reload = useCallback(async () => {
    const [s, p] = await Promise.all([
      getItem(STORAGE_KEYS.totpSecret),
      getItem(STORAGE_KEYS.phoneNumber),
    ]);
    setSecret(s);
    setPhone(p || DEFAULT_PHONE);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  // tick every 500ms
  useEffect(() => {
    timerRef.current = setInterval(() => setNow(Date.now()), 500);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // compute OTP whenever secret/now changes
  useEffect(() => {
    if (!secret) {
      setOtp("------");
      setOtpError(null);
      return;
    }
    if (!isValidBase32(secret)) {
      setOtp("------");
      setOtpError("Klucz Base32 nieprawidłowy — popraw w Ustawieniach.");
      return;
    }
    try {
      setOtp(generateTOTP(secret, now));
      setOtpError(null);
    } catch (e: any) {
      setOtp("------");
      setOtpError(e?.message || "Błąd generowania TOTP");
    }
  }, [secret, now]);

  const remaining = secondsRemaining(now);
  const message = useMemo(
    () => `BOLUS ${fmt(bolus)} ${otp.replace(/-/g, "0")}3030`,
    [bolus, otp]
  );
  const messagePreview = useMemo(
    () => `BOLUS ${fmt(bolus)} ${otp}3030`,
    [bolus, otp]
  );

  const dec = () => setBolus((b) => Math.max(MIN, round1(b - STEP)));
  const inc = () => setBolus((b) => Math.min(MAX, round1(b + STEP)));

  const onSend = async () => {
    if (!secret) {
      Alert.alert(
        "Brak klucza TOTP",
        "Zapisz najpierw klucz Base32 w zakładce Ustawienia.",
        [
          { text: "Anuluj", style: "cancel" },
          { text: "Ustawienia", onPress: () => router.push("/(tabs)/settings") },
        ]
      );
      return;
    }
    if (otpError) {
      Alert.alert("Błąd TOTP", otpError);
      return;
    }
    if (!phone.trim()) {
      Alert.alert("Brak numeru", "Ustaw numer odbiorcy w Ustawieniach.");
      return;
    }
    setSending(true);
    try {
      const isAvailable = await SMS.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert(
          "SMS nieobsługiwane",
          "To urządzenie nie obsługuje wysyłania SMS. Przetestuj na fizycznym telefonie."
        );
        return;
      }
      await SMS.sendSMSAsync([phone], message);
    } catch (e: any) {
      Alert.alert("Błąd wysyłki", String(e?.message || e));
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* TOTP Card */}
        <View style={styles.otpCard}>
          <View style={styles.otpHeader}>
            <Ionicons name="shield-checkmark" size={16} color={colors.accent} />
            <Text style={styles.otpLabel}>Kod TOTP (RFC 6238)</Text>
            <View style={styles.otpTimer}>
              <Text
                style={[
                  styles.otpTimerText,
                  remaining <= 5 && { color: colors.danger },
                ]}
              >
                {remaining}s
              </Text>
            </View>
          </View>
          <Text
            style={[styles.otpCode, otpError && styles.otpCodeErr]}
            testID="otp-code"
          >
            {otp.replace(/(.{3})(.{3})/, "$1 $2")}
          </Text>
          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${(remaining / 30) * 100}%`,
                  backgroundColor:
                    remaining <= 5 ? colors.danger : colors.accent,
                },
              ]}
            />
          </View>
          {otpError ? (
            <Text style={styles.otpErr}>{otpError}</Text>
          ) : !secret ? (
            <Text style={styles.otpHint}>
              ⚠️ Brak klucza — zapisz Base32 w Ustawieniach
            </Text>
          ) : null}
        </View>

        {/* Bolus selector */}
        <Text style={styles.section}>Bolus (jednostki)</Text>
        <View style={styles.card}>
          <View style={styles.stepperRow}>
            <TouchableOpacity
              testID="bolus-minus"
              onPress={dec}
              disabled={bolus <= MIN}
              style={[styles.stepBtn, bolus <= MIN && { opacity: 0.4 }]}
            >
              <Ionicons name="remove" size={28} color={colors.text} />
            </TouchableOpacity>

            <View style={styles.bolusDisplay}>
              <Text style={styles.bolusValue} testID="bolus-value">
                {fmt(bolus)}
              </Text>
              <Text style={styles.bolusUnit}>U</Text>
            </View>

            <TouchableOpacity
              testID="bolus-plus"
              onPress={inc}
              disabled={bolus >= MAX}
              style={[styles.stepBtn, bolus >= MAX && { opacity: 0.4 }]}
            >
              <Ionicons name="add" size={28} color={colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.chipsRow}>
            {QUICK.map((v) => {
              const active = Math.abs(bolus - v) < 0.001;
              return (
                <TouchableOpacity
                  key={v}
                  testID={`quick-${v}`}
                  onPress={() => setBolus(v)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                  >
                    {fmt(v)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.rangeLabel}>
            Zakres: {fmt(MIN)} – {fmt(MAX)} U, krok {fmt(STEP)}
          </Text>
        </View>

        {/* Message preview */}
        <Text style={styles.section}>Podgląd SMS</Text>
        <View style={styles.previewCard}>
          <Text style={styles.previewTo}>
            Do: <Text style={styles.previewToBold}>{phone}</Text>
          </Text>
          <Text style={styles.previewMsg} testID="sms-preview">
            {messagePreview}
          </Text>
          <Text style={styles.previewHint}>
            Format: BOLUS &lt;wartość&gt; &lt;OTP&gt;3030
          </Text>
        </View>

        {/* Send */}
        <TouchableOpacity
          testID="send-button"
          style={[styles.sendBtn, (sending || !!otpError) && { opacity: 0.6 }]}
          onPress={onSend}
          disabled={sending || !!otpError}
          activeOpacity={0.85}
        >
          {sending ? (
            <ActivityIndicator color={colors.bg} />
          ) : (
            <>
              <Ionicons name="send" size={22} color={colors.bg} />
              <Text style={styles.sendBtnText}>WYŚLIJ SMS</Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.note}>
          {Platform.OS === "android"
            ? "Otworzy się natywne okno SMS — zatwierdź wysłanie jednym tapnięciem."
            : Platform.OS === "ios"
            ? "Otworzy się Wiadomości iOS — zatwierdź wysłanie."
            : "Wysyłka SMS działa tylko na fizycznym telefonie z kartą SIM."}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: 16, paddingBottom: 32, gap: 6 },
  section: {
    color: colors.textDim,
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 1.2,
    marginTop: 16,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 14,
  },
  // OTP
  otpCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 8,
    gap: 10,
  },
  otpHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  otpLabel: {
    color: colors.textDim,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    flex: 1,
  },
  otpTimer: {
    backgroundColor: colors.cardAlt,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  otpTimerText: { color: colors.accent, fontWeight: "800", fontSize: 12 },
  otpCode: {
    color: colors.accent,
    fontSize: 44,
    fontWeight: "900",
    letterSpacing: 6,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  otpCodeErr: { color: colors.danger, fontSize: 32 },
  otpErr: { color: colors.danger, fontSize: 12, textAlign: "center" },
  otpHint: { color: colors.warn, fontSize: 12, textAlign: "center" },
  progressBar: {
    height: 4,
    backgroundColor: colors.cardAlt,
    borderRadius: 2,
    overflow: "hidden",
  },
  progressFill: { height: "100%", borderRadius: 2 },
  // Bolus stepper
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  stepBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  bolusDisplay: {
    flex: 1,
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
    gap: 6,
  },
  bolusValue: {
    color: colors.text,
    fontSize: 56,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  bolusUnit: { color: colors.textDim, fontSize: 22, fontWeight: "700" },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexGrow: 1,
    minWidth: 56,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontWeight: "700", fontSize: 15 },
  chipTextActive: { color: colors.bg },
  rangeLabel: {
    color: colors.textMuted,
    fontSize: 11,
    textAlign: "center",
    marginTop: -4,
  },
  // Preview
  previewCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 6,
  },
  previewTo: { color: colors.textDim, fontSize: 13 },
  previewToBold: { color: colors.text, fontWeight: "700" },
  previewMsg: {
    color: colors.success,
    fontSize: 16,
    fontWeight: "700",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    paddingVertical: 8,
  },
  previewHint: { color: colors.textMuted, fontSize: 11 },
  // Send
  sendBtn: {
    marginTop: 18,
    backgroundColor: colors.accent,
    paddingVertical: 18,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  sendBtnText: {
    color: colors.bg,
    fontWeight: "900",
    fontSize: 17,
    letterSpacing: 1,
  },
  note: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: "center",
    marginTop: 12,
    lineHeight: 18,
    paddingHorizontal: 12,
  },
});
