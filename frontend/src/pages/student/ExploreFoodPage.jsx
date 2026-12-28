import { Search, Utensils } from 'lucide-react';
import { useEffect, useState } from 'react';
import EmptyState from '../../components/EmptyState';
import FoodCard from '../../components/FoodCard';
import api from '../../services/api';

export default function ExploreFoodPage() {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [catId, setCatId] = useState('');
  const [foodType, setFoodType] = useState('');
  const [session, setSession] = useState('');
  const [sortBy, setSortBy] = useState('special');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [cRes, iRes] = await Promise.all([
        api.get('/food/categories'),
        api.get('/food/items', {
          params: {
            category_id: catId || undefined,
            food_type: foodType || undefined,
            meal_session: session || undefined,
            search: search || undefined,
            sort_by: sortBy,
          },
        }),
      ]);
      setCategories(cRes.data);
      setItems(iRes.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [catId, foodType, session, sortBy]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#0F172A]">Explore Canteen Menu</h1>
        <p className="text-sm text-[#64748B]">
          Browse all canteen items with real-time stock availability and ratings.
        </p>
      </div>

      <div className="card p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Search dishes, ingredients..."
            className="input-field pl-9"
          />
        </div>
        <select value={catId} onChange={(e) => setCatId(e.target.value)} className="input-field">
          <option value="">All Categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={foodType} onChange={(e) => setFoodType(e.target.value)} className="input-field">
          <option value="">Veg & Non-Veg</option>
          <option value="veg">Veg Only</option>
          <option value="non_veg">Non-Veg Only</option>
          <option value="egg">Egg Only</option>
        </select>
        <div className="flex gap-2">
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="input-field">
            <option value="special">Featured</option>
            <option value="price_asc">Price: Low-High</option>
            <option value="price_desc">Price: High-Low</option>
            <option value="name">Name A-Z</option>
          </select>
          <button type="button" onClick={load} className="btn-primary px-3">Go</button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-[#64748B]">Loading delicious dishes...</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Utensils}
          title="No dishes match your filters"
          description="Try clearing your search or selecting another category."
          action={
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCatId('');
                setFoodType('');
                setSession('');
              }}
              className="btn-secondary"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((it) => (
            <FoodCard key={it.id} item={it} />
          ))}
        </div>
      )}
    </div>
  );
}
