import {
  ArrowRight,
  Clock,
  Megaphone,
  Search,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FoodTypeBadge, StatusBadge } from '../../components/FoodBadge';
import FoodCard from '../../components/FoodCard';
import { CardSkeleton } from '../../components/Skeleton';
import api from '../../services/api';

export default function StudentHomePage() {
  const [dash, setDash] = useState(null);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [selectedCat, setSelectedCat] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [dRes, cRes, iRes] = await Promise.all([
        api.get('/dashboard/student'),
        api.get('/food/categories'),
        api.get('/food/items', { params: { sort_by: 'special' } }),
      ]);
      setDash(dRes.data);
      setCategories(cRes.data);
      setItems(iRes.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const filteredItems = items.filter((it) => {
    const matchCat = !selectedCat || String(it.category_id) === selectedCat;
    const matchSearch =
      !search.trim() ||
      it.name.toLowerCase().includes(search.toLowerCase()) ||
      it.description.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const isHostel = dash?.student_type === 'hostel';

  if (loading) {
    return <CardSkeleton count={8} />;
  }

  return (
    <div className="space-y-8">
      {/* Hero / Personalized Greeting */}
      <section className="relative overflow-hidden rounded-2xl bg-[#064E3B] p-6 sm:p-8 text-white shadow-soft">
        <img
          src="/images/nonveg-feast.png"
          alt="Campus Dining Specials"
          className="absolute inset-0 h-full w-full object-cover opacity-25"
        />
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl space-y-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-emerald-100">
              <Sparkles className="h-3.5 w-3.5 text-[#F59E0B]" />
              {isHostel ? 'Hostel Resident Portal' : 'Day Scholar Canteen Portal'}
            </span>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold leading-tight">
              Vanakkam, {dash?.student_name?.split(' ')[0]}! Ready for your next meal?
            </h1>
            <p className="text-sm text-emerald-100/90">
              Skip the break-time queue. Pre-order fresh canteen specials or check today's published mess menu.
            </p>
          </div>

          <div className="w-full lg:w-96">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dosa, biryani, filter coffee..."
                className="w-full rounded-xl bg-white py-3 pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#64748B] shadow-lg focus:outline-none focus:ring-2 focus:ring-[#10B981]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Live Active Order Tracking Banner */}
      {dash?.active_orders?.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-lg font-bold text-[#0F172A]">Live Order Tracking</h2>
            <Link to="/student/orders" className="text-xs font-semibold text-[#064E3B] hover:underline flex items-center gap-1">
              View All Orders <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {dash.active_orders.map((ord) => (
              <Link
                key={ord.id}
                to="/student/orders"
                className="card p-4 flex items-center justify-between border-l-4 border-l-[#10B981] hover:shadow-soft transition-shadow"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#0F172A]">{ord.order_number}</span>
                    <StatusBadge status={ord.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Slot: {ord.slot_label} · Token: <strong className="text-[#064E3B]">{ord.token_code}</strong>
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-heading text-base font-bold text-[#0F172A]">₹{ord.total_amount}</p>
                  <p className="inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                    <Clock className="h-3 w-3" /> ~{ord.estimated_wait_mins}m
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Today's Included Hostel Mess Menu vs Announcements */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UtensilsCrossed className="h-5 w-5 text-[#064E3B]" />
              <div>
                <h2 className="font-heading text-base font-bold text-[#0F172A]">
                  Today's Mess Schedule
                </h2>
                <p className="text-xs text-[#64748B]">
                  {isHostel
                    ? 'Included in your hostel mess entitlement (no extra checkout needed).'
                    : 'Reference campus mess menu for today.'}
                </p>
              </div>
            </div>
            <Link to="/student/weekly-menu" className="btn-secondary px-3 py-1.5 text-xs">
              Full Weekly Menu
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {['breakfast', 'lunch', 'snacks', 'dinner'].map((sess) => {
              const dishes = dash?.todays_mess_menu?.[sess] || [];
              return (
                <div key={sess} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#064E3B] mb-2">
                    {sess}
                  </p>
                  {dishes.length === 0 ? (
                    <p className="text-xs text-[#64748B]">Not scheduled</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {dishes.map((d, idx) => (
                        <li key={idx} className="flex items-center justify-between gap-2 text-xs text-[#0F172A]">
                          <span className="font-medium">{d.dish_name}</span>
                          <FoodTypeBadge type={d.food_type} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-[#F59E0B]" />
            <h2 className="font-heading text-base font-bold text-[#0F172A]">Campus Announcements</h2>
          </div>
          {(dash?.announcements || []).length === 0 ? (
            <p className="text-xs text-[#64748B]">No active announcements.</p>
          ) : (
            <div className="space-y-2.5">
              {dash.announcements.map((a) => (
                <div key={a.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#064E3B]">
                    {a.category}
                  </span>
                  <p className="mt-1 text-xs font-semibold text-[#0F172A]">{a.title}</p>
                  <p className="mt-0.5 text-xs text-[#64748B] line-clamp-2">{a.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Paid Canteen Ordering Section with Category Filters */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-xl font-bold text-[#0F172A]">
              Order Paid Canteen Items
            </h2>
            <p className="text-xs text-[#64748B]">
              Additional fresh items available for break-time pickup with Pay at Counter.
            </p>
          </div>
          <Link to="/student/explore" className="text-xs font-semibold text-[#064E3B] hover:underline flex items-center gap-1">
            Explore Full Menu <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCat('')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors border ${
              selectedCat === ''
                ? 'bg-[#064E3B] text-white border-[#064E3B]'
                : 'bg-white text-[#475569] border-[#E2E8F0] hover:bg-[#ECFDF5]'
            }`}
          >
            All Categories
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCat(String(c.id))}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors border ${
                selectedCat === String(c.id)
                  ? 'bg-[#064E3B] text-white border-[#064E3B]'
                  : 'bg-white text-[#475569] border-[#E2E8F0] hover:bg-[#ECFDF5]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Responsive 1-2-3-4 Column Food Card Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredItems.slice(0, 12).map((item) => (
            <FoodCard key={item.id} item={item} />
          ))}
        </div>
      </section>
    </div>
  );
}
