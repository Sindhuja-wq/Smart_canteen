import { Clock, UtensilsCrossed } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FoodTypeBadge } from '../../components/FoodBadge';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

const SESSION_TIMINGS = {
  breakfast: '07:30 AM – 09:30 AM',
  lunch: '12:00 PM – 02:30 PM',
  snacks: '04:00 PM – 06:00 PM',
  dinner: '07:30 PM – 09:30 PM',
};

export default function HostelMessPage() {
  const { user } = useAuth();
  const [dash, setDash] = useState(null);

  useEffect(() => {
    api.get('/dashboard/student').then((res) => setDash(res.data)).catch(() => {});
  }, []);

  const sp = user?.student_profile;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">Hostel Mess Dining Plan</h1>
          <p className="text-sm text-[#64748B]">
            Your regular hostel meals are included in your mess plan—separate from paid canteen orders.
          </p>
        </div>
        <Link to="/student/weekly-menu" className="btn-primary text-xs">
          View Weekly Menu
        </Link>
      </div>

      <div className="card p-5 grid grid-cols-2 gap-4 sm:grid-cols-4 bg-[#ECFDF5]/60 border-[#10B981]/30">
        <div>
          <p className="text-xs text-[#64748B]">Hostel Block</p>
          <p className="font-heading text-sm font-bold text-[#064E3B]">{sp?.hostel_block_name || 'Assigned Block'}</p>
        </div>
        <div>
          <p className="text-xs text-[#64748B]">Room Number</p>
          <p className="font-heading text-sm font-bold text-[#0F172A]">{sp?.room_number || '-'}</p>
        </div>
        <div>
          <p className="text-xs text-[#64748B]">Food Preference</p>
          <p className="font-heading text-sm font-bold text-[#0F172A]">
            {sp?.dietary_preference === 'veg' ? 'Vegetarian' : 'Non-Vegetarian'}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#64748B]">Plan Status</p>
          <p className="font-heading text-sm font-bold text-[#10B981]">Active Entitlement</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {['breakfast', 'lunch', 'snacks', 'dinner'].map((sess) => {
          const dishes = dash?.todays_mess_menu?.[sess] || [];
          return (
            <div key={sess} className="card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UtensilsCrossed className="h-4 w-4 text-[#064E3B]" />
                  <h2 className="font-heading text-base font-bold capitalize text-[#0F172A]">{sess}</h2>
                </div>
                <span className="rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5 text-xs font-semibold">
                  Mess Included
                </span>
              </div>
              <p className="text-xs text-[#64748B] flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" /> {SESSION_TIMINGS[sess]}
              </p>
              <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                {dishes.length === 0 ? (
                  <p className="text-xs text-[#64748B]">Menu not published for this session.</p>
                ) : (
                  dishes.map((d, i) => (
                    <div key={i} className="flex items-center justify-between text-sm">
                      <span className="font-medium text-[#0F172A]">{d.dish_name}</span>
                      <FoodTypeBadge type={d.food_type} />
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
