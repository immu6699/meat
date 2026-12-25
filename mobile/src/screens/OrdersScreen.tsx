import React, { useEffect, useState } from 'react';
import { RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { COLORS, formatINR, mobileApi } from '../services/api';

export const OrdersScreen: React.FC = () => {
  const { user } = useApp();
  const [orders, setOrders] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    if (!user) return;
    setRefreshing(true);
    try {
      setOrders(await mobileApi<any[]>('/orders'));
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => { load(); }, [user]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      >
        <Text style={styles.title}>My Pre-Bookings</Text>
        {!user ? (
          <Text style={styles.muted}>Sign in from the Account tab to view your bookings.</Text>
        ) : orders.length === 0 ? (
          <Text style={styles.muted}>No bookings yet. Pull down to refresh.</Text>
        ) : (
          orders.map((o) => (
            <View key={o.id} style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.num}>{o.order_number}</Text>
                <Text style={styles.badge}>{o.status.replace(/_/g, ' ')}</Text>
              </View>
              <Text style={styles.meta}>
                {o.fulfillment_type.replace('_', ' ')} • {o.slot_date} {o.slot_label}
              </Text>
              <Text style={styles.total}>{formatINR(o.grand_total)} ({o.payment_status})</Text>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.ivory },
  container: { padding: 16 },
  title: { fontSize: 22, fontWeight: '700', color: COLORS.espresso, marginBottom: 12 },
  muted: { color: COLORS.muted, fontSize: 13 },
  card: { backgroundColor: '#FFF', borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 14, marginBottom: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  num: { fontSize: 15, fontWeight: '700', color: COLORS.espresso },
  badge: { fontSize: 10, fontWeight: '700', color: COLORS.burgundy, backgroundColor: COLORS.burgundySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  total: { fontSize: 14, fontWeight: '700', color: COLORS.sage, marginTop: 6 },
});
