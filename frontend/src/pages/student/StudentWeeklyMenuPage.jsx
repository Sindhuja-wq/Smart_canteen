import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FoodTypeBadge } from '../../components/FoodBadge';
import EmptyState from '../../components/EmptyState';
import api from '../../services/api';

const SESSIONS = ['breakfast', 'lunch', 'snacks', 'dinner'];

export default function StudentWeeklyMenuPage() {
  const [menus, setMenus] = useState([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [mobileDay, setMobileDay] = useState(() => (new Date().getDay() + 6) % 7);

  useEffect(() => {
    api.get('/menu').then((res) => {
      setMenus(res.data);
    }).catch(() => {});
  }, []);

  const menu = menus[selectedIdx];
  const todayWeekday = (new Date().getDay() + 6) % 7;

  if (menus.length === 0) {
    return (
      <EmptyState
        icon={Calendar}
        title="No published weekly menu yet"
        description="Once the Canteen Manager publishes the upcoming weekly schedule, it will appear here."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">{menu.title}</h1>
          <p className="text-sm text-[#64748B]">
            Published schedule ({menu.week_start_date} to {menu.week_end_date}) · Vegetarian alternatives always available.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={selectedIdx >= menus.length - 1}
            onClick={() => setSelectedIdx((i) => i + 1)}
            className="btn-secondary px-3 py-2 text-xs"
          >
            <ChevronLeft className="h-4 w-4" /> Older
          </button>
          <button
            type="button"
            disabled={selectedIdx <= 0}
            onClick={() => setSelectedIdx((i) => i - 1)}
            className="btn-secondary px-3 py-2 text-xs"
          >
            Newer <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Mobile Daily Selector */}
      <div className="lg:hidden space-y-4">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {menu.days.map((d) => (
            <button
              key={d.day_index}
              type="button"
              onClick={() => setMobileDay(d.day_index)}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold border ${
                mobileDay === d.day_index
                  ? 'bg-[#064E3B] text-white border-[#064E3B]'
                  : 'bg-white text-[#475569] border-[#E2E8F0]'
              }`}
            >
              {d.day_name.slice(0, 3)} {d.day_index === todayWeekday ? '· Today' : ''}
            </button>
          ))}
        </div>
        {menu.days
          .filter((d) => d.day_index === mobileDay)
          .map((d) => (
            <div key={d.day_index} className="space-y-3">
              {SESSIONS.map((sess) => (
                <div key={sess} className="card p-4 space-y-2">
                  <p className="text-xs font-bold uppercase text-[#064E3B]">{sess}</p>
                  {(d[sess] || []).map((it) => (
                    <div key={it.id} className="flex items-center justify-between text-sm">
                      <span className="font-medium text-[#0F172A]">{it.custom_dish_name}</span>
                      <FoodTypeBadge type={it.food_type} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ))}
      </div>

      {/* Desktop 7-Day Timetable */}
      <div className="hidden lg:block card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                <th className="p-3.5 font-heading font-semibold text-[#64748B] w-28">Session</th>
                {menu.days.map((d) => {
                  const isToday = d.day_index === todayWeekday;
                  return (
                    <th
                      key={d.day_index}
                      className={`p-3.5 font-heading font-semibold ${
                        isToday ? 'bg-[#ECFDF5] text-[#064E3B]' : 'text-[#0F172A]'
                      }`}
                    >
                      {d.day_name} {isToday && <span className="ml-1 rounded bg-[#064E3B] px-1.5 py-0.5 text-[10px] text-white">Today</span>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {SESSIONS.map((sess) => (
                <tr key={sess} className="align-top">
                  <td className="p-3.5 font-heading font-semibold uppercase text-[#064E3B] bg-[#F8FAFC]">
                    {sess}
                  </td>
                  {menu.days.map((d) => {
                    const isToday = d.day_index === todayWeekday;
                    return (
                      <td
                        key={d.day_index}
                        className={`p-3 border-l border-[#E2E8F0] space-y-2 ${isToday ? 'bg-[#ECFDF5]/35' : ''}`}
                      >
                        {(d[sess] || []).map((it) => (
                          <div key={it.id} className="rounded-xl border border-[#E2E8F0] bg-white p-2.5 space-y-1">
                            <FoodTypeBadge type={it.food_type} />
                            <p className="font-medium text-[#0F172A] leading-snug">{it.custom_dish_name}</p>
                          </div>
                        ))}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
