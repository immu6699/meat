import React, { useEffect, useState } from 'react';
import {
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS, formatINR, mediaUrl, mobileApi } from '../services/api';

export const CatalogueScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [categories, setCategories] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [activeSlug, setActiveSlug] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    mobileApi<any[]>('/catalog/categories').then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    const q = new URLSearchParams();
    if (activeSlug) q.set('category', activeSlug);
    if (search.trim()) q.set('search', search.trim());
    mobileApi<any[]>(`/catalog/products?${q.toString()}`).then(setProducts).catch(() => {});
  }, [activeSlug, search]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <TextInput
          placeholder="Search mutton, chicken, seer fish..."
          value={search}
          onChangeText={setSearch}
          style={styles.search}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 12 }}>
          <TouchableOpacity
            style={[styles.chip, !activeSlug && styles.chipActive]}
            onPress={() => setActiveSlug('')}
          >
            <Text style={[styles.chipText, !activeSlug && styles.chipTextActive]}>All</Text>
          </TouchableOpacity>
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat.id}
              style={[styles.chip, activeSlug === cat.slug && styles.chipActive]}
              onPress={() => setActiveSlug(cat.slug)}
            >
              <Text style={[styles.chipText, activeSlug === cat.slug && styles.chipTextActive]}>
                {cat.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {products.map((prod) => (
          <TouchableOpacity
            key={prod.id}
            style={styles.card}
            onPress={() => navigation.navigate('ProductDetail', { slug: prod.slug })}
          >
            <Image source={{ uri: mediaUrl(prod.primary_image_url) }} style={styles.img} />
            <View style={styles.body}>
              <Text style={styles.cat}>{prod.category_name}</Text>
              <Text style={styles.name}>{prod.name}</Text>
              <Text style={styles.desc} numberOfLines={2}>{prod.short_description}</Text>
              <View style={styles.row}>
                <Text style={styles.price}>{formatINR(prod.price_per_kg)} / kg</Text>
                <Text style={styles.cuts}>{prod.preparation_options.length} cutting styles</Text>
              </View>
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
  search: { backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14 },
  chip: { backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, marginRight: 8 },
  chipActive: { backgroundColor: COLORS.espresso, borderColor: COLORS.espresso },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.espresso },
  chipTextActive: { color: '#FFF' },
  card: { backgroundColor: '#FFF', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border, marginBottom: 14 },
  img: { width: '100%', height: 170, backgroundColor: COLORS.parchment },
  body: { padding: 14 },
  cat: { fontSize: 10, fontWeight: '700', color: COLORS.burgundy, textTransform: 'uppercase', letterSpacing: 1 },
  name: { fontSize: 17, fontWeight: '700', color: COLORS.espresso, marginTop: 2 },
  desc: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  price: { fontSize: 16, fontWeight: '700', color: COLORS.espresso },
  cuts: { fontSize: 11, fontWeight: '600', color: COLORS.sage },
});
