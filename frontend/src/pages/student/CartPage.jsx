import { CheckCircle2, Clock, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import EmptyState from '../../components/EmptyState';
import { useCart } from '../../context/CartContext';
import api, { resolveMediaUrl } from '../../services/api';

export default function CartPage() {
  const { items, updateQuantity, removeItem, clearCart, totalAmount } = useCart();
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [instructions, setInstructions] = useState('');
  const [placing, setPlacing] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/orders/slots', { params: { target_date: orderDate } }).then((res) => {
      setSlots(res.data);
      const avail = res.data.find((s) => s.remaining_capacity > 0);
      if (avail) setSelectedSlot(String(avail.id));
    }).catch(() => {});
  }, [orderDate]);

  const handlePlaceOrder = async () => {
    if (!selectedSlot) {
      toast.error('Please select a collection time slot');
      return;
    }
    setPlacing(true);
    try {
      const res = await api.post('/orders', {
        slot_id: Number(selectedSlot),
        order_date: orderDate,
        items: items.map((i) => ({ food_item_id: i.id, quantity: i.quantity })),
        special_instructions: instructions || null,
      });
      clearCart();
      toast.success(`Order ${res.data.order_number} placed! Token: ${res.data.token_code}`);
      navigate('/student/orders');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Order placement failed');
    } finally {
      setPlacing(false);
    }
  };

  if (items.length === 0) {
    return (
      <EmptyState
        icon={ShoppingCart}
        title="Your canteen cart is empty"
        description="Explore fresh South Indian specials, snacks, and beverages to place a pre-order."
        action={
          <Link to="/student/explore" className="btn-primary">
            Browse Canteen Menu
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#0F172A]">My Cart & Checkout</h1>
        <p className="text-sm text-[#64748B]">
          Choose a pickup slot and confirm your order. Pay conveniently at the canteen counter.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Cart Items */}
        <div className="card divide-y divide-[#E2E8F0] lg:col-span-2">
          {items.map((it) => (
            <div key={it.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                <img
                  src={resolveMediaUrl(it.image_url)}
                  alt={it.name}
                  className="h-16 w-20 rounded-xl object-cover border border-[#E2E8F0]"
                />
                <div>
                  <h3 className="font-heading text-sm font-semibold text-[#0F172A]">{it.name}</h3>
                  <p className="text-xs text-[#64748B]">₹{it.price} per serving</p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4">
                <div className="flex items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
                  <button
                    type="button"
                    onClick={() => updateQuantity(it.id, it.quantity - 1)}
                    className="p-2 text-[#475569] hover:text-[#064E3B]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-7 text-center text-xs font-bold">{it.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(it.id, it.quantity + 1)}
                    className="p-2 text-[#475569] hover:text-[#064E3B]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <span className="w-16 text-right font-heading text-sm font-bold text-[#0F172A]">
                  ₹{(it.price * it.quantity).toFixed(0)}
                </span>
                <button
                  type="button"
                  onClick={() => removeItem(it.id)}
                  className="text-[#64748B] hover:text-[#DC2626]"
                  aria-label="Remove item"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Order Summary & Slot Picker */}
        <div className="card p-5 space-y-4 h-fit">
          <h2 className="font-heading text-base font-bold text-[#0F172A]">Pickup Details</h2>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">Collection Date</label>
            <input
              type="date"
              value={orderDate}
              min={new Date().toISOString().split('T')[0]}
              onChange={(e) => setOrderDate(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
              Select Collection Slot *
            </label>
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {slots.map((sl) => {
                const full = sl.remaining_capacity <= 0;
                return (
                  <button
                    key={sl.id}
                    type="button"
                    disabled={full}
                    onClick={() => setSelectedSlot(String(sl.id))}
                    className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-all ${
                      selectedSlot === String(sl.id)
                        ? 'border-[#064E3B] bg-[#ECFDF5] text-[#064E3B] font-semibold'
                        : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                    } disabled:opacity-45`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      {sl.label}
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      {full ? 'Full' : `${sl.remaining_capacity} left`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
              Special Instructions (optional)
            </label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g. Less spicy, pack separately..."
              className="input-field"
            />
          </div>

          <div className="border-t border-[#E2E8F0] pt-3 space-y-2 text-sm">
            <div className="flex justify-between text-xs text-[#64748B]">
              <span>Payment Method</span>
              <span className="font-semibold text-[#0F172A]">Pay at Counter</span>
            </div>
            <div className="flex justify-between font-heading text-base font-bold text-[#0F172A]">
              <span>Total Amount</span>
              <span className="text-[#064E3B]">₹{totalAmount.toFixed(0)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={placing}
            onClick={handlePlaceOrder}
            className="btn-primary w-full py-3"
          >
            <CheckCircle2 className="h-4 w-4" />
            {placing ? 'Confirming Order...' : 'Confirm Order & Get Token'}
          </button>
        </div>
      </div>
    </div>
  );
}
