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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { api, Template } from "../../src/api";
import { colors } from "../../src/theme";

export default function TemplatesScreen() {
  const [list, setList] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState("");
  const [command, setCommand] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setList(await api.listTemplates());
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
    if (!label.trim() || !command.trim()) {
      Alert.alert("Brak danych", "Wpisz etykietę i komendę.");
      return;
    }
    setSaving(true);
    try {
      await api.createTemplate({
        label: label.trim(),
        command: command.trim(),
        description: description.trim(),
      });
      setLabel("");
      setCommand("");
      setDescription("");
      await load();
    } catch (e: any) {
      Alert.alert("Błąd", String(e?.message || e));
    } finally {
      setSaving(false);
    }
  };

  const remove = (t: Template) => {
    Alert.alert("Usunąć komendę?", t.label, [
      { text: "Anuluj", style: "cancel" },
      {
        text: "Usuń",
        style: "destructive",
        onPress: async () => {
          await api.deleteTemplate(t.id);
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
        <View style={styles.card}>
          <Text style={styles.section}>Dodaj nową komendę</Text>
          <TextInput
            testID="template-label-input"
            style={styles.input}
            placeholder="Etykieta (np. BOLUS 3.0)"
            placeholderTextColor={colors.textMuted}
            value={label}
            onChangeText={setLabel}
          />
          <TextInput
            testID="template-command-input"
            style={styles.input}
            placeholder="Komenda SMS (np. BOLUS 3.0)"
            placeholderTextColor={colors.textMuted}
            value={command}
            onChangeText={setCommand}
            autoCapitalize="characters"
          />
          <TextInput
            testID="template-desc-input"
            style={styles.input}
            placeholder="Opis (opcjonalnie)"
            placeholderTextColor={colors.textMuted}
            value={description}
            onChangeText={setDescription}
          />
          <TouchableOpacity
            testID="template-add-button"
            style={[styles.addBtn, saving && { opacity: 0.6 }]}
            onPress={add}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={colors.bg} />
            ) : (
              <>
                <Ionicons name="add-circle" size={18} color={colors.bg} />
                <Text style={styles.addBtnText}>Zapisz komendę</Text>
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
            data={list}
            keyExtractor={(i) => i.id}
            contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}
            ListEmptyComponent={
              <Text style={[styles.section, { textAlign: "center", marginTop: 30 }]}>
                Brak szablonów
              </Text>
            }
            renderItem={({ item }) => (
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowLabel}>{item.label}</Text>
                  <Text style={styles.rowCmd}>{item.command}</Text>
                  {!!item.description && (
                    <Text style={styles.rowDesc}>{item.description}</Text>
                  )}
                </View>
                <TouchableOpacity
                  onPress={() => remove(item)}
                  style={styles.iconBtn}
                  testID={`template-delete-${item.id}`}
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
  card: {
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
    fontSize: 15,
  },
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
    backgroundColor: colors.card,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowLabel: { color: colors.accent, fontWeight: "800", fontSize: 15 },
  rowCmd: { color: colors.text, fontSize: 13, marginTop: 2, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" },
  rowDesc: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  iconBtn: { padding: 8 },
});
