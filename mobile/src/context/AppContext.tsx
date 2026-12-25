import React, { createContext, useContext, useEffect, useState } from 'react';
import { clearTokens, getAccessToken, mobileApi, saveTokens } from '../services/api';
import { registerForPushNotificationsAsync } from '../services/notifications';

export interface MobileCartItem {
  key: string;
  product: any;
  quantity_kg: number;
  prep: any | null;
  custom_instructions: string;
}

interface AppContextValue {
  user: any | null;
  setSession: (tokenRes: any) => Promise<void>;
  signOut: () => Promise<void>;
  cart: MobileCartItem[];
  festivalId: number | null;
  setFestivalId: (id: number | null) => void;
  addToCart: (product: any, quantity_kg: number, prep: any | null, custom_instructions?: string) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<any | null>(null);
  const [cart, setCart] = useState<MobileCartItem[]>([]);
  const [festivalId, setFestivalId] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) return;
      try {
        const me = await mobileApi('/auth/me');
        setUser(me);
      } catch {
        await clearTokens();
      }
    })();
  }, []);

  const setSession = async (tokenRes: any) => {
    await saveTokens(tokenRes.access_token, tokenRes.refresh_token);
    setUser(tokenRes.user);
    registerForPushNotificationsAsync().catch(() => null);
  };

  const signOut = async () => {
    await clearTokens();
    setUser(null);
  };

  const addToCart = (product: any, quantity_kg: number, prep: any | null, custom_instructions = '') => {
    const key = `${product.id}_${prep?.id ?? 0}`;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity_kg: copy[idx].quantity_kg + quantity_kg };
        return copy;
      }
      return [...prev, { key, product, quantity_kg, prep, custom_instructions }];
    });
  };

  const removeFromCart = (key: string) => setCart((prev) => prev.filter((i) => i.key !== key));
  const clearCart = () => setCart([]);

  return (
    <AppContext.Provider
      value={{ user, setSession, signOut, cart, festivalId, setFestivalId, addToCart, removeFromCart, clearCart }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
