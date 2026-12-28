import { Minus, Plus, ShoppingCart, Star } from 'lucide-react';
import { useState } from 'react';
import { useCart } from '../context/CartContext';
import { resolveMediaUrl } from '../services/api';
import { FoodTypeBadge } from './FoodBadge';

export default function FoodCard({ item }) {
  const { addItem } = useCart();
  const [qty, setQty] = useState(1);
  const soldOut = item.is_sold_out || item.stock_quantity <= 0 || !item.is_available;

  return (
    <div className="card group flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-soft">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
        <img
          src={resolveMediaUrl(item.image_url)}
          alt={item.name}
          className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
            soldOut ? 'grayscale opacity-70' : ''
          }`}
        />
        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          <FoodTypeBadge type={item.food_type} />
          {item.is_special && (
            <span className="rounded-full bg-[#F59E0B] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
              Special
            </span>
          )}
        </div>
        {soldOut && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/45">
            <span className="rounded-xl bg-[#DC2626] px-3.5 py-1.5 font-heading text-xs font-bold uppercase tracking-wider text-white shadow">
              Sold Out
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-heading text-sm font-semibold text-[#0F172A] leading-snug">
              {item.name}
            </h3>
            <span className="shrink-0 font-heading text-base font-bold text-[#064E3B]">
              ₹{item.price}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#64748B] line-clamp-2">
            {item.description || 'Freshly prepared in the campus kitchen.'}
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1 font-medium text-[#0F172A]">
              <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
              {item.avg_rating > 0 ? item.avg_rating : '4.2'}
              {item.review_count > 0 && <span className="text-[#64748B]">({item.review_count})</span>}
            </span>
            <span className={item.stock_quantity <= 10 && !soldOut ? 'text-[#F59E0B] font-semibold' : ''}>
              {soldOut ? 'Unavailable' : `${item.stock_quantity} left`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
              <button
                type="button"
                disabled={soldOut || qty <= 1}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="p-2 text-[#475569] hover:text-[#064E3B] disabled:opacity-40"
                aria-label="Decrease quantity"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-6 text-center text-xs font-bold text-[#0F172A]">{qty}</span>
              <button
                type="button"
                disabled={soldOut || qty >= item.stock_quantity}
                onClick={() => setQty((q) => Math.min(item.stock_quantity, q + 1))}
                className="p-2 text-[#475569] hover:text-[#064E3B] disabled:opacity-40"
                aria-label="Increase quantity"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              disabled={soldOut}
              onClick={() => {
                addItem(item, qty);
                setQty(1);
              }}
              className="btn-primary flex-1 py-2 text-xs"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              {soldOut ? 'Sold Out' : 'Add'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
