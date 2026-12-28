import { Lightbulb, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import Modal from '../../components/Modal';
import api from '../../services/api';

export default function WastagePage() {
  const [data, setData] = useState(null);
  const [foodItems, setFoodItems] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    record_date: new Date().toISOString().split('T')[0],
    meal_session: 'lunch',
    food_item_id: '',
    dish_name: '',
    prepared_quantity: '80',
    served_quantity: '72',
    discarded_quantity: '5',
    unit: 'servings',
    estimated_cost_loss: '300',
    reason: 'Attendance drop during afternoon',
  });

  const loadData = async () => {
    try {
      const [wRes, fRes] = await Promise.all([
        api.get('/wastage', { params: { days: 30 } }),
        api.get('/food/items'),
      ]);
      setData(wRes.data);
      setFoodItems(fRes.data);
    } catch {
      toast.error('Failed to load food wastage analytics');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    const prep = Number(form.prepared_quantity);
    const srv = Number(form.served_quantity);
    const disc = Number(form.discarded_quantity);
    if (srv > prep) {
      toast.error('Served quantity cannot exceed prepared quantity');
      return;
    }
    if (disc > prep - srv) {
      toast.error('Discarded quantity cannot exceed remaining surplus');
      return;
    }
    try {
      await api.post('/wastage', {
        record_date: form.record_date,
        meal_session: form.meal_session,
        food_item_id: form.food_item_id ? Number(form.food_item_id) : null,
        dish_name: form.dish_name,
        prepared_quantity: prep,
        served_quantity: srv,
        remaining_quantity: Math.max(0, prep - srv),
        discarded_quantity: disc,
        unit: form.unit,
        estimated_cost_loss: Number(form.estimated_cost_loss),
        reason: form.reason,
      });
      toast.success('Wastage record logged');
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to record wastage');
    }
  };

  const handleDelete = async (id) => {
    await api.delete(`/wastage/${id}`);
    toast.success('Record removed');
    loadData();
  };

  const sum = data?.summary || { today: {}, weekly: {}, monthly: {} };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">
            Food Wastage Analytics & Control
          </h1>
          <p className="text-sm text-[#64748B]">
            Track prepared vs served meals, separate surplus from discarded waste, and analyze financial loss.
          </p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="btn-primary text-xs">
          <Plus className="h-4 w-4" />
          Log Wastage Entry
        </button>
      </div>

      {/* Summary Periods */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          { title: "Today's Summary", s: sum.today },
          { title: 'Weekly (7 Days)', s: sum.weekly },
          { title: 'Monthly (30 Days)', s: sum.monthly },
        ].map(({ title, s }) => (
          <div key={title} className="card p-5 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">{title}</p>
            <div className="flex items-baseline justify-between">
              <p className="font-heading text-2xl font-bold text-[#DC2626]">
                {s.actual_waste_percentage ?? 0}% <span className="text-xs font-normal text-[#64748B]">discarded</span>
              </p>
              <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                Surplus: {s.surplus_percentage ?? 0}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E2E8F0] text-xs">
              <div>Prepared: <strong>{s.prepared ?? 0}</strong></div>
              <div>Served: <strong>{s.served ?? 0}</strong></div>
              <div>Loss: <strong className="text-[#DC2626]">₹{s.estimated_cost_loss ?? 0}</strong></div>
            </div>
          </div>
        ))}
      </div>

      {/* Charts & Data-Driven Suggestions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2 className="font-heading text-base font-semibold text-[#0F172A] mb-3">
            Prepared vs Served vs Discarded Comparison
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="prepared" name="Prepared" fill="#064E3B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="served" name="Served" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="discarded" name="Discarded" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5 text-[#F59E0B]" />
            <h2 className="font-heading text-base font-semibold text-[#0F172A]">
              Prep Quantity Recommendations
            </h2>
          </div>
          {(data?.suggestions || []).length === 0 ? (
            <p className="text-xs text-[#64748B]">
              All recorded dishes are currently within efficient waste thresholds (&lt;5%).
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.suggestions.map((sg) => (
                <div key={sg.dish_name} className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs">
                  <p className="font-semibold text-[#0F172A]">{sg.dish_name}</p>
                  <p className="mt-1 text-[#475569]">{sg.note}</p>
                  <p className="mt-1 font-semibold text-[#064E3B]">
                    Suggested target: {sg.recommended_target} servings (vs avg {sg.avg_prepared})
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Records Table */}
      <div className="card overflow-hidden">
        <div className="border-b border-[#E2E8F0] px-5 py-4">
          <h2 className="font-heading text-base font-semibold text-[#0F172A]">Wastage Ledger</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Date & Session</th>
                <th className="px-4 py-3">Dish</th>
                <th className="px-4 py-3">Prepared</th>
                <th className="px-4 py-3">Served</th>
                <th className="px-4 py-3">Surplus (%)</th>
                <th className="px-4 py-3">Discarded (%)</th>
                <th className="px-4 py-3">Cost Loss</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3 text-right">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {(data?.records || []).map((r) => (
                <tr key={r.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-4 py-3 text-xs">
                    <p className="font-semibold text-[#0F172A]">{r.record_date}</p>
                    <p className="capitalize text-[#64748B]">{r.meal_session}</p>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-[#0F172A]">{r.dish_name}</td>
                  <td className="px-4 py-3 text-xs">{r.prepared_quantity} {r.unit}</td>
                  <td className="px-4 py-3 text-xs">{r.served_quantity} {r.unit}</td>
                  <td className="px-4 py-3 text-xs font-medium text-amber-700">
                    {r.surplus_quantity} ({r.surplus_percentage}%)
                  </td>
                  <td className="px-4 py-3 text-xs font-bold text-[#DC2626]">
                    {r.discarded_quantity} ({r.actual_waste_percentage}%)
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">₹{r.estimated_cost_loss}</td>
                  <td className="px-4 py-3 text-xs text-[#64748B] max-w-xs">{r.reason}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => handleDelete(r.id)} className="text-[#64748B] hover:text-[#DC2626]">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Wastage Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Food Wastage">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Date *</label>
              <input type="date" required value={form.record_date} onChange={(e) => setForm({ ...form, record_date: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Meal Session</label>
              <select value={form.meal_session} onChange={(e) => setForm({ ...form, meal_session: e.target.value })} className="input-field">
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="snacks">Snacks</option>
                <option value="dinner">Dinner</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Select Dish (or type below)</label>
            <select
              value={form.food_item_id}
              onChange={(e) => {
                const fid = e.target.value;
                const match = foodItems.find((f) => String(f.id) === fid);
                setForm({ ...form, food_item_id: fid, dish_name: match ? match.name : form.dish_name });
              }}
              className="input-field"
            >
              <option value="">-- Custom Dish --</option>
              {foodItems.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Dish Name *</label>
            <input required value={form.dish_name} onChange={(e) => setForm({ ...form, dish_name: e.target.value })} className="input-field" />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Prepared *</label>
              <input type="number" min="0" step="0.5" required value={form.prepared_quantity} onChange={(e) => setForm({ ...form, prepared_quantity: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Served *</label>
              <input type="number" min="0" step="0.5" required value={form.served_quantity} onChange={(e) => setForm({ ...form, served_quantity: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Discarded *</label>
              <input type="number" min="0" step="0.5" required value={form.discarded_quantity} onChange={(e) => setForm({ ...form, discarded_quantity: e.target.value })} className="input-field" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Estimated Loss (₹)</label>
              <input type="number" min="0" value={form.estimated_cost_loss} onChange={(e) => setForm({ ...form, estimated_cost_loss: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Unit</label>
              <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="input-field" />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Reason for Wastage</label>
            <input required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="input-field" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Entry</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
