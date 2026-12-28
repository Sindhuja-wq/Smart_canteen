import { Archive, Edit3, Plus, Search, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FoodTypeBadge } from '../../components/FoodBadge';
import Modal from '../../components/Modal';
import api, { resolveMediaUrl } from '../../services/api';

const EMPTY_FORM = {
  category_id: '',
  name: '',
  description: '',
  price: '50',
  stock_quantity: '50',
  is_available: true,
  food_type: 'veg',
  protein_type: '',
  meal_session: 'lunch',
  meal_timing: '12:00 PM - 02:30 PM',
  preparation_time_mins: '12',
  ingredients: '',
  allergens: 'None',
  image_url: '/images/veg-meals.png',
  is_special: false,
  is_mess_included: false,
};

export default function FoodManagementPage() {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('name');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [catsRes, itemsRes] = await Promise.all([
        api.get('/food/categories'),
        api.get('/food/items', {
          params: {
            search: search || undefined,
            category_id: catFilter || undefined,
            food_type: typeFilter || undefined,
            sort_by: sortBy,
          },
        }),
      ]);
      setCategories(catsRes.data);
      setItems(itemsRes.data);
    } catch {
      toast.error('Failed to load food catalog');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [catFilter, typeFilter, sortBy]);

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, category_id: categories[0]?.id ? String(categories[0].id) : '1' });
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({
      category_id: String(item.category_id),
      name: item.name,
      description: item.description || '',
      price: String(item.price),
      stock_quantity: String(item.stock_quantity),
      is_available: item.is_available,
      food_type: item.food_type,
      protein_type: item.protein_type || '',
      meal_session: item.meal_session,
      meal_timing: item.meal_timing || '12:00 PM - 02:30 PM',
      preparation_time_mins: String(item.preparation_time_mins),
      ingredients: item.ingredients || '',
      allergens: item.allergens || '',
      image_url: item.image_url || '/images/veg-meals.png',
      is_special: item.is_special,
      is_mess_included: item.is_mess_included,
    });
    setModalOpen(true);
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    setUploading(true);
    try {
      const { data } = await api.post('/food/upload-image', fd);
      setForm((p) => ({ ...p, image_url: data.image_url }));
      toast.success('Image uploaded');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Image upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      category_id: Number(form.category_id),
      price: Number(form.price),
      stock_quantity: Number(form.stock_quantity),
      preparation_time_mins: Number(form.preparation_time_mins),
      protein_type: form.protein_type || null,
    };
    try {
      if (editingId) {
        await api.put(`/food/items/${editingId}`, payload);
        toast.success('Food item updated');
      } else {
        await api.post('/food/items', payload);
        toast.success('Food item added');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to save food item');
    }
  };

  const handleArchive = async (item) => {
    try {
      await api.delete(`/food/items/${item.id}`);
      toast.success(`Archived ${item.name}`);
      loadData();
    } catch {
      toast.error('Failed to archive item');
    }
  };

  const toggleQuickAvailability = async (item) => {
    try {
      await api.put(`/food/items/${item.id}`, {
        is_available: !item.is_available,
        stock_quantity: !item.is_available && item.stock_quantity === 0 ? 25 : item.stock_quantity,
      });
      toast.success(`${item.name} marked ${!item.is_available ? 'Available' : 'Unavailable'}`);
      loadData();
    } catch {
      toast.error('Update failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">Food Management</h1>
          <p className="text-sm text-[#64748B]">
            Manage menu items, prices, stock levels, meal timings, and automatic sold-out state.
          </p>
        </div>
        <button type="button" onClick={openAdd} className="btn-primary">
          <Plus className="h-4 w-4" />
          Add Food Item
        </button>
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
            placeholder="Search dish name..."
            className="input-field pl-9"
          />
        </div>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="input-field">
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="input-field">
          <option value="">All Food Types</option>
          <option value="veg">Vegetarian</option>
          <option value="non_veg">Non-Vegetarian</option>
          <option value="egg">Egg</option>
        </select>
        <div className="flex gap-2">
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="input-field">
            <option value="name">Sort: Name</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="stock">Lowest Stock First</option>
          </select>
          <button type="button" onClick={loadData} className="btn-secondary shrink-0">
            Filter
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Dish</th>
                <th className="px-4 py-3">Category & Session</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-[#64748B]">Loading menu items...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-[#64748B]">No matching food items found.</td></tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={resolveMediaUrl(item.image_url)}
                          alt={item.name}
                          className="h-11 w-14 rounded-xl object-cover border border-[#E2E8F0]"
                        />
                        <div>
                          <p className="font-semibold text-[#0F172A]">{item.name}</p>
                          <p className="text-xs text-[#64748B] line-clamp-1 max-w-xs">{item.meal_timing}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-[#0F172A]">{item.category_name}</p>
                      <p className="capitalize text-[#64748B]">{item.meal_session.replace('_', ' ')}</p>
                    </td>
                    <td className="px-4 py-3"><FoodTypeBadge type={item.food_type} /></td>
                    <td className="px-4 py-3 font-semibold text-[#0F172A]">₹{item.price}</td>
                    <td className="px-4 py-3">
                      <span className={`font-semibold ${item.stock_quantity <= 10 ? 'text-[#DC2626]' : 'text-[#0F172A]'}`}>
                        {item.stock_quantity}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleQuickAvailability(item)}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          item.is_sold_out
                            ? 'bg-red-50 text-[#DC2626] border border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {item.is_sold_out ? 'Sold Out' : 'Available'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:bg-white hover:text-[#064E3B]"
                          title="Edit"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchive(item)}
                          className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:bg-red-50 hover:text-[#DC2626]"
                          title="Archive safely"
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Food Item' : 'Add New Food Item'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Dish Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Category *</label>
              <select
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                className="input-field"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-field"
            />
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Price (₹) *</label>
              <input
                type="number"
                min="0"
                step="0.5"
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Stock Qty *</label>
              <input
                type="number"
                min="0"
                required
                value={form.stock_quantity}
                onChange={(e) => setForm({ ...form, stock_quantity: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Food Type</label>
              <select
                value={form.food_type}
                onChange={(e) => setForm({ ...form, food_type: e.target.value })}
                className="input-field"
              >
                <option value="veg">Veg</option>
                <option value="non_veg">Non-Veg</option>
                <option value="egg">Egg</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Protein (if Non-Veg)</label>
              <select
                value={form.protein_type}
                onChange={(e) => setForm({ ...form, protein_type: e.target.value })}
                className="input-field"
              >
                <option value="">None</option>
                <option value="chicken">Chicken</option>
                <option value="mutton">Mutton</option>
                <option value="fish">Fish</option>
                <option value="egg">Egg</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Meal Session</label>
              <select
                value={form.meal_session}
                onChange={(e) => setForm({ ...form, meal_session: e.target.value })}
                className="input-field"
              >
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="snacks">Evening Snacks</option>
                <option value="dinner">Dinner</option>
                <option value="all_day">All Day</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Meal Timing</label>
              <input
                type="text"
                value={form.meal_timing}
                onChange={(e) => setForm({ ...form, meal_timing: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Prep Time (mins)</label>
              <input
                type="number"
                min="1"
                value={form.preparation_time_mins}
                onChange={(e) => setForm({ ...form, preparation_time_mins: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Ingredients</label>
              <input
                type="text"
                value={form.ingredients}
                onChange={(e) => setForm({ ...form, ingredients: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Allergens</label>
              <input
                type="text"
                value={form.allergens}
                onChange={(e) => setForm({ ...form, allergens: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
            <div>
              <label className="mb-1 block text-xs font-semibold">Image URL / Preset</label>
              <select
                value={form.image_url}
                onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                className="input-field"
              >
                <option value="/images/breakfast-thali.png">South Indian Breakfast</option>
                <option value="/images/veg-meals.png">South Indian Veg Thali</option>
                <option value="/images/nonveg-feast.png">Chicken / Mutton / Fish Special</option>
                <option value="/images/snacks-coffee.png">Evening Snacks & Filter Coffee</option>
              </select>
            </div>
            <div>
              <label className="btn-secondary w-full cursor-pointer text-xs">
                <Upload className="h-4 w-4" />
                {uploading ? 'Uploading...' : 'Upload Custom Photo'}
                <input type="file" accept="image/*" onChange={handleUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={form.is_available}
                onChange={(e) => setForm({ ...form, is_available: e.target.checked })}
              />
              Available for ordering
            </label>
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={form.is_special}
                onChange={(e) => setForm({ ...form, is_special: e.target.checked })}
              />
              Featured / Today's Special
            </label>
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={form.is_mess_included}
                onChange={(e) => setForm({ ...form, is_mess_included: e.target.checked })}
              />
              Included in Hostel Mess Plan
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              {editingId ? 'Save Changes' : 'Create Food Item'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
