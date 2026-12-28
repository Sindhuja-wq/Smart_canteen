import {
  AlertTriangle,
  ArrowRight,
  CalendarRange,
  ChefHat,
  ClipboardCheck,
  IndianRupee,
  PackageOpen,
  ShoppingBag,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  UserX,
  Utensils,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusBadge } from '../../components/FoodBadge';
import { CardSkeleton } from '../../components/Skeleton';
import api from '../../services/api';

const PIE_COLORS = ['#10B981', '#F59E0B'];

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      const res = await api.get('/dashboard/admin');
      setData(res.data);
    } catch {
      // handled silently
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton count={8} />
      </div>
    );
  }

  const k = data?.kpis || {};

  const kpiCards = [
    { label: 'Total Students', value: k.total_students ?? 0, sub: `${k.total_hostel_students ?? 0} hostel · ${k.day_scholars_requiring_food ?? 0} day food`, icon: Users, tone: 'bg-[#ECFDF5] text-[#064E3B]' },
    { label: 'Present Today', value: k.students_present_today ?? 0, sub: `${k.not_marked_today ?? 0} unmarked`, icon: UserCheck, tone: 'bg-emerald-50 text-emerald-700' },
    { label: 'Absent Today', value: k.students_absent_today ?? 0, sub: 'Marked absent', icon: UserX, tone: 'bg-amber-50 text-amber-700' },
    { label: "Today's Orders", value: k.todays_orders ?? 0, sub: `${k.pending_orders ?? 0} active in queue`, icon: ShoppingBag, tone: 'bg-sky-50 text-sky-700' },
    { label: 'Expected Meal Demand', value: k.expected_meal_demand ?? 0, sub: 'Total daily servings', icon: Utensils, tone: 'bg-[#ECFDF5] text-[#064E3B]' },
    { label: 'Recommended Prep Qty', value: k.recommended_preparation_quantity ?? 0, sub: 'Includes safety buffer', icon: TrendingUp, tone: 'bg-emerald-50 text-emerald-700' },
    { label: "Today's Revenue", value: `₹${Number(k.todays_revenue ?? 0).toLocaleString('en-IN')}`, sub: 'Recorded paid orders', icon: IndianRupee, tone: 'bg-[#ECFDF5] text-[#064E3B]' },
    { label: 'Surplus / Waste Rate', value: `${k.surplus_percentage ?? 0}% / ${k.waste_percentage ?? 0}%`, sub: `${k.low_stock_count ?? 0} low-stock items`, icon: Trash2, tone: 'bg-red-50 text-[#DC2626]' },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">
            Campus Dining Operations Overview
          </h1>
          <p className="text-sm text-[#64748B]">
            Live database metrics across hostel attendance, demand forecasting, orders, and wastage.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/attendance" className="btn-secondary text-xs">
            <ClipboardCheck className="h-4 w-4 text-[#064E3B]" />
            Mark Attendance
          </Link>
          <Link to="/admin/demand" className="btn-secondary text-xs">
            <TrendingUp className="h-4 w-4 text-[#064E3B]" />
            Demand Engine
          </Link>
          <Link to="/admin/weekly-menu" className="btn-primary text-xs">
            <CalendarRange className="h-4 w-4" />
            Plan Weekly Menu
          </Link>
          <Link to="/admin/kitchen" className="btn-accent text-xs">
            <ChefHat className="h-4 w-4" />
            Kitchen Display
          </Link>
        </div>
      </div>

      {/* Warning banner if unmarked students or low stock */}
      {(k.not_marked_today > 0 || k.low_stock_count > 0) && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {k.not_marked_today > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 shrink-0 text-[#F59E0B]" />
                <span>
                  <strong>{k.not_marked_today}</strong> hostel student(s) have unmarked attendance today.
                </span>
              </div>
              <Link to="/admin/attendance" className="text-xs font-semibold underline shrink-0">
                Mark Now
              </Link>
            </div>
          )}
          {k.low_stock_count > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
              <div className="flex items-center gap-2.5">
                <PackageOpen className="h-5 w-5 shrink-0 text-[#DC2626]" />
                <span>
                  <strong>{k.low_stock_count}</strong> ingredient(s) below minimum stock threshold.
                </span>
              </div>
              <Link to="/admin/inventory" className="text-xs font-semibold underline shrink-0">
                Restock
              </Link>
            </div>
          )}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card p-5 transition-shadow hover:shadow-soft">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    {card.label}
                  </p>
                  <p className="mt-2 font-heading text-2xl font-bold text-[#0F172A]">
                    {card.value}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">{card.sub}</p>
                </div>
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1: Prepared vs Served + Weekly Demand & Sales */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-heading text-base font-semibold text-[#0F172A]">
                Prepared vs Served Meals & Waste Trend
              </h2>
              <p className="text-xs text-[#64748B]">Last 7 days kitchen performance</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.weekly_series || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="prepared" name="Prepared" fill="#064E3B" radius={[6, 6, 0, 0]} />
                <Bar dataKey="served" name="Served" fill="#10B981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="discarded" name="Discarded" fill="#DC2626" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-heading text-base font-semibold text-[#0F172A]">
                Daily Revenue & Order Volume
              </h2>
              <p className="text-xs text-[#64748B]">Recorded paid revenue (₹) and daily orders</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.weekly_series || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue (₹)"
                  stroke="#064E3B"
                  fill="#10B981"
                  fillOpacity={0.2}
                />
                <Line type="monotone" dataKey="orders" name="Orders" stroke="#F59E0B" strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Veg vs Non-Veg + Most Ordered + Peak Hours */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card p-5">
          <h2 className="font-heading text-base font-semibold text-[#0F172A]">
            Veg vs Non-Veg Demand
          </h2>
          <p className="mb-3 text-xs text-[#64748B]">Today's expected meal breakdown</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.veg_vs_non_veg || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={4}
                >
                  {(data?.veg_vs_non_veg || []).map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-heading text-base font-semibold text-[#0F172A]">
            Most Ordered Items
          </h2>
          <p className="mb-3 text-xs text-[#64748B]">Top canteen items by quantity</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.most_ordered_items || []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={120}
                  tick={{ fontSize: 11, fill: '#0F172A' }}
                />
                <Tooltip />
                <Bar dataKey="quantity" name="Units Ordered" fill="#064E3B" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-heading text-base font-semibold text-[#0F172A]">
            Peak Ordering Hours
          </h2>
          <p className="mb-3 text-xs text-[#64748B]">Break-time queue distribution</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.peak_ordering_hours || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="orders"
                  name="Orders"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#064E3B' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Row: Session Prep Recommendations + Recent Orders + Low Stock Alerts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-heading text-base font-semibold text-[#0F172A]">
              Today's Prep Recommendations
            </h2>
            <Link to="/admin/demand" className="text-xs font-semibold text-[#064E3B] hover:underline flex items-center gap-1">
              Details <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-3">
            {(data?.session_estimates || []).map((se) => (
              <div
                key={se.meal_session}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5"
              >
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#0F172A]">
                    {se.meal_session}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Veg: {se.expected_veg} · Non-Veg: {se.expected_non_veg}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-heading text-base font-bold text-[#064E3B]">
                    {se.recommended_servings}
                  </p>
                  <p className="text-[10px] text-[#64748B]">servings</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-heading text-base font-semibold text-[#0F172A]">
              Recent Canteen Orders
            </h2>
            <Link to="/admin/orders" className="text-xs font-semibold text-[#064E3B] hover:underline flex items-center gap-1">
              Manage Orders <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs font-semibold uppercase text-[#64748B]">
                  <th className="py-2.5 pr-4">Order #</th>
                  <th className="py-2.5 pr-4">Student</th>
                  <th className="py-2.5 pr-4">Slot</th>
                  <th className="py-2.5 pr-4">Amount</th>
                  <th className="py-2.5 pr-4">Payment</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {(data?.recent_orders || []).map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#0F172A]">
                      {ord.order_number}
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium text-[#0F172A]">
                      {ord.student_name}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#64748B]">{ord.slot_label}</td>
                    <td className="py-3 pr-4 text-xs font-semibold text-[#0F172A]">
                      ₹{ord.total_amount}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={ord.payment_status} />
                    </td>
                    <td className="py-3">
                      <StatusBadge status={ord.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
