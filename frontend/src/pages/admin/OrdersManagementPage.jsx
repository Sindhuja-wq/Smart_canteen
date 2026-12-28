import { CheckCircle2, IndianRupee, QrCode, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '../../components/FoodBadge';
import api from '../../services/api';

const ORDER_STATUSES = ['pending', 'accepted', 'preparing', 'ready', 'collected', 'cancelled'];

export default function OrdersManagementPage() {
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [tokenCode, setTokenCode] = useState('');
  const [verifying, setVerifying] = useState(false);

  const loadOrders = async () => {
    try {
      const res = await api.get('/orders', {
        params: { status_filter: statusFilter || undefined },
      });
      setOrders(res.data);
    } catch {
      toast.error('Failed to load orders');
    }
  };

  useEffect(() => {
    loadOrders();
  }, [statusFilter]);

  const handleVerifyToken = async (e) => {
    e.preventDefault();
    if (!tokenCode.trim()) return;
    setVerifying(true);
    try {
      const res = await api.post('/orders/verify-token', { token_code: tokenCode.trim() });
      toast.success(res.data.message);
      setTokenCode('');
      loadOrders();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Token verification failed');
    } finally {
      setVerifying(false);
    }
  };

  const updateStatus = async (orderId, nextStatus) => {
    try {
      await api.put(`/orders/${orderId}/status`, { status: nextStatus });
      toast.success(`Order status updated to ${nextStatus}`);
      loadOrders();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Status update failed');
    }
  };

  const markPaid = async (orderId, currentPay) => {
    const nextPay = currentPay === 'paid' ? 'unpaid' : 'paid';
    try {
      await api.put(`/orders/${orderId}/payment`, { payment_status: nextPay });
      toast.success(`Payment marked as ${nextPay}`);
      loadOrders();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Payment update failed');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#0F172A]">
          Orders & Single-Use Token Verification
        </h1>
        <p className="text-sm text-[#64748B]">
          Verify counter pickup tokens (single-use), record Pay at Counter payments, and manage order lifecycle.
        </p>
      </div>

      {/* Token Verification Box */}
      <div className="card p-5 bg-[#ECFDF5]/60 border-[#10B981]/40">
        <form onSubmit={handleVerifyToken} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#064E3B] text-white">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <p className="font-heading text-sm font-semibold text-[#0F172A]">
                Counter Token Verification
              </p>
              <p className="text-xs text-[#64748B]">Enter or scan student's single-use pickup token</p>
            </div>
          </div>
          <div className="flex flex-1 gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#64748B]" />
              <input
                type="text"
                value={tokenCode}
                onChange={(e) => setTokenCode(e.target.value)}
                placeholder="e.g. TK-A1B2C3 or TK1228502"
                className="input-field pl-9 uppercase"
              />
            </div>
            <button type="submit" disabled={verifying} className="btn-primary shrink-0">
              <CheckCircle2 className="h-4 w-4" />
              {verifying ? 'Verifying...' : 'Redeem Token'}
            </button>
          </div>
        </form>
      </div>

      {/* Filter & Orders Table */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
          <h2 className="font-heading text-base font-semibold text-[#0F172A]">
            All Canteen Orders ({orders.length})
          </h2>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-field w-48"
          >
            <option value="">All Order Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s} className="capitalize">
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Order & Token</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3">Slot & Date</th>
                <th className="px-4 py-3">Amount & Pay</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-bold text-[#0F172A]">{ord.order_number}</p>
                    <p className="text-[11px] font-semibold text-[#064E3B]">
                      Token: {ord.token_code} {ord.token_used ? '(Used)' : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs font-semibold text-[#0F172A]">{ord.student_name}</p>
                    <p className="text-[11px] text-[#64748B]">{ord.register_number}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#0F172A]">
                    {ord.items.map((i) => `${i.food_name} ×${i.quantity}`).join(', ')}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">
                    <p>{ord.slot_label}</p>
                    <p>{ord.order_date}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs font-bold text-[#0F172A]">₹{ord.total_amount}</p>
                    <button
                      type="button"
                      onClick={() => markPaid(ord.id, ord.payment_status)}
                      disabled={ord.status === 'cancelled'}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#064E3B] hover:underline"
                    >
                      <IndianRupee className="h-3 w-3" />
                      {ord.payment_status === 'paid' ? 'Paid (Toggle)' : 'Mark Paid'}
                    </button>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={ord.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <select
                      value={ord.status}
                      disabled={ord.status === 'cancelled' || ord.status === 'collected'}
                      onChange={(e) => updateStatus(ord.id, e.target.value)}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-xs font-medium"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
