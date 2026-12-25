import React, { useEffect, useState } from 'react';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { COLORS, formatINR, formatWeight, mobileApi } from '../services/api';

export const CheckoutScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, cart, festivalId, removeFromCart, clearCart } = useApp();
  const [fulfillment, setFulfillment] = useState<'STORE_PICKUP' | 'HOME_DELIVERY'>('HOME_DELIVERY');
  const [pincode, setPincode] = useState('560038');
  const [slots, setSlots] = useState<any[]>([]);
  const [slotId, setSlotId] = useState<number | null>(null);
  const [pricing, setPricing] = useState<any | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    mobileApi<any[]>(`/catalog/booking-slots?fulfillment_type=${fulfillment}`).then((s) => {
      setSlots(s);
      const avail = s.find((x) => x.is_available);
      if (avail) setSlotId(avail.id);
    }).catch(() => {});
  }, [fulfillment]);

  useEffect(() => {
    if (!cart.length) {
      setPricing(null);
      return;
    }
    setError('');
    mobileApi('/pricing/calculate', {
      method: 'POST',
      body: JSON.stringify({
        items: cart.map((c) => ({
          product_id: c.product.id,
          quantity_kg: c.quantity_kg,
          preparation_option_id: c.prep?.id ?? null,
          custom_instructions: c.custom_instructions || null,
        })),
        fulfillment_type: fulfillment,
        festival_id: festivalId,
        pincode: fulfillment === 'HOME_DELIVERY' ? pincode : null,
      }),
    })
      .then(setPricing)
      .catch((e) => {
        setPricing(null);
        setError(e.message);
      });
  }, [cart, fulfillment, pincode, festivalId]);

  const placeOrder = async () => {
    if (!user) {
      Alert.alert('Sign In Required', 'Please sign in from the Account tab to place a booking.', [
        { text: 'Go to Account', onPress: () => navigation.navigate('AccountTab') },
      ]);
      return;
    }
    if (!slotId) return;
    try {
      const order = await mobileApi<any>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map((c) => ({
            product_id: c.product.id,
            quantity_kg: c.quantity_kg,
            preparation_option_id: c.prep?.id ?? null,
            custom_instructions: c.custom_instructions || null,
          })),
          fulfillment_type: fulfillment,
          festival_id: festivalId,
          pincode: fulfillment === 'HOME_DELIVERY' ? pincode : null,
          slot_id: slotId,
          payment_method: fulfillment === 'STORE_PICKUP' ? 'CASH_ON_PICKUP' : 'CASH_ON_DELIVERY',
        }),
      });
      clearCart();
      Alert.alert('Booking Confirmed!', `Order ${order.order_number} reserved.`, [
        { text: 'Track Orders', onPress: () => navigation.navigate('OrdersTab') },
      ]);
    } catch (e: any) {
      Alert.alert('Booking Error', e.message);
    }
  };

  if (!cart.length) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: COLORS.espresso }}>Basket is empty</Text>
          <TouchableOpacity style={[styles.cta, { paddingHorizontal: 24 }]} onPress={() => navigation.navigate('HomeTab')}>
            <Text style={styles.ctaText}>Browse Cuts</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Your Basket</Text>
        {cart.map((c) => (
          <View key={c.key} style={styles.item}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName}>{c.product.name} ({formatWeight(c.quantity_kg)})</Text>
              <Text style={styles.itemMeta}>{c.prep?.name || 'Standard Cut'}</Text>
            </View>
            <TouchableOpacity onPress={() => removeFromCart(c.key)}>
              <Text style={{ color: '#B91C1C', fontSize: 12, fontWeight: '600' }}>Remove</Text>
            </TouchableOpacity>
          </View>
        ))}

        <Text style={styles.label}>Fulfillment Mode</Text>
        <View style={styles.row}>
          <TouchableOpacity style={[styles.toggle, fulfillment === 'HOME_DELIVERY' && styles.toggleActive]} onPress={() => setFulfillment('HOME_DELIVERY')}>
            <Text style={[styles.toggleText, fulfillment === 'HOME_DELIVERY' && { color: '#FFF' }]}>Home Delivery</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.toggle, fulfillment === 'STORE_PICKUP' && styles.toggleActive]} onPress={() => setFulfillment('STORE_PICKUP')}>
            <Text style={[styles.toggleText, fulfillment === 'STORE_PICKUP' && { color: '#FFF' }]}>Store Pickup (Free)</Text>
          </TouchableOpacity>
        </View>

        {fulfillment === 'HOME_DELIVERY' && (
          <TextInput value={pincode} onChangeText={setPincode} placeholder="Delivery Pincode (e.g. 560038)" style={styles.input} keyboardType="number-pad" />
        )}

        <Text style={styles.label}>Available Time Slots</Text>
        {slots.slice(0, 4).map((s) => (
          <TouchableOpacity key={s.id} style={[styles.slot, slotId === s.id && styles.slotActive]} onPress={() => setSlotId(s.id)}>
            <Text style={{ fontWeight: '700', color: COLORS.espresso }}>{s.slot_date} • {s.label}</Text>
            <Text style={{ fontSize: 11, color: COLORS.muted }}>{s.remaining_orders} slots left</Text>
          </TouchableOpacity>
        ))}

        {error ? <Text style={styles.err}>{error}</Text> : null}

        {pricing && (
          <View style={styles.summary}>
            <Text style={styles.sumTitle}>Transparent Price Breakdown</Text>
            <View style={styles.sumRow}><Text>Meat Subtotal</Text><Text>{formatINR(pricing.meat_subtotal)}</Text></View>
            <View style={styles.sumRow}><Text>Preparation Charges</Text><Text>{formatINR(pricing.preparation_total)}</Text></View>
            <View style={styles.sumRow}><Text>Service / Packaging</Text><Text>{formatINR(pricing.service_charge)}</Text></View>
            <View style={styles.sumRow}><Text>Delivery Charges</Text><Text>{Number(pricing.delivery_charge) === 0 ? 'FREE' : formatINR(pricing.delivery_charge)}</Text></View>
            <View style={styles.sumRow}><Text>Taxes</Text><Text>{formatINR(pricing.tax_amount)}</Text></View>
            <View style={[styles.sumRow, { borderTopWidth: 1, borderColor: COLORS.border, paddingTop: 8, marginTop: 6 }]}>
              <Text style={{ fontWeight: '700', fontSize: 16 }}>Final Total</Text>
              <Text style={{ fontWeight: '700', fontSize: 16 }}>{formatINR(pricing.grand_total)}</Text>
            </View>
          </View>
        )}

        <TouchableOpacity style={styles.cta} onPress={placeOrder} disabled={!pricing}>
          <Text style={styles.ctaText}>Confirm Pre-Booking</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.ivory },
  container: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '700', color: COLORS.espresso, marginBottom: 12 },
  item: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, marginBottom: 8 },
  itemName: { fontSize: 14, fontWeight: '700', color: COLORS.espresso },
  itemMeta: { fontSize: 12, color: COLORS.burgundy },
  label: { fontSize: 14, fontWeight: '700', color: COLORS.espresso, marginTop: 14, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 10 },
  toggle: { flex: 1, backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  toggleActive: { backgroundColor: COLORS.burgundy, borderColor: COLORS.burgundy },
  toggleText: { fontSize: 12, fontWeight: '700', color: COLORS.espresso },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, marginTop: 10 },
  slot: { backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, marginBottom: 8 },
  slotActive: { borderColor: COLORS.burgundy, backgroundColor: COLORS.burgundySoft },
  err: { color: '#B91C1C', fontSize: 12, marginTop: 8 },
  summary: { backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 14, marginTop: 14 },
  sumTitle: { fontSize: 14, fontWeight: '700', marginBottom: 8, color: COLORS.espresso },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  cta: { backgroundColor: COLORS.burgundy, paddingVertical: 15, borderRadius: 12, alignItems: 'center', marginTop: 16 },
  ctaText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});
