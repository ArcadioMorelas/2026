import { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Switch,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { api, Contact } from "../../src/api";
import { colors } from "../../src/theme";

export default function ContactsScreen() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const c = await api.listContacts();
      setContacts(c);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const add = async () => {
    if (!name.trim() || !phone.trim()) {
      Alert.alert("Brak danych", "Wpisz nazwę i numer telefonu.");
      return;
    }
    setSaving(true);
    try {
      await api.createContact({ name: name.trim(), phone: phone.trim(), is_default: isDefault });
      setName("");
      setPhone("");
      setIsDefault(false);
      await load();
    } catch (e: any) {
      Alert.alert("Błąd", String(e?.message || e));
    } finally {
      setSaving(false);
    }
  };

  const setDefault = async (c: Contact) => {
    try {
      await api.updateContact(c.id, { is_default: true });
      await load();
    } catch (e: any) {
      Alert.alert("Błąd", String(e?.message || e));
    }
  };

  const remove = (c: Contact) => {
    Alert.alert("Usunąć kontakt?", `${c.name} — ${c.phone}`, [
      { text: "Anuluj", style: "cancel" },
      {
        text: "Usuń",
        style: "destructive",
        onPress: async () => {
          await api.deleteContact(c.id);
          await load();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.formCard}>
          <Text style={styles.section}>Dodaj nowy numer</Text>
          <TextInput
            testID="contact-name-input"
            style={styles.input}
            placeholder="Nazwa (np. AAPS Telefon)"
            placeholderTextColor={colors.textMuted}
            value={name}
            onChangeText={setName}
          />
          <TextInput
            testID="contact-phone-input"
            style={styles.input}
            placeholder="+48 600 000 000"
            placeholderTextColor={colors.textMuted}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Ustaw jako domyślny</Text>
            <Switch
              value={isDefault}
              onValueChange={setIsDefault}
              trackColor={{ true: colors.accent, false: colors.border }}
              thumbColor="#fff"
            />
          </View>
          <TouchableOpacity
            testID="contact-add-button"
            style={[styles.addBtn, saving && { opacity: 0.6 }]}
            onPress={add}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={colors.bg} />
            ) : (
              <>
                <Ionicons name="add-circle" size={18} color={colors.bg} />
                <Text style={styles.addBtnText}>Zapisz kontakt</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : (
          <FlatList
            data={contacts}
            keyExtractor={(i) => i.id}
            contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}
            ListEmptyComponent={
              <Text style={[styles.section, { textAlign: "center", marginTop: 30 }]}>
                Brak zapisanych kontaktów
              </Text>
            }
            renderItem={({ item }) => (
              <View style={styles.row} testID={`contact-row-${item.id}`}>
                <View style={{ flex: 1 }}>
                  <View style={styles.rowTop}>
                    <Text style={styles.rowName}>{item.name}</Text>
                    {item.is_default && (
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>DOMYŚLNY</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.rowPhone}>{item.phone}</Text>
                </View>
                {!item.is_default && (
                  <TouchableOpacity
                    onPress={() => setDefault(item)}
                    style={styles.iconBtn}
                    testID={`contact-default-${item.id}`}
                  >
                    <Ionicons name="star-outline" size={20} color={colors.warn} />
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => remove(item)}
                  style={styles.iconBtn}
                  testID={`contact-delete-${item.id}`}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </TouchableOpacity>
              </View>
            )}
          />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 40 },
  formCard: {
    margin: 16,
    padding: 14,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  section: {
    color: colors.textDim,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
  },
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
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  switchLabel: { color: colors.text, fontSize: 14 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.accent,
    paddingVertical: 14,
    borderRadius: 12,
  },
  addBtnText: { color: colors.bg, fontWeight: "800", fontSize: 15 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.card,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowName: { color: colors.text, fontWeight: "700", fontSize: 16 },
  rowPhone: { color: colors.textDim, fontSize: 14, marginTop: 2 },
  iconBtn: { padding: 8 },
  badge: {
    backgroundColor: colors.warn + "22",
    borderColor: colors.warn,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: { color: colors.warn, fontSize: 10, fontWeight: "800" },
});
