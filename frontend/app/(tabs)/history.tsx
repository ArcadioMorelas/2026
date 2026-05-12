import { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { api, SmsLog } from "../../src/api";
import { colors } from "../../src/theme";

function statusColor(status: string) {
  switch (status) {
    case "sent":
      return colors.success;
    case "cancelled":
      return colors.warn;
    case "failed":
    case "unavailable":
      return colors.danger;
    default:
      return colors.textDim;
  }
}

function statusLabel(status: string) {
  const map: Record<string, string> = {
    sent: "WYSŁANY",
    cancelled: "ANULOWANY",
    failed: "BŁĄD",
    unavailable: "BRAK SMS",
    unknown: "NIEZNANY",
  };
  return map[status] || status.toUpperCase();
}

function fmt(d: string) {
  try {
    const dt = new Date(d);
    return dt.toLocaleString("pl-PL");
  } catch {
    return d;
  }
}

export default function HistoryScreen() {
  const [logs, setLogs] = useState<SmsLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setLogs(await api.listLogs());
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const clear = () => {
    Alert.alert("Wyczyścić historię?", "Wszystkie wpisy zostaną usunięte.", [
      { text: "Anuluj", style: "cancel" },
      {
        text: "Wyczyść",
        style: "destructive",
        onPress: async () => {
          await api.clearLogs();
          await load();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <View style={styles.header}>
        <Text style={styles.counter}>
          {logs.length} {logs.length === 1 ? "wpis" : "wpisów"}
        </Text>
        <TouchableOpacity onPress={clear} style={styles.clearBtn} testID="clear-history-btn">
          <Ionicons name="trash" size={16} color={colors.danger} />
          <Text style={styles.clearText}>Wyczyść</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={logs}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>Historia jest pusta</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.row} testID={`log-row-${item.id}`}>
              <View style={styles.rowTop}>
                <View style={[styles.statusDot, { backgroundColor: statusColor(item.status) }]} />
                <Text style={[styles.status, { color: statusColor(item.status) }]}>
                  {statusLabel(item.status)}
                </Text>
                <Text style={styles.time}>{fmt(item.sent_at)}</Text>
              </View>
              <Text style={styles.phone}>
                {item.contact_name ? `${item.contact_name} • ` : ""}
                {item.phone}
              </Text>
              <Text style={styles.message}>{item.message}</Text>
              {!!item.confirmation && (
                <Text style={styles.confirm}>↳ {item.confirmation}</Text>
              )}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 40 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  counter: { color: colors.textDim, fontSize: 13 },
  clearBtn: { flexDirection: "row", alignItems: "center", gap: 4, padding: 4 },
  clearText: { color: colors.danger, fontWeight: "700", fontSize: 13 },
  empty: { color: colors.textMuted, textAlign: "center", marginTop: 40 },
  row: {
    backgroundColor: colors.card,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 6,
  },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  status: { fontWeight: "800", fontSize: 11, letterSpacing: 0.5 },
  time: { color: colors.textMuted, fontSize: 11, marginLeft: "auto" },
  phone: { color: colors.text, fontWeight: "700", fontSize: 14 },
  message: { color: colors.textDim, fontSize: 13, lineHeight: 18 },
  confirm: { color: colors.success, fontSize: 12, fontStyle: "italic", marginTop: 4 },
});
