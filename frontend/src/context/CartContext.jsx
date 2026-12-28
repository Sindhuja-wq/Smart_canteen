import { createContext, useContext, useEffect, useState } from 'react';
import { toast } from 'sonner';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      const saved = sessionStorage.getItem('canteeniq_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    sessionStorage.setItem('canteeniq_cart', JSON.stringify(items));
  }, [items]);

  const addItem = (foodItem, qty = 1) => {
    if (foodItem.is_sold_out || foodItem.stock_quantity <= 0 || !foodItem.is_available) {
      toast.error(`${foodItem.name} is currently Sold Out`);
      return;
    }
    setItems((prev) => {
      const existing = prev.find((i) => i.id === foodItem.id);
      if (existing) {
        const nextQty = Math.min(foodItem.stock_quantity, existing.quantity + qty);
        if (nextQty === existing.quantity) {
          toast.warning(`Maximum available stock (${foodItem.stock_quantity}) reached`);
          return prev;
        }
        toast.success(`Updated ${foodItem.name} quantity (${nextQty})`);
        return prev.map((i) => (i.id === foodItem.id ? { ...i, quantity: nextQty } : i));
      }
      toast.success(`Added ${foodItem.name} to cart`);
      return [...prev, { ...foodItem, quantity: Math.min(qty, foodItem.stock_quantity) }];
    });
  };

  const updateQuantity = (id, qty) => {
    if (qty <= 0) {
      removeItem(id);
      return;
    }
    setItems((prev) =>
      prev.map((i) =>
        i.id === id ? { ...i, quantity: Math.min(i.stock_quantity || 50, qty) } : i
      )
    );
  };

  const removeItem = (id) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const clearCart = () => {
    setItems([]);
  };

  const totalCount = items.reduce((acc, i) => acc + i.quantity, 0);
  const totalAmount = items.reduce((acc, i) => acc + i.price * i.quantity, 0);

  return (
    <CartContext.Provider
      value={{ items, addItem, updateQuantity, removeItem, clearCart, totalCount, totalAmount }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
