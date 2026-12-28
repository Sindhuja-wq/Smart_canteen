import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  FlaskConical,
  RefreshCw,
  Sliders,
} from 'lucide-react';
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

const SESSIONS = ['breakfast', 'lunch', 'snacks', 'dinner'];

export default function DemandEstimationPage() {
  const [targetDate, setTargetDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [activeSession, setActiveSession] = useState('lunch');
  const [data, setData] = useState(null);
  const [history, setHistory] = useState([]);
  const [contingency, setContingency] = useState(5);
  const [loading, setLoading] = useState(true);

  // What-If Simulator state
  const [simPresent, setSimPresent] = useState('');
  const [simOrders, setSimOrders] = useState('');
  const [simBuffer, setSimBuffer] = useState(5);
  const [simResult, setSimResult] = useState(null);

  // Override Modal
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideServings, setOverrideServings] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const loadDemand = async () => {
    setLoading(true);
    try {
      const [dRes, hRes] = await Promise.all([
        api.get('/demand', { params: { target_date: targetDate } }),
        api.get('/demand/history', { params: { days: 7 } }),
      ]);
      setData(dRes.data);
      setHistory(hRes.data);
      const currentSess = dRes.data.sessions.find((s) => s.meal_session === activeSession);
      if (currentSess) {
        setContingency(currentSess.contingency_percent);
        setSimPresent(String(currentSess.expected_hostel_students));
        setSimOrders(String(currentSess.day_scholar_orders + currentSess.additional_canteen_bookings));
        setSimBuffer(currentSess.contingency_percent);
      }
      setSimResult(null);
    } catch {
      toast.error('Failed to load demand estimates');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDemand();
  }, [targetDate]);

  const current = data?.sessions?.find((s) => s.meal_session === activeSession);

  useEffect(() => {
    if (current) {
      setContingency(current.contingency_percent);
      setSimPresent(String(current.expected_hostel_students));
      setSimOrders(String(current.day_scholar_orders + current.additional_canteen_bookings));
      setSimBuffer(current.contingency_percent);
      setSimResult(null);
    }
  }, [activeSession]);

  const handleRecalculateWithBuffer = async () => {
    try {
      await api.post('/demand/recalculate', null, {
        params: { target_date: targetDate, contingency_percent: Number(contingency) },
      });
      toast.success(`Recalculated with ${contingency}% contingency buffer`);
      loadDemand();
    } catch {
      toast.error('Recalculation failed');
    }
  };

  const handleRunSimulation = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/demand/simulate', {
        target_date: targetDate,
        meal_session: activeSession,
        simulated_present_hostel: simPresent !== '' ? Number(simPresent) : null,
        simulated_additional_orders: simOrders !== '' ? Number(simOrders) : null,
        contingency_percent: Number(simBuffer),
      });
      setSimResult(res.data);
      toast.info('What-If Simulation computed (actual DB records unchanged)');
    } catch {
      toast.error('Simulation failed');
    }
  };

  const handleApplyApprovalOrOverride = async (e) => {
    e.preventDefault();
    try {
      await api.post('/demand/override', {
        target_date: targetDate,
        meal_session: activeSession,
        overridden_servings: overrideServings !== '' ? Number(overrideServings) : null,
        override_reason: overrideReason || 'Manager approved calculated estimate',
        contingency_percent: Number(contingency),
        is_approved: true,
      });
      toast.success('Preparation plan approved and saved');
      setOverrideOpen(false);
      loadDemand();
    } catch {
      toast.error('Failed to save approval');
    }
  };

  const breakdown = current?.calculation_breakdown || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading text-2xl font-bold text-[#0F172A]">
              Smart Food Demand Estimation Engine
            </h1>
            <span className="rounded-full bg-[#ECFDF5] border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#064E3B]">
              Attendance-Based Engine
            </span>
            {current?.is_provisional && (
              <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                Provisional Estimate
              </span>
            )}
          </div>
          <p className="text-sm text-[#64748B]">
            Expected demand = Present Hostel Students + Present Enrolled Day Scholars + Additional Confirmed Orders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="input-field w-44"
          />
          <button type="button" onClick={handleRecalculateWithBuffer} className="btn-secondary text-xs">
            <RefreshCw className="h-4 w-4" />
            Recalculate
          </button>
        </div>
      </div>

      {/* Session Tabs */}
      <div className="flex flex-wrap gap-2">
        {SESSIONS.map((s) => {
          const sessObj = data?.sessions?.find((x) => x.meal_session === s);
          return (
            <button
              key={s}
              type="button"
              onClick={() => setActiveSession(s)}
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold capitalize transition-all border ${
                activeSession === s
                  ? 'bg-[#064E3B] text-white border-[#064E3B] shadow-sm'
                  : 'bg-white text-[#475569] border-[#E2E8F0] hover:bg-[#ECFDF5]'
              }`}
            >
              {s} {sessObj ? `(${sessObj.final_servings})` : ''}
            </button>
          );
        })}
      </div>

      {loading || !current ? (
        <div className="card p-10 text-center text-sm text-[#64748B]">
          Computing demand estimates...
        </div>
      ) : (
        <>
          {breakdown.attendance_completion_warning && (
            <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#F59E0B]" />
              <span>{breakdown.attendance_completion_warning}</span>
            </div>
          )}

          {/* Primary KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <div className="card p-4">
              <p className="text-xs font-semibold text-[#64748B]">Present Hostelers</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#0F172A]">
                {current.expected_hostel_students}
                <span className="text-sm font-normal text-[#64748B]"> / {current.total_hostel_students}</span>
              </p>
              <p className="text-xs text-amber-700 mt-0.5">{current.students_away} marked absent</p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-semibold text-[#64748B]">Day Scholars &amp; Extras</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#0F172A]">
                {current.present_day_scholars ?? 0}
                <span className="text-sm font-normal text-[#64748B]"> / {current.total_enrolled_day_scholars ?? 0}</span>
              </p>
              <p className="text-xs text-[#64748B] mt-0.5">
                +{current.additional_canteen_bookings} extra canteen orders
              </p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-semibold text-[#64748B]">Expected Veg / Non-Veg</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#0F172A]">
                {current.expected_veg_demand} <span className="text-sm text-[#64748B]">/</span> {current.expected_non_veg_demand}
              </p>
              <p className="text-xs text-[#64748B] mt-0.5">Total Base: {current.expected_total_demand}</p>
            </div>
            <div className="card p-4 border-[#10B981]/50 bg-[#ECFDF5]/60">
              <p className="text-xs font-semibold text-[#064E3B]">Recommended Prep (ceil)</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#064E3B]">
                {current.recommended_servings} servings
              </p>
              <p className="text-xs text-[#065F46] mt-0.5">
                Includes +{current.additional_contingency_servings} ({current.contingency_percent}% buffer)
              </p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-semibold text-[#64748B]">Final Approved Target</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#0F172A]">
                {current.final_servings} servings
              </p>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-xs text-[#64748B]">
                  {current.is_approved ? 'Approved' : 'Pending review'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOverrideServings(
                      current.overridden_servings !== null ? String(current.overridden_servings) : ''
                    );
                    setOverrideReason(current.override_reason || '');
                    setOverrideOpen(true);
                  }}
                  className="text-xs font-semibold text-[#064E3B] underline"
                >
                  Approve / Override
                </button>
              </div>
            </div>
          </div>

          {/* Calculation Breakdown + Contingency Control + What-If Simulator */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Step-by-Step Explanation */}
            <div className="card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calculator className="h-5 w-5 text-[#064E3B]" />
                  <h2 className="font-heading text-base font-semibold text-[#0F172A]">
                    How This Estimate Was Calculated
                  </h2>
                </div>
                {current.historical_moving_avg !== null && (
                  <span className="rounded-xl bg-slate-100 px-3 py-1 text-xs font-semibold text-[#0F172A]">
                    14-Day Avg Served: {current.historical_moving_avg}
                  </span>
                )}
              </div>

              <ol className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#0F172A]">
                {(breakdown.steps || []).map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#064E3B] text-[10px] font-bold text-white">
                      {i + 1}
                    </span>
                    <span className="pt-0.5 leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>

              {/* Adjustable Contingency Buffer */}
              <div className="rounded-xl border border-[#E2E8F0] p-4">
                <div className="flex items-center justify-between mb-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                    <Sliders className="h-4 w-4 text-[#064E3B]" />
                    Contingency Safety Buffer: {contingency}%
                  </label>
                  <button
                    type="button"
                    onClick={handleRecalculateWithBuffer}
                    className="btn-primary px-3 py-1.5 text-xs"
                  >
                    Apply Buffer
                  </button>
                </div>
                <input
                  type="range"
                  min="0"
                  max="25"
                  step="1"
                  value={contingency}
                  onChange={(e) => setContingency(Number(e.target.value))}
                  className="w-full accent-[#064E3B]"
                />
                <p className="mt-1 text-[11px] text-[#64748B]">
                  Hostel regular mess meals and additional paid canteen orders are strictly separated to prevent double counting.
                </p>
              </div>
            </div>

            {/* Interactive What-If Simulator */}
            <div className="card p-5 space-y-4">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-5 w-5 text-[#F59E0B]" />
                <div>
                  <h2 className="font-heading text-base font-semibold text-[#0F172A]">
                    What-If Preparation Simulator
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Test attendance or order scenarios safely without modifying actual database records.
                  </p>
                </div>
              </div>

              <form onSubmit={handleRunSimulation} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Expected Hostel Diners</label>
                  <input
                    type="number"
                    min="0"
                    value={simPresent}
                    onChange={(e) => setSimPresent(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Additional Canteen Orders</label>
                  <input
                    type="number"
                    min="0"
                    value={simOrders}
                    onChange={(e) => setSimOrders(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Buffer (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    value={simBuffer}
                    onChange={(e) => setSimBuffer(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="sm:col-span-3 flex justify-end">
                  <button type="submit" className="btn-accent text-xs">
                    Run What-If Preview
                  </button>
                </div>
              </form>

              {simResult && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-amber-800">
                      Simulation Preview (Not Saved)
                    </span>
                    <span className="font-heading text-lg font-bold text-[#064E3B]">
                      {simResult.recommended_servings} servings
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs text-[#0F172A]">
                    <div>Veg: <strong>{simResult.expected_veg_demand}</strong></div>
                    <div>Non-Veg: <strong>{simResult.expected_non_veg_demand}</strong></div>
                    <div>Buffer: <strong>+{simResult.additional_contingency_servings}</strong></div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Historical Demand Comparison Chart */}
          <div className="card p-5">
            <h2 className="font-heading text-base font-semibold text-[#0F172A] mb-1">
              Historical Demand vs Actual Prepared & Served (7 Days)
            </h2>
            <p className="text-xs text-[#64748B] mb-4">
              Moving average comparison to calibrate preparation buffers.
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={history}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="estimated_demand" name="Estimated Target" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="actual_prepared" name="Actual Prepared" fill="#064E3B" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="actual_served" name="Actual Served" fill="#10B981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      {/* Override / Approval Modal */}
      <Modal
        open={overrideOpen}
        onClose={() => setOverrideOpen(false)}
        title={`Approve or Override ${activeSession.toUpperCase()} Preparation`}
      >
        <form onSubmit={handleApplyApprovalOrOverride} className="space-y-4">
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs">
            Engine Recommended Quantity: <strong>{current?.recommended_servings} servings</strong>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">
              Override Quantity (leave blank to approve engine recommendation)
            </label>
            <input
              type="number"
              min="0"
              value={overrideServings}
              onChange={(e) => setOverrideServings(e.target.value)}
              placeholder={String(current?.recommended_servings || '')}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Reason / Manager Note *</label>
            <textarea
              rows={2}
              required
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="e.g. Verified block attendance and extra guest count"
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOverrideOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">
              <CheckCircle2 className="h-4 w-4" /> Confirm & Approve
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
