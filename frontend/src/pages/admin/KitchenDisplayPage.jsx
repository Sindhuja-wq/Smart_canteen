import { ArrowRight, ChefHat, Clock, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '../../components/FoodBadge';
import api from '../../services/api';

const COLUMNS = [
  { key: 'new', title: 'New Orders', statuses: ['pending', 'accepted'], nextStatus: 'preparing', nextLabel: 'Start Preparing', accent: 'border-t-amber-500' },
  { key: 'preparing', title: 'Preparing', statuses: ['preparing'], nextStatus: 'ready', nextLabel: 'Mark Ready', accent: 'border-t-indigo-500' },
  { key: 'ready', title: 'Ready for Collection', statuses: ['ready'], nextStatus: 'collected', nextLabel: 'Mark Collected', accent: 'border-t-[#10B981]' },
  { key: 'completed', title: 'Completed', statuses: ['collected'], nextStatus: null, nextLabel: null, accent: 'border-t-slate-400' },
];

function elapsedMins(createdAt) {
  const diff = Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 60000));
  return `${diff}m ago`;
}

export default function KitchenDisplayPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = async () => {
    try {
      const res = await api.get('/orders');
      setOrders(res.data.filter((o) => o.status !== 'cancelled'));
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
    const timer = setInterval(loadOrders, 10000);
    return () => clearInterval(timer);
  }, []);

  const advanceOrder = async (orderId, nextStatus) => {
    try {
      await api.put(`/orders/${orderId}/status`, { status: nextStatus });
      toast.success(`Order moved to ${nextStatus}`);
      loadOrders();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Update failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#064E3B] text-white">
            <ChefHat className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-bold text-[#0F172A]">
              Kitchen Display System (KDS)
            </h1>
            <p className="text-sm text-[#64748B]">
              Prioritized by collection slot deadline & FIFO. Auto-refreshes every 10 seconds.
            </p>
          </div>
        </div>
        <button type="button" onClick={loadOrders} className="btn-secondary text-xs">
          <RefreshCw className="h-4 w-4" />
          Refresh Now
        </button>
      </div>

      {loading ? (
        <div className="card p-10 text-center text-sm text-[#64748B]">Loading kitchen queue...</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const colOrders = orders.filter((o) => col.statuses.includes(o.status));
            return (
              <div
                key={col.key}
                className={`card border-t-4 ${col.accent} flex flex-col bg-[#F8FAFC] p-3 min-h-[420px]`}
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <h2 className="font-heading text-sm font-bold text-[#0F172A]">{col.title}</h2>
                  <span className="rounded-full bg-white border border-[#E2E8F0] px-2.5 py-0.5 text-xs font-bold text-[#064E3B]">
                    {colOrders.length}
                  </span>
                </div>

                <div className="space-y-3 flex-1">
                  {colOrders.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#CBD5E1] p-6 text-center text-xs text-[#64748B]">
                      No orders in {col.title}
                    </div>
                  ) : (
                    colOrders.map((ord) => (
                      <div key={ord.id} className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-sm space-y-2.5">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="font-mono text-xs font-bold text-[#0F172A]">{ord.order_number}</p>
                            <p className="text-[11px] font-semibold text-[#064E3B]">Token: {ord.token_code}</p>
                          </div>
                          <StatusBadge status={ord.status} />
                        </div>

                        <ul className="space-y-1 border-y border-[#E2E8F0] py-2 text-xs text-[#0F172A]">
                          {ord.items.map((it) => (
                            <li key={it.id} className="flex justify-between font-medium">
                              <span>{it.food_name}</span>
                              <span className="font-bold text-[#064E3B]">×{it.quantity}</span>
                            </li>
                          ))}
                        </ul>

                        <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                          <span>Slot: {ord.slot_label}</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {elapsedMins(ord.created_at)}
                          </span>
                        </div>

                        {col.nextStatus && (
                          <button
                            type="button"
                            onClick={() => advanceOrder(ord.id, col.nextStatus)}
                            className="btn-primary w-full py-2 text-xs"
                          >
                            {col.nextLabel}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
