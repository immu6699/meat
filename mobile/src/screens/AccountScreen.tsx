import React, { useState } from 'react';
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
import * as Location from 'expo-location';
import { useApp } from '../context/AppContext';
import { COLORS, mobileApi } from '../services/api';

export const AccountScreen: React.FC = () => {
  const { user, setSession, signOut } = useApp();
  const [phone, setPhone] = useState('+91');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [locationNote, setLocationNote] = useState('');

  const requestOtp = async () => {
    try {
      const res = await mobileApi<any>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone, channel: 'sms' }),
      });
      setOtpSent(true);
      if (res.debug_otp) setOtp(res.debug_otp);
    } catch (e: any) {
      Alert.alert('OTP Error', e.message);
    }
  };

  const verifyOtp = async () => {
    try {
      const res = await mobileApi<any>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, code: otp, device_name: 'PrimeCut Mobile' }),
      });
      await setSession(res);
    } catch (e: any) {
      Alert.alert('Verification Failed', e.message);
    }
  };

  const fetchLocationOnDemand = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'You can still enter your delivery address manually.');
      return;
    }
    const loc = await Location.getCurrentPositionAsync({});
    setLocationNote(`Lat ${loc.coords.latitude.toFixed(4)}, Lng ${loc.coords.longitude.toFixed(4)}`);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        {user ? (
          <View style={styles.card}>
            <Text style={styles.title}>{user.full_name}</Text>
            <Text style={styles.meta}>{user.phone || user.email}</Text>
            <TouchableOpacity style={styles.secondaryBtn} onPress={fetchLocationOnDemand}>
              <Text style={styles.secondaryText}>Detect Delivery GPS (Optional)</Text>
            </TouchableOpacity>
            {locationNote ? <Text style={styles.loc}>{locationNote}</Text> : null}
            <TouchableOpacity style={[styles.primaryBtn, { marginTop: 20, backgroundColor: '#B91C1C' }]} onPress={signOut}>
              <Text style={styles.primaryText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.title}>Sign In with Mobile OTP</Text>
            <Text style={styles.meta}>Secure JWT tokens stored in device Keychain / Keystore.</Text>
            <TextInput value={phone} onChangeText={setPhone} placeholder="+91 98450 12345" style={styles.input} keyboardType="phone-pad" />
            {!otpSent ? (
              <TouchableOpacity style={styles.primaryBtn} onPress={requestOtp}>
                <Text style={styles.primaryText}>Send OTP</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TextInput value={otp} onChangeText={setOtp} placeholder="Enter 6-digit OTP" style={styles.input} keyboardType="number-pad" />
                <TouchableOpacity style={styles.primaryBtn} onPress={verifyOtp}>
                  <Text style={styles.primaryText}>Verify & Sign In</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.ivory },
  container: { padding: 16 },
  card: { backgroundColor: '#FFF', borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, padding: 20 },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.espresso },
  meta: { fontSize: 13, color: COLORS.muted, marginTop: 4, marginBottom: 14 },
  input: { backgroundColor: COLORS.ivory, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, marginBottom: 12 },
  primaryBtn: { backgroundColor: COLORS.burgundy, paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  primaryText: { color: '#FFF', fontWeight: '700' },
  secondaryBtn: { backgroundColor: COLORS.parchment, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  secondaryText: { color: COLORS.espresso, fontWeight: '600', fontSize: 13 },
  loc: { marginTop: 8, fontSize: 12, color: COLORS.sage },
});
