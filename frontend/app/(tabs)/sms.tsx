import { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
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
import * as SMS from "expo-sms";
import { useFocusEffect } from "expo-router";
import { api, Contact, Template } from "../../src/api";
import { colors } from "../../src/theme";

export default function SmsScreen() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [manualPhone, setManualPhone] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [c, t] = await Promise.all([api.listContacts(), api.listTemplates()]);
      setContacts(c);
      setTemplates(t);
      const def = c.find((x) => x.is_default);
      if (def && !selectedContact) setSelectedContact(def);
    } catch (e: any) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [selectedContact]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const targetPhone = manualPhone.trim() || selectedContact?.phone || "";
  const targetName = manualPhone.trim() ? "" : selectedContact?.name || "";

  const onSend = async () => {
    Keyboard.dismiss();
    if (!targetPhone) {
      Alert.alert("Brak numeru", "Wybierz kontakt lub wpisz numer telefonu.");
      return;
    }
    if (!message.trim()) {
      Alert.alert("Brak treści", "Wpisz treść SMS lub wybierz szablon.");
      return;
    }

    setSending(true);
    try {
      const isAvailable = await SMS.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert(
          "Nieobsługiwane",
          "To urządzenie nie obsługuje wysyłania SMS. Na emulatorze/web ta funkcja nie działa — przetestuj na fizycznym telefonie."
        );
        await api.createLog({
          phone: targetPhone,
          contact_name: targetName,
          message,
          status: "unavailable",
        });
        return;
      }

      const { result } = await SMS.sendSMSAsync([targetPhone], message);
      // result: 'sent' | 'unknown' | 'cancelled'
      await api.createLog({
        phone: targetPhone,
        contact_name: targetName,
        message,
        status: result,
      });

      if (result === "sent") {
        Alert.alert(
          "Wysłano",
          `SMS wysłany na ${targetPhone}. Czekam na SMS zwrotny z potwierdzeniem.`
        );
        setMessage("");
      } else if (result === "cancelled") {
        Alert.alert("Anulowano", "Wysyłka anulowana.");
      } else {
        Alert.alert(
          "Status nieznany",
          "Android nie zwraca statusu wysyłki — sprawdź wątek SMS w telefonie."
        );
        setMessage("");
      }
    } catch (e: any) {
      Alert.alert("Błąd", String(e?.message || e));
      await api.createLog({
        phone: targetPhone,
        contact_name: targetName,
        message,
        status: "failed",
        confirmation: String(e?.message || e),
      });
    } finally {
      setSending(false);
    }
  };

  const applyTemplate = (cmd: string) => setMessage(cmd);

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
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
          >
            {/* Recipient block */}
            <Text style={styles.section}>Odbiorca</Text>
            <View style={styles.card}>
              <FlatList
                data={contacts}
                keyExtractor={(i) => i.id}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
                ListEmptyComponent={
                  <Text style={styles.dim}>
                    Brak zapisanych kontaktów — dodaj w zakładce „Kontakty".
                  </Text>
                }
                renderItem={({ item }) => {
                  const active = selectedContact?.id === item.id && !manualPhone;
                  return (
                    <TouchableOpacity
                      testID={`contact-chip-${item.id}`}
                      onPress={() => {
                        setSelectedContact(item);
                        setManualPhone("");
                      }}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Ionicons
                        name="person-circle"
                        size={18}
                        color={active ? colors.bg : colors.accent}
                      />
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {item.name}
                      </Text>
                    </TouchableOpacity>
                  );
                }}
              />
              <View style={styles.divider} />
              <Text style={styles.dim}>Lub wpisz numer ręcznie:</Text>
              <TextInput
                testID="manual-phone-input"
                style={styles.input}
                placeholder="+48 600 000 000"
                placeholderTextColor={colors.textMuted}
                value={manualPhone}
                onChangeText={(t) => {
                  setManualPhone(t);
                  if (t) setSelectedContact(null);
                }}
                keyboardType="phone-pad"
              />
            </View>

            {/* Templates */}
            <Text style={styles.section}>Szybkie komendy (AAPS)</Text>
            <View style={styles.card}>
              <View style={styles.tplGrid}>
                {templates.map((tpl) => (
                  <TouchableOpacity
                    key={tpl.id}
                    testID={`template-${tpl.id}`}
                    style={styles.tplBtn}
                    onPress={() => applyTemplate(tpl.command)}
                  >
                    <Text style={styles.tplLabel}>{tpl.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Message */}
            <Text style={styles.section}>Treść SMS</Text>
            <View style={styles.card}>
              <TextInput
                testID="sms-message-input"
                style={[styles.input, { height: 110, textAlignVertical: "top" }]}
                placeholder="Wpisz treść lub wybierz komendę powyżej..."
                placeholderTextColor={colors.textMuted}
                value={message}
                onChangeText={setMessage}
                multiline
              />
              <Text style={styles.counter}>{message.length} znaków</Text>
            </View>

            {/* Target preview */}
            <View style={styles.preview}>
              <Ionicons name="information-circle" size={16} color={colors.accent} />
              <Text style={styles.previewText}>
                Wyślę do:{" "}
                <Text style={styles.previewBold}>
                  {targetPhone || "—"}
                  {targetName ? ` (${targetName})` : ""}
                </Text>
              </Text>
            </View>

            <TouchableOpacity
              testID="send-sms-button"
              style={[styles.sendBtn, sending && { opacity: 0.6 }]}
              onPress={onSend}
              disabled={sending}
              activeOpacity={0.85}
            >
              {sending ? (
                <ActivityIndicator color={colors.bg} />
              ) : (
                <>
                  <Ionicons name="send" size={20} color={colors.bg} />
                  <Text style={styles.sendBtnText}>Wyślij SMS</Text>
                </>
              )}
            </TouchableOpacity>

            <Text style={styles.note}>
              Po wysyłce odbiorca AAPS odpowie SMS-em potwierdzającym. Pojawi się on
              w natywnej skrzynce SMS i w zakładce „Historia".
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
  scroll: { padding: 16, paddingBottom: 32, gap: 8 },
  section: {
    color: colors.textDim,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginTop: 12,
    marginBottom: 6,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
  dim: { color: colors.textMuted, fontSize: 13 },
  input: {
    backgroundColor: colors.cardAlt,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 16,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontWeight: "600", fontSize: 13 },
  chipTextActive: { color: colors.bg },
  tplGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tplBtn: {
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  tplLabel: { color: colors.accent, fontWeight: "700", fontSize: 13 },
  counter: { color: colors.textMuted, fontSize: 11, textAlign: "right" },
  preview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 6,
    marginTop: 8,
  },
  previewText: { color: colors.textDim, fontSize: 13 },
  previewBold: { color: colors.text, fontWeight: "700" },
  sendBtn: {
    marginTop: 14,
    backgroundColor: colors.accent,
    paddingVertical: 16,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  sendBtnText: { color: colors.bg, fontWeight: "800", fontSize: 16 },
  note: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: "center",
    marginTop: 12,
    lineHeight: 18,
  },
});
