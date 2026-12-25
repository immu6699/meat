import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { CartItem, PrepOption, Product } from '../types/api';

interface CartContextValue {
  items: CartItem[];
  festivalId: number | null;
  setFestivalId: (id: number | null) => void;
  addItem: (product: Product, quantity_kg: number, prep: PrepOption | null, custom_instructions?: string) => void;
  updateQty: (key: string, quantity_kg: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  itemCount: number;
  totalWeightKg: number;
  estimatedMeatSubtotal: number;
}

const CART_KEY = 'primecut_cart_v1';
const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [festivalId, setFestivalId] = useState<number | null>(() => {
    const saved = localStorage.getItem('primecut_festival_id');
    return saved ? Number(saved) : null;
  });

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    if (festivalId !== null) localStorage.setItem('primecut_festival_id', String(festivalId));
    else localStorage.removeItem('primecut_festival_id');
  }, [festivalId]);

  const addItem = useCallback(
    (product: Product, quantity_kg: number, prep: PrepOption | null, custom_instructions = '') => {
      const key = `${product.id}_${prep?.id ?? 0}_${custom_instructions.trim().slice(0, 32)}`;
      setItems((prev) => {
        const idx = prev.findIndex((i) => i.key === key);
        if (idx >= 0) {
          const updated = [...prev];
          const maxQty = Number(product.max_qty_kg);
          updated[idx] = {
            ...updated[idx],
            quantity_kg: Math.min(maxQty, Number((updated[idx].quantity_kg + quantity_kg).toFixed(3))),
          };
          return updated;
        }
        return [...prev, { key, product, quantity_kg, prep, custom_instructions: custom_instructions.trim() }];
      });
    },
    []
  );

  const updateQty = useCallback((key: string, quantity_kg: number) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.key !== key) return it;
        const clamped = Math.max(
          Number(it.product.min_qty_kg),
          Math.min(Number(it.product.max_qty_kg), Number(quantity_kg.toFixed(3)))
        );
        return { ...it, quantity_kg: clamped };
      })
    );
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((prev) => prev.filter((it) => it.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const totalWeightKg = items.reduce((acc, it) => acc + Number(it.quantity_kg), 0);
  const estimatedMeatSubtotal = items.reduce(
    (acc, it) => acc + Number(it.product.price_per_kg) * Number(it.quantity_kg),
    0
  );

  return (
    <CartContext.Provider
      value={{
        items,
        festivalId,
        setFestivalId,
        addItem,
        updateQty,
        removeItem,
        clearCart,
        itemCount: items.length,
        totalWeightKg,
        estimatedMeatSubtotal,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
