import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { COLORS, formatINR, formatWeight, mediaUrl, mobileApi } from '../services/api';

export const ProductDetailScreen: React.FC<{ route: any; navigation: any }> = ({ route, navigation }) => {
  const { slug } = route.params;
  const { addToCart } = useApp();
  const [product, setProduct] = useState<any | null>(null);
  const [qty, setQty] = useState(1);
  const [prep, setPrep] = useState<any | null>(null);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    mobileApi<any>(`/catalog/products/${slug}`).then((p) => {
      setProduct(p);
      setQty(Math.max(Number(p.min_qty_kg), 1));
      setPrep(p.preparation_options.find((o: any) => o.is_default) || p.preparation_options[0] || null);
    });
  }, [slug]);

  if (!product) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={{ padding: 24, color: COLORS.muted }}>Loading cut details...</Text>
      </SafeAreaView>
    );
  }

  const handleAdd = () => {
    addToCart(product, qty, prep, notes);
    Alert.alert('Added to Basket', `${formatWeight(qty)} of ${product.name}`, [
      { text: 'Keep Browsing' },
      { text: 'Go to Checkout', onPress: () => navigation.navigate('BasketTab') },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Image source={{ uri: mediaUrl(product.primary_image_url) }} style={styles.img} />
        <Text style={styles.cat}>{product.category_name.toUpperCase()}</Text>
        <Text style={styles.name}>{product.name}</Text>
        <Text style={styles.price}>{formatINR(product.price_per_kg)} / kg</Text>
        <Text style={styles.desc}>{product.description}</Text>

        <Text style={styles.label}>Quantity ({formatWeight(qty)})</Text>
        <View style={styles.stepper}>
          <TouchableOpacity style={styles.stepBtn} onPress={() => setQty((q) => Math.max(Number(product.min_qty_kg), Number((q - 0.5).toFixed(2))))}>
            <Text style={styles.stepBtnText}>−</Text>
          </TouchableOpacity>
          <Text style={styles.qtyText}>{formatWeight(qty)}</Text>
          <TouchableOpacity style={styles.stepBtn} onPress={() => setQty((q) => Math.min(Number(product.max_qty_kg), Number((q + 0.5).toFixed(2))))}>
            <Text style={styles.stepBtnText}>+</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>Preparation & Cutting Style</Text>
        {product.preparation_options.map((opt: any) => (
          <TouchableOpacity
            key={opt.id}
            style={[styles.prepCard, prep?.id === opt.id && styles.prepActive]}
            onPress={() => setPrep(opt)}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={styles.prepName}>{opt.name}</Text>
              <Text style={styles.prepCharge}>
                {Number(opt.charge_amount) > 0 ? `+${formatINR(opt.charge_amount)} ${opt.charge_type === 'PER_KG' ? '/kg' : ''}` : 'Free'}
              </Text>
            </View>
            <Text style={styles.prepDesc}>{opt.description}</Text>
          </TouchableOpacity>
        ))}

        <Text style={styles.label}>Custom Instructions (Optional)</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="e.g. Medium fat trim, pack into two pouches"
          style={styles.input}
          multiline
        />

        <TouchableOpacity style={styles.cta} onPress={handleAdd}>
          <Text style={styles.ctaText}>Add to Booking Basket</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.ivory },
  container: { padding: 16, paddingBottom: 40 },
  img: { width: '100%', height: 230, borderRadius: 16, backgroundColor: COLORS.parchment },
  cat: { fontSize: 11, fontWeight: '700', color: COLORS.burgundy, marginTop: 14, letterSpacing: 1 },
  name: { fontSize: 24, fontWeight: '700', color: COLORS.espresso, marginTop: 4 },
  price: { fontSize: 20, fontWeight: '700', color: COLORS.sage, marginTop: 6 },
  desc: { fontSize: 13, color: COLORS.muted, marginTop: 8, lineHeight: 20 },
  label: { fontSize: 14, fontWeight: '700', color: COLORS.espresso, marginTop: 18, marginBottom: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  stepBtn: { width: 42, height: 42, borderRadius: 10, backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontSize: 22, fontWeight: '600', color: COLORS.espresso },
  qtyText: { fontSize: 18, fontWeight: '700', minWidth: 72, textAlign: 'center' },
  prepCard: { backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 12, marginBottom: 8 },
  prepActive: { borderColor: COLORS.burgundy, backgroundColor: COLORS.burgundySoft },
  prepName: { fontSize: 14, fontWeight: '700', color: COLORS.espresso },
  prepCharge: { fontSize: 12, fontWeight: '700', color: COLORS.burgundy },
  prepDesc: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 12, minHeight: 60, textAlignVertical: 'top' },
  cta: { backgroundColor: COLORS.burgundy, paddingVertical: 15, borderRadius: 12, alignItems: 'center', marginTop: 20 },
  ctaText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});
