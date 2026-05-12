import { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  TouchableWithoutFeedback,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { generateTOTP, isValidBase32, secondsRemaining } from "../../src/totp";
import {
  getItem,
  setItem,
  deleteItem,
  STORAGE_KEYS,
  DEFAULT_PHONE,
} from "../../src/storage";
import { colors } from "../../src/theme";

export default function SettingsScreen() {
  const [secret, setSecret] = useState<string>("");
  const [savedSecret, setSavedSecret] = useState<string | null>(null);
  const [phone, setPhone] = useState<string>(DEFAULT_PHONE);
  const [savedPhone, setSavedPhone] = useState<string>(DEFAULT_PHONE);
  const [showSecret, setShowSecret] = useState(false);
  const [secretErr, setSecretErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState<number>(Date.now());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const reload = useCallback(async () => {
    const [s, p] = await Promise.all([
      getItem(STORAGE_KEYS.totpSecret),
      getItem(STORAGE_KEYS.phoneNumber),
    ]);
    setSavedSecret(s);
    setSecret(s || "");
    setSavedPhone(p || DEFAULT_PHONE);
    setPhone(p || DEFAULT_PHONE);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  useEffect(() => {
    timerRef.current = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // walidacja klucza live
  useEffect(() => {
    if (!secret.trim()) {
      setSecretErr(null);
      return;
    }
    if (!isValidBase32(secret)) {
      setSecretErr(
        "Niepoprawny Base32. Dozwolone znaki: A-Z oraz 2-7 (bez 0, 1, 8, 9)."
      );
      return;
    }
    if (secret.replace(/\s+/g, "").length < 16) {
      setSecretErr("Klucz za krótki — minimum 16 znaków Base32 (80 bitów).");
      return;
    }
    setSecretErr(null);
  }, [secret]);

  const previewOtp = (() => {
    if (!secret.trim() || secretErr) return null;
    try {
      return generateTOTP(secret, now);
    } catch {
      return null;
    }
  })();

  const onSave = async () => {
    Keyboard.dismiss();
    if (secretErr) {
      Alert.alert("Klucz nieprawidłowy", secretErr);
      return;
    }
    setSaving(true);
    try {
      const cleanSecret = secret.replace(/\s+/g, "").toUpperCase();
      if (cleanSecret) {
        await setItem(STORAGE_KEYS.totpSecret, cleanSecret);
      }
      const cleanPhone = phone.trim() || DEFAULT_PHONE;
      await setItem(STORAGE_KEYS.phoneNumber, cleanPhone);
      setSavedSecret(cleanSecret || null);
      setSavedPhone(cleanPhone);
      Alert.alert("Zapisano", "Ustawienia zapisane bezpiecznie w urządzeniu.");
    } catch (e: any) {
      Alert.alert("Błąd zapisu", String(e?.message || e));
    } finally {
      setSaving(false);
    }
  };

  const onDeleteKey = () => {
    Alert.alert(
      "Usunąć klucz TOTP?",
      "Po usunięciu nie będzie można wysłać autoryzowanego SMS-a, dopóki nie wpiszesz klucza ponownie.",
      [
        { text: "Anuluj", style: "cancel" },
        {
          text: "Usuń",
          style: "destructive",
          onPress: async () => {
            await deleteItem(STORAGE_KEYS.totpSecret);
            setSecret("");
            setSavedSecret(null);
          },
        },
      ]
    );
  };

  const onResetPhone = () => {
    setPhone(DEFAULT_PHONE);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  const remaining = secondsRemaining(now);

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
          >
            {/* TOTP key */}
            <Text style={styles.section}>Klucz TOTP (Base32)</Text>
            <View style={styles.card}>
              <View style={styles.inputWrap}>
                <TextInput
                  testID="secret-input"
                  style={[styles.input, secretErr ? styles.inputErr : null]}
                  placeholder="JBSWY3DPEHPK3PXP..."
                  placeholderTextColor={colors.textMuted}
                  value={secret}
                  onChangeText={setSecret}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  secureTextEntry={!showSecret}
                  multiline={showSecret}
                />
                <TouchableOpacity
                  onPress={() => setShowSecret((v) => !v)}
                  style={styles.eyeBtn}
                  testID="toggle-secret-visibility"
                >
                  <Ionicons
                    name={showSecret ? "eye-off" : "eye"}
                    size={20}
                    color={colors.textDim}
                  />
                </TouchableOpacity>
              </View>
              {secretErr ? (
                <Text style={styles.errText}>{secretErr}</Text>
              ) : (
                <Text style={styles.hint}>
                  Wpisz sekret z AAPS (Authenticator → SMS Communicator). Zapis
                  szyfrowany w {Platform.OS === "web" ? "localStorage" : "expo-secure-store"}.
                </Text>
              )}

              {previewOtp && (
                <View style={styles.previewBox}>
                  <Text style={styles.previewLabel}>Podgląd kodu (live)</Text>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewOtp}>
                      {previewOtp.replace(/(.{3})(.{3})/, "$1 $2")}
                    </Text>
                    <View style={styles.timerPill}>
                      <Text
                        style={[
                          styles.timerText,
                          remaining <= 5 && { color: colors.danger },
                        ]}
                      >
                        {remaining}s
                      </Text>
                    </View>
                  </View>
                </View>
              )}

              {!!savedSecret && (
                <TouchableOpacity
                  onPress={onDeleteKey}
                  style={styles.deleteBtn}
                  testID="delete-secret-btn"
                >
                  <Ionicons name="trash" size={16} color={colors.danger} />
                  <Text style={styles.deleteText}>Usuń zapisany klucz</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Phone */}
            <Text style={styles.section}>Numer odbiorcy</Text>
            <View style={styles.card}>
              <TextInput
                testID="phone-input"
                style={styles.input}
                placeholder={DEFAULT_PHONE}
                placeholderTextColor={colors.textMuted}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
              />
              <View style={styles.row}>
                <Text style={styles.hint}>
                  Domyślny: {DEFAULT_PHONE}
                </Text>
                {phone !== DEFAULT_PHONE && (
                  <TouchableOpacity onPress={onResetPhone}>
                    <Text style={styles.linkText}>Przywróć domyślny</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Save */}
            <TouchableOpacity
              testID="save-button"
              style={[styles.saveBtn, (saving || !!secretErr) && { opacity: 0.6 }]}
              onPress={onSave}
              disabled={saving || !!secretErr}
            >
              {saving ? (
                <ActivityIndicator color={colors.bg} />
              ) : (
                <>
                  <Ionicons name="save" size={20} color={colors.bg} />
                  <Text style={styles.saveBtnText}>Zapisz ustawienia</Text>
                </>
              )}
            </TouchableOpacity>

            {/* Info */}
            <View style={styles.infoBox}>
              <Ionicons name="lock-closed" size={14} color={colors.accent} />
              <Text style={styles.infoText}>
                Klucz nigdy nie opuszcza tego urządzenia. Cała kryptografia
                (HMAC-SHA1, RFC 6238) liczona jest lokalnie. Brak backendu.
              </Text>
            </View>

            <View style={styles.infoBox}>
              <Ionicons name="information-circle" size={14} color={colors.warn} />
              <Text style={styles.infoText}>
                Format wysyłanego SMS: BOLUS &lt;wartość&gt; &lt;OTP&gt;3030
                (suffix „3030" doklejany bez spacji, zgodnie z AAPS SMS
                Communicator).
              </Text>
            </View>

            <Text style={styles.savedHint}>
              Status: klucz {savedSecret ? "✓ zapisany" : "✗ brak"} • numer:{" "}
              {savedPhone}
            </Text>
          </ScrollView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: 16, paddingBottom: 40, gap: 4 },
  section: {
    color: colors.textDim,
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 1.2,
    marginTop: 14,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  inputWrap: { position: "relative" },
  input: {
    backgroundColor: colors.cardAlt,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingRight: 44,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 15,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  inputErr: { borderColor: colors.danger },
  eyeBtn: {
    position: "absolute",
    right: 8,
    top: 0,
    bottom: 0,
    width: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  errText: { color: colors.danger, fontSize: 12 },
  hint: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
  linkText: { color: colors.accent, fontSize: 12, fontWeight: "700" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  previewBox: {
    backgroundColor: colors.cardAlt,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 6,
  },
  previewLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  previewRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  previewOtp: {
    color: colors.accent,
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: 4,
    fontVariant: ["tabular-nums"],
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  timerPill: {
    backgroundColor: colors.card,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  timerText: { color: colors.accent, fontWeight: "800", fontSize: 13 },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.danger + "55",
  },
  deleteText: { color: colors.danger, fontWeight: "700", fontSize: 13 },
  saveBtn: {
    marginTop: 16,
    backgroundColor: colors.accent,
    paddingVertical: 16,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  saveBtnText: { color: colors.bg, fontWeight: "800", fontSize: 16 },
  infoBox: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: colors.cardAlt,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 10,
    alignItems: "flex-start",
  },
  infoText: { color: colors.textDim, fontSize: 12, flex: 1, lineHeight: 17 },
  savedHint: {
    color: colors.textMuted,
    fontSize: 11,
    textAlign: "center",
    marginTop: 14,
  },
});
