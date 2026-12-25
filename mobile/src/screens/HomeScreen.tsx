import React, { useEffect, useState } from 'react';
import {
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { COLORS, formatINR, mediaUrl, mobileApi } from '../services/api';

export const HomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { setFestivalId } = useApp();
  const [festivals, setFestivals] = useState<any[]>([]);
  const [specials, setSpecials] = useState<any[]>([]);

  useEffect(() => {
    mobileApi<any[]>('/catalog/festivals').then(setFestivals).catch(() => {});
    mobileApi<any[]>('/catalog/products?festival_special=true').then(setSpecials).catch(() => {});
  }, []);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>ADVANCE PRE-BOOKING</Text>
          <Text style={styles.heroTitle}>Precision-cut meats, reserved for your feast.</Text>
          <Text style={styles.heroSub}>
            Select festivals, custom butcher cuts, exact weights, and guaranteed chilled delivery slots.
          </Text>
          <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.navigate('Catalogue')}>
            <Text style={styles.primaryBtnText}>Browse Meats & Cuts</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Upcoming Festivals</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }}>
          {festivals.map((fest) => (
            <TouchableOpacity
              key={fest.id}
              style={styles.festCard}
              onPress={() => {
                setFestivalId(fest.id);
                navigation.navigate('Catalogue');
              }}
            >
              <Image source={{ uri: mediaUrl(fest.banner_image_url) }} style={styles.festImg} />
              <View style={styles.festBody}>
                <Text style={styles.festName}>{fest.name}</Text>
                <Text style={styles.festMeta}>
                  {fest.remaining_orders} slots left • Cutoff {fest.booking_end_date}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text style={styles.sectionTitle}>Festival Specials</Text>
        {specials.map((prod) => (
          <TouchableOpacity
            key={prod.id}
            style={styles.prodRow}
            onPress={() => navigation.navigate('ProductDetail', { slug: prod.slug })}
          >
            <Image source={{ uri: mediaUrl(prod.primary_image_url) }} style={styles.prodThumb} />
            <View style={{ flex: 1 }}>
              <Text style={styles.prodCat}>{prod.category_name.toUpperCase()}</Text>
              <Text style={styles.prodName}>{prod.name}</Text>
              <Text style={styles.prodPrice}>{formatINR(prod.price_per_kg)} / kg</Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.ivory },
  container: { padding: 16, paddingBottom: 40 },
  hero: { backgroundColor: COLORS.espresso, borderRadius: 20, padding: 22, marginBottom: 24 },
  eyebrow: { color: '#FCD34D', fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  heroTitle: { color: '#FFF', fontSize: 26, fontWeight: '700', marginTop: 8, lineHeight: 32 },
  heroSub: { color: '#E7E5E4', fontSize: 13, marginTop: 8, lineHeight: 19 },
  primaryBtn: { backgroundColor: COLORS.burgundy, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 10, alignSelf: 'flex-start', marginTop: 16 },
  primaryBtnText: { color: '#FFF', fontWeight: '700', fontSize: 13 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.espresso, marginBottom: 12 },
  festCard: { width: 250, backgroundColor: COLORS.card, borderRadius: 16, overflow: 'hidden', marginRight: 12, borderWidth: 1, borderColor: COLORS.border },
  festImg: { width: '100%', height: 120, backgroundColor: COLORS.parchment },
  festBody: { padding: 12 },
  festName: { fontSize: 15, fontWeight: '700', color: COLORS.espresso },
  festMeta: { fontSize: 11, color: COLORS.muted, marginTop: 4 },
  prodRow: { flexDirection: 'row', gap: 12, backgroundColor: COLORS.card, borderRadius: 14, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  prodThumb: { width: 82, height: 68, borderRadius: 10, backgroundColor: COLORS.parchment },
  prodCat: { fontSize: 10, fontWeight: '700', color: COLORS.burgundy, letterSpacing: 1 },
  prodName: { fontSize: 15, fontWeight: '700', color: COLORS.espresso, marginTop: 2 },
  prodPrice: { fontSize: 14, fontWeight: '700', color: COLORS.sage, marginTop: 4 },
});
