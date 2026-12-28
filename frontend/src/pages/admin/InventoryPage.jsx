import { AlertTriangle, Clock, MinusCircle, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import Modal from '../../components/Modal';
import api from '../../services/api';

export default function InventoryPage() {
  const [data, setData] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [usageItem, setUsageItem] = useState(null);
  const [usageQty, setUsageQty] = useState('');
  const [usageReason, setUsageReason] = useState('Daily kitchen preparation');
  const [form, setForm] = useState({
    ingredient_name: '',
    available_quantity: '20',
    unit: 'kg',
    min_threshold: '5',
    purchase_cost_per_unit: '100',
    expiry_date: '',
    supplier_name: '',
  });

  const loadData = async () => {
    try {
      const res = await api.get('/inventory');
      setData(res.data);
    } catch {
      toast.error('Failed to load inventory');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      await api.post('/inventory', {
        ...form,
        available_quantity: Number(form.available_quantity),
        min_threshold: Number(form.min_threshold),
        purchase_cost_per_unit: Number(form.purchase_cost_per_unit),
        expiry_date: form.expiry_date || null,
      });
      toast.success('Ingredient added');
      setAddOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to add ingredient');
    }
  };

  const handleRestock = async (item, addQty = 20) => {
    try {
      await api.put(`/inventory/${item.id}`, {
        available_quantity: Number((item.available_quantity + addQty).toFixed(2)),
      });
      toast.success(`Restocked +${addQty} ${item.unit} of ${item.ingredient_name}`);
      loadData();
    } catch {
      toast.error('Restock failed');
    }
  };

  const handleRecordUsage = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/inventory/${usageItem.id}`, {
        usage_quantity: Number(usageQty),
        usage_reason: usageReason,
      });
      toast.success('Ingredient usage logged');
      setUsageItem(null);
      setUsageQty('');
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to log usage');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">
            Ingredient Inventory & Recipe Feasibility
          </h1>
          <p className="text-sm text-[#64748B]">
            Monitor ingredient stock, low-stock and expiry alerts, usage logs, and recipe-based dish capacity.
          </p>
        </div>
        <button type="button" onClick={() => setAddOpen(true)} className="btn-primary text-xs">
          <Plus className="h-4 w-4" />
          Add Ingredient
        </button>
      </div>

      {/* Alert Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-xs font-semibold text-[#64748B]">Total Tracked Ingredients</p>
          <p className="mt-1 font-heading text-2xl font-bold text-[#0F172A]">{data?.items?.length || 0}</p>
        </div>
        <div className="card p-4 border-red-200 bg-red-50/50">
          <p className="text-xs font-semibold text-[#DC2626] flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4" /> Low Stock Alerts
          </p>
          <p className="mt-1 font-heading text-2xl font-bold text-[#DC2626]">{data?.low_stock_count || 0}</p>
        </div>
        <div className="card p-4 border-amber-200 bg-amber-50/50">
          <p className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
            <Clock className="h-4 w-4" /> Expiring Within 5 Days
          </p>
          <p className="mt-1 font-heading text-2xl font-bold text-amber-800">{data?.expiring_soon_count || 0}</p>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Ingredient</th>
                <th className="px-4 py-3">Available</th>
                <th className="px-4 py-3">Min Threshold</th>
                <th className="px-4 py-3">Unit Cost</th>
                <th className="px-4 py-3">Expiry</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {(data?.items || []).map((item) => (
                <tr key={item.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#0F172A]">{item.ingredient_name}</p>
                    <div className="flex gap-1.5 mt-0.5">
                      {item.is_low_stock && (
                        <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-[#DC2626]">
                          LOW STOCK
                        </span>
                      )}
                      {item.is_expiring_soon && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          EXPIRES IN {item.days_to_expiry}D
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-bold text-[#0F172A]">
                    {item.available_quantity} {item.unit}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">{item.min_threshold} {item.unit}</td>
                  <td className="px-4 py-3 text-xs">₹{item.purchase_cost_per_unit}/{item.unit}</td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">{item.expiry_date || '-'}</td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">{item.supplier_name || '-'}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRestock(item, 20)}
                        className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs font-semibold text-[#064E3B] hover:bg-[#ECFDF5]"
                      >
                        +20 {item.unit}
                      </button>
                      <button
                        type="button"
                        onClick={() => setUsageItem(item)}
                        className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs font-semibold text-[#475569] hover:bg-slate-100 inline-flex items-center gap-1"
                      >
                        <MinusCircle className="h-3.5 w-3.5" /> Use
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Menu Feasibility & Usage History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="font-heading text-base font-semibold text-[#0F172A] mb-3">
            Ingredient Availability-Based Menu Feasibility
          </h2>
          <div className="space-y-2.5">
            {(data?.menu_suggestions || []).map((ms) => (
              <div key={ms.food_item_id} className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs">
                <div>
                  <p className="font-semibold text-[#0F172A]">{ms.food_name}</p>
                  <p className="text-[#64748B]">Limiting ingredient: {ms.limiting_ingredient}</p>
                </div>
                <span className={`font-heading text-sm font-bold ${ms.max_possible_servings < 80 ? 'text-[#DC2626]' : 'text-[#064E3B]'}`}>
                  Up to {ms.max_possible_servings} servings
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-heading text-base font-semibold text-[#0F172A] mb-3">
            Recent Ingredient Usage Log
          </h2>
          <div className="space-y-2">
            {(data?.usage_history || []).length === 0 ? (
              <p className="text-xs text-[#64748B]">No usage logs recorded yet.</p>
            ) : (
              data.usage_history.map((u) => (
                <div key={u.id} className="flex items-center justify-between border-b border-[#E2E8F0] py-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#0F172A]">{u.ingredient_name}</p>
                    <p className="text-[#64748B]">{u.reason} · {u.usage_date}</p>
                  </div>
                  <span className="font-semibold text-[#DC2626]">-{u.quantity_used} {u.unit}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Add Ingredient Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Inventory Ingredient">
        <form onSubmit={handleAdd} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold">Ingredient Name *</label>
            <input required value={form.ingredient_name} onChange={(e) => setForm({ ...form, ingredient_name: e.target.value })} className="input-field" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Quantity *</label>
              <input type="number" step="0.1" min="0" required value={form.available_quantity} onChange={(e) => setForm({ ...form, available_quantity: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Unit</label>
              <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="input-field">
                <option value="kg">kg</option>
                <option value="L">L</option>
                <option value="pcs">pcs</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Min Threshold</label>
              <input type="number" step="0.1" min="0" value={form.min_threshold} onChange={(e) => setForm({ ...form, min_threshold: e.target.value })} className="input-field" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Cost per Unit (₹)</label>
              <input type="number" min="0" value={form.purchase_cost_per_unit} onChange={(e) => setForm({ ...form, purchase_cost_per_unit: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Expiry Date</label>
              <input type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} className="input-field" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Supplier</label>
            <input value={form.supplier_name} onChange={(e) => setForm({ ...form, supplier_name: e.target.value })} className="input-field" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Add Ingredient</button>
          </div>
        </form>
      </Modal>

      {/* Log Usage Modal */}
      <Modal open={!!usageItem} onClose={() => setUsageItem(null)} title={`Log Usage: ${usageItem?.ingredient_name || ''}`}>
        <form onSubmit={handleRecordUsage} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold">Quantity Used ({usageItem?.unit}) *</label>
            <input type="number" step="0.1" min="0.1" required value={usageQty} onChange={(e) => setUsageQty(e.target.value)} className="input-field" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Reason</label>
            <input value={usageReason} onChange={(e) => setUsageReason(e.target.value)} className="input-field" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUsageItem(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Record Usage</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
