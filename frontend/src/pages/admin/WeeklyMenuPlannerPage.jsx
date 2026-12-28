import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  PackageCheck,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FoodTypeBadge, StatusBadge } from '../../components/FoodBadge';
import Modal from '../../components/Modal';
import api from '../../services/api';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SESSIONS = ['breakfast', 'lunch', 'snacks', 'dinner'];

function getMonday(d) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  date.setDate(diff);
  return date.toISOString().split('T')[0];
}

export default function WeeklyMenuPlannerPage() {
  const [menus, setMenus] = useState([]);
  const [selectedMenu, setSelectedMenu] = useState(null);
  const [weekStart, setWeekStart] = useState(() => getMonday(new Date()));
  const [nonVegDays, setNonVegDays] = useState([1, 3, 5]);
  const [foodItems, setFoodItems] = useState([]);
  const [ingredientCheck, setIngredientCheck] = useState(null);
  const [generating, setGenerating] = useState(false);

  // Edit slot modal
  const [editSlot, setEditSlot] = useState(null);
  const [slotDishName, setSlotDishName] = useState('');
  const [slotFoodType, setSlotFoodType] = useState('veg');
  const [slotFoodId, setSlotFoodId] = useState('');

  const loadMenus = async () => {
    try {
      const [mRes, fRes] = await Promise.all([
        api.get('/menu'),
        api.get('/food/items'),
      ]);
      setMenus(mRes.data);
      setFoodItems(fRes.data);
      const match = mRes.data.find((m) => m.week_start_date === weekStart) || mRes.data[0];
      setSelectedMenu(match || null);
      if (match) {
        setNonVegDays(match.non_veg_days || [1, 3, 5]);
        checkIngredients(match.id);
      }
    } catch {
      toast.error('Failed to load weekly menus');
    }
  };

  const checkIngredients = async (menuId) => {
    try {
      const res = await api.get(`/menu/${menuId}/ingredient-check`, { params: { expected_servings: 50 } });
      setIngredientCheck(res.data);
    } catch {
      setIngredientCheck(null);
    }
  };

  useEffect(() => {
    loadMenus();
  }, []);

  useEffect(() => {
    const match = menus.find((m) => m.week_start_date === weekStart);
    if (match) {
      setSelectedMenu(match);
      setNonVegDays(match.non_veg_days || [1, 3, 5]);
      checkIngredients(match.id);
    } else {
      setSelectedMenu(null);
      setIngredientCheck(null);
    }
  }, [weekStart, menus]);

  const shiftWeek = (deltaDays) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + deltaDays);
    setWeekStart(d.toISOString().split('T')[0]);
  };

  const toggleNonVegDay = (dayIdx) => {
    setNonVegDays((prev) =>
      prev.includes(dayIdx) ? prev.filter((x) => x !== dayIdx) : [...prev, dayIdx].sort()
    );
  };

  const handleGenerateMenu = async () => {
    setGenerating(true);
    try {
      const { data } = await api.post('/menu/generate', {
        week_start_date: weekStart,
        non_veg_days: nonVegDays,
        avoid_repeat_weeks: 2,
      });
      toast.success('Dynamic weekly menu generated as Draft! Review and publish when ready.');
      await loadMenus();
      setSelectedMenu(data);
      checkIngredients(data.id);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Menu generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerateDay = async (dayIdx) => {
    if (!selectedMenu) return;
    try {
      const { data } = await api.post(`/menu/${selectedMenu.id}/regenerate-day`, null, {
        params: { day_of_week: dayIdx },
      });
      toast.success(`Regenerated ${DAY_NAMES[dayIdx]} meals`);
      setSelectedMenu(data);
      loadMenus();
    } catch {
      toast.error('Failed to regenerate day');
    }
  };

  const handlePublish = async () => {
    if (!selectedMenu) return;
    try {
      const { data } = await api.post(`/menu/${selectedMenu.id}/publish`);
      toast.success('Weekly menu approved & published to all students!');
      setSelectedMenu(data);
      loadMenus();
    } catch {
      toast.error('Failed to publish menu');
    }
  };

  const openEditSlot = (dayIdx, session, existingItem) => {
    setEditSlot({ dayIdx, session, existingItem });
    setSlotDishName(existingItem?.custom_dish_name || '');
    setSlotFoodType(existingItem?.food_type || 'veg');
    setSlotFoodId(existingItem?.food_item_id ? String(existingItem.food_item_id) : '');
  };

  const saveSlotEdit = async (e) => {
    e.preventDefault();
    if (!selectedMenu || !editSlot) return;

    // Rebuild flat items list replacing target item
    const flatItems = [];
    for (const d of selectedMenu.days) {
      for (const s of SESSIONS) {
        for (const it of d[s]) {
          if (editSlot.existingItem && it.id === editSlot.existingItem.id) {
            flatItems.push({
              day_of_week: d.day_index,
              meal_session: s,
              food_item_id: slotFoodId ? Number(slotFoodId) : null,
              custom_dish_name: slotDishName,
              food_type: slotFoodType,
              protein_type: it.protein_type,
              is_vegetarian_alt: it.is_vegetarian_alt,
            });
          } else {
            flatItems.push({
              day_of_week: d.day_index,
              meal_session: s,
              food_item_id: it.food_item_id,
              custom_dish_name: it.custom_dish_name,
              food_type: it.food_type,
              protein_type: it.protein_type,
              is_vegetarian_alt: it.is_vegetarian_alt,
            });
          }
        }
      }
    }

    if (!editSlot.existingItem) {
      flatItems.push({
        day_of_week: editSlot.dayIdx,
        meal_session: editSlot.session,
        food_item_id: slotFoodId ? Number(slotFoodId) : null,
        custom_dish_name: slotDishName,
        food_type: slotFoodType,
        is_vegetarian_alt: false,
      });
    }

    try {
      const { data } = await api.put(`/menu/${selectedMenu.id}`, {
        non_veg_days: nonVegDays,
        items: flatItems,
      });
      toast.success('Menu draft updated');
      setSelectedMenu(data);
      setEditSlot(null);
      loadMenus();
    } catch {
      toast.error('Failed to update menu dish');
    }
  };

  const todayWeekday = (new Date().getDay() + 6) % 7;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">
            Intelligent Weekly Menu Planner
          </h1>
          <p className="text-sm text-[#64748B]">
            Constraint-based weekly rotation: 3 distinct non-veg days (Chicken, Mutton, Fish), mandatory veg alternatives, and non-repeating schedules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => shiftWeek(-7)} className="btn-secondary px-3 py-2 text-xs">
            <ChevronLeft className="h-4 w-4" /> Prev Week
          </button>
          <div className="flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold">
            <Calendar className="h-4 w-4 text-[#064E3B]" />
            Week of {weekStart}
          </div>
          <button type="button" onClick={() => shiftWeek(7)} className="btn-secondary px-3 py-2 text-xs">
            Next Week <ChevronRight className="h-4 w-4" />
          </button>
          <button type="button" onClick={handleGenerateMenu} disabled={generating} className="btn-primary text-xs">
            <Sparkles className="h-4 w-4" />
            {generating ? 'Generating...' : 'Generate Menu'}
          </button>
          {selectedMenu && selectedMenu.status !== 'published' && (
            <button type="button" onClick={handlePublish} className="btn-accent text-xs">
              <Send className="h-4 w-4" />
              Approve & Publish
            </button>
          )}
        </div>
      </div>

      {/* Non-Veg Day Rules Configurator */}
      <div className="card p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#0F172A] mr-2">
            Non-Veg Days (Default 3):
          </span>
          {DAY_NAMES.map((d, idx) => (
            <button
              key={d}
              type="button"
              onClick={() => toggleNonVegDay(idx)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors ${
                nonVegDays.includes(idx)
                  ? 'bg-red-50 text-[#DC2626] border-red-200'
                  : 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
        {selectedMenu && (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium text-[#64748B]">Status:</span>
            <StatusBadge status={selectedMenu.status} />
          </div>
        )}
      </div>

      {/* Warnings & Ingredient Shortages */}
      {selectedMenu?.rules_warnings?.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />
            Menu Rule Advisories:
          </div>
          {selectedMenu.rules_warnings.map((w, i) => (
            <p key={i}>• {w}</p>
          ))}
        </div>
      )}

      {ingredientCheck?.shortages?.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-900 space-y-1">
          <div className="flex items-center gap-2 font-semibold">
            <PackageCheck className="h-4 w-4 text-[#DC2626]" />
            Inventory Shortage Notice (for 50 servings/dish):
          </div>
          {ingredientCheck.shortages.map((s) => (
            <p key={s.inventory_id}>
              • {s.ingredient_name}: requires {s.required_quantity} {s.unit}, available {s.available_quantity} {s.unit} (short by {s.shortage} {s.unit})
            </p>
          ))}
        </div>
      )}

      {/* 7-Day Timetable */}
      {!selectedMenu ? (
        <div className="card p-10 text-center space-y-3">
          <p className="font-heading text-base font-semibold text-[#0F172A]">
            No menu scheduled for week starting {weekStart}
          </p>
          <p className="text-sm text-[#64748B]">
            Click "Generate Menu" to run the constraint-based rotation engine for this week.
          </p>
          <button type="button" onClick={handleGenerateMenu} className="btn-primary mx-auto">
            <Sparkles className="h-4 w-4" /> Generate Weekly Menu
          </button>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                  <th className="p-3 font-heading font-semibold text-[#64748B] w-28">Session</th>
                  {selectedMenu.days.map((d) => {
                    const isToday = d.day_index === todayWeekday;
                    return (
                      <th
                        key={d.day_index}
                        className={`p-3 font-heading font-semibold ${
                          isToday ? 'bg-[#ECFDF5] text-[#064E3B]' : 'text-[#0F172A]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span>{d.day_name}</span>
                          <button
                            type="button"
                            onClick={() => handleRegenerateDay(d.day_index)}
                            title={`Regenerate ${d.day_name}`}
                            className="rounded p-1 text-[#64748B] hover:bg-white hover:text-[#064E3B]"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {SESSIONS.map((sess) => (
                  <tr key={sess} className="align-top">
                    <td className="p-3 font-heading font-semibold uppercase tracking-wide text-[#064E3B] bg-[#F8FAFC]">
                      {sess}
                    </td>
                    {selectedMenu.days.map((d) => {
                      const items = d[sess] || [];
                      const isToday = d.day_index === todayWeekday;
                      return (
                        <td
                          key={d.day_index}
                          className={`p-2.5 border-l border-[#E2E8F0] ${
                            isToday ? 'bg-[#ECFDF5]/35' : ''
                          }`}
                        >
                          <div className="space-y-2">
                            {items.map((it) => (
                              <div
                                key={it.id}
                                className="group rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-sm hover:border-[#10B981] transition-colors"
                              >
                                <div className="flex items-center justify-between gap-1 mb-1">
                                  <FoodTypeBadge type={it.food_type} />
                                  <button
                                    type="button"
                                    onClick={() => openEditSlot(d.day_index, sess, it)}
                                    className="opacity-60 group-hover:opacity-100 text-[#64748B] hover:text-[#064E3B]"
                                    title="Replace dish"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <p className="font-medium text-[#0F172A] leading-snug">
                                  {it.custom_dish_name}
                                </p>
                                {it.is_vegetarian_alt && (
                                  <span className="mt-1 inline-block text-[10px] font-semibold text-[#064E3B]">
                                    Veg Alternative
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Previous & Saved Menus Quick Switcher */}
      {menus.length > 0 && (
        <div className="card p-5">
          <h2 className="font-heading text-sm font-semibold text-[#0F172A] mb-3">
            Saved & Historical Weekly Schedules
          </h2>
          <div className="flex flex-wrap gap-2">
            {menus.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setWeekStart(m.week_start_date)}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  selectedMenu?.id === m.id
                    ? 'border-[#064E3B] bg-[#ECFDF5] text-[#064E3B]'
                    : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{m.title}</span>
                <StatusBadge status={m.status} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Edit/Replace Dish Modal */}
      <Modal
        open={!!editSlot}
        onClose={() => setEditSlot(null)}
        title={editSlot ? `Replace ${DAY_NAMES[editSlot.dayIdx]} ${editSlot.session} Dish` : ''}
      >
        <form onSubmit={saveSlotEdit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">Pick from Food Catalog (optional)</label>
            <select
              value={slotFoodId}
              onChange={(e) => {
                const fid = e.target.value;
                setSlotFoodId(fid);
                const found = foodItems.find((f) => String(f.id) === fid);
                if (found) {
                  setSlotDishName(found.name);
                  setSlotFoodType(found.food_type);
                }
              }}
              className="input-field"
            >
              <option value="">-- Custom Dish Name --</option>
              {foodItems.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.food_type})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Dish Name *</label>
            <input
              required
              value={slotDishName}
              onChange={(e) => setSlotDishName(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Food Type</label>
            <select
              value={slotFoodType}
              onChange={(e) => setSlotFoodType(e.target.value)}
              className="input-field"
            >
              <option value="veg">Vegetarian</option>
              <option value="non_veg">Non-Vegetarian</option>
              <option value="egg">Egg</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditSlot(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Draft Change</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
