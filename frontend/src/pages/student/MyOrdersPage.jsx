import { Clock, RefreshCw, ShoppingBag, Star, XCircle } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import EmptyState from '../../components/EmptyState';
import { StatusBadge } from '../../components/FoodBadge';
import Modal from '../../components/Modal';
import api from '../../services/api';

const STEPS = ['pending', 'accepted', 'preparing', 'ready', 'collected'];

export default function MyOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rateOrder, setRateOrder] = useState(null);
  const [ratings, setRatings] = useState({ quality_rating: 5, taste_rating: 5, hygiene_rating: 5, service_rating: 5, comments: '' });

  const loadOrders = async () => {
    try {
      const res = await api.get('/orders/my');
      setOrders(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
    const timer = setInterval(loadOrders, 10000);
    return () => clearInterval(timer);
  }, []);

  const handleCancel = async (order) => {
    try {
      await api.put(`/orders/${order.id}/status`, {
        status: 'cancelled',
        cancel_reason: 'Cancelled by student before preparation',
      });
      toast.success(`Order ${order.order_number} cancelled & stock restored`);
      loadOrders();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Cannot cancel this order');
    }
  };

  const submitRating = async (e) => {
    e.preventDefault();
    try {
      await api.post('/engagement/feedback', {
        order_id: rateOrder.id,
        food_item_id: rateOrder.items?.[0]?.food_item_id || null,
        ...ratings,
        is_complaint: false,
      });
      toast.success('Feedback submitted! Thank you.');
      setRateOrder(null);
    } catch {
      toast.error('Failed to submit feedback');
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-[#64748B]">Loading your orders...</div>;
  }

  if (orders.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="No orders placed yet"
        description="Browse the canteen menu and place your first order to receive a skip-the-queue token."
        action={<Link to="/student/explore" className="btn-primary">Explore Canteen Menu</Link>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">My Orders & Pickup Tokens</h1>
          <p className="text-sm text-[#64748B]">
            Live order updates every 10s. Present your QR code or single-use token at the counter.
          </p>
        </div>
        <button type="button" onClick={loadOrders} className="btn-secondary text-xs">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <div className="space-y-4">
        {orders.map((ord) => {
          const stepIdx = STEPS.indexOf(ord.status);
          return (
            <div key={ord.id} className="card p-5 space-y-4">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-sm font-bold text-[#0F172A]">{ord.order_number}</span>
                    <StatusBadge status={ord.status} />
                    <StatusBadge status={ord.payment_status} />
                  </div>
                  <p className="text-xs text-[#64748B] flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5" />
                    Slot: <strong className="text-[#0F172A]">{ord.slot_label}</strong> · Date: {ord.order_date} · Est. wait ~{ord.estimated_wait_mins} mins
                  </p>

                  {/* Progress Stepper */}
                  {ord.status !== 'cancelled' && (
                    <div className="pt-2 flex items-center gap-1 sm:gap-2">
                      {STEPS.map((st, idx) => (
                        <div key={st} className="flex-1">
                          <div
                            className={`h-1.5 rounded-full ${
                              idx <= stepIdx ? 'bg-[#10B981]' : 'bg-slate-200'
                            }`}
                          />
                          <p
                            className={`mt-1 text-[10px] capitalize ${
                              idx <= stepIdx ? 'font-bold text-[#064E3B]' : 'text-[#94A3B8]'
                            }`}
                          >
                            {st}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Items List */}
                  <div className="pt-2 space-y-1">
                    {ord.items.map((it) => (
                      <div key={it.id} className="flex justify-between text-xs text-[#0F172A] max-w-md">
                        <span>{it.food_name} × {it.quantity}</span>
                        <span className="font-semibold">₹{it.subtotal}</span>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5 text-sm font-bold text-[#064E3B] max-w-md">
                      <span>Total ({ord.payment_method.replace(/_/g, ' ')})</span>
                      <span>₹{ord.total_amount}</span>
                    </div>
                  </div>
                </div>

                {/* Token & QR Box */}
                <div className="flex flex-row md:flex-col items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 shrink-0">
                  {ord.qr_payload && (
                    <div className="rounded-xl bg-white p-2 border border-[#E2E8F0]">
                      <QRCodeSVG value={ord.qr_payload} size={84} />
                    </div>
                  )}
                  <div className="text-center">
                    <p className="text-[10px] uppercase font-semibold text-[#64748B]">Pickup Token</p>
                    <p className="font-mono text-sm font-bold text-[#064E3B]">{ord.token_code}</p>
                    {ord.token_used && (
                      <span className="text-[10px] font-semibold text-[#64748B]">Redeemed</span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {ord.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleCancel(ord)}
                        className="btn-danger px-3 py-1.5 text-xs"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel
                      </button>
                    )}
                    {ord.status === 'collected' && (
                      <button
                        type="button"
                        onClick={() => setRateOrder(ord)}
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        <Star className="h-3.5 w-3.5 text-[#F59E0B]" /> Rate Meal
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={!!rateOrder} onClose={() => setRateOrder(null)} title={`Rate Order ${rateOrder?.order_number || ''}`}>
        <form onSubmit={submitRating} className="space-y-3">
          {['quality_rating', 'taste_rating', 'hygiene_rating', 'service_rating'].map((field) => (
            <div key={field} className="flex items-center justify-between">
              <label className="text-xs font-semibold capitalize">{field.replace('_', ' ')}</label>
              <select
                value={ratings[field]}
                onChange={(e) => setRatings({ ...ratings, [field]: Number(e.target.value) })}
                className="input-field w-28"
              >
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} Stars</option>)}
              </select>
            </div>
          ))}
          <textarea
            rows={3}
            placeholder="Share your experience..."
            value={ratings.comments}
            onChange={(e) => setRatings({ ...ratings, comments: e.target.value })}
            className="input-field"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRateOrder(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Submit Rating</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
