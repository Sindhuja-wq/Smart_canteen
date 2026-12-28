export function FoodTypeBadge({ type }) {
  const isVeg = type === 'veg';
  const isEgg = type === 'egg';
  const color = isVeg ? '#10B981' : isEgg ? '#F59E0B' : '#DC2626';
  const label = isVeg ? 'Veg' : isEgg ? 'Egg' : 'Non-Veg';

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold bg-white"
      style={{ borderColor: `${color}40`, color }}
      title={label}
    >
      <span
        className="flex h-3 w-3 items-center justify-center rounded-sm border"
        style={{ borderColor: color }}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
      </span>
      {label}
    </span>
  );
}

export function StatusBadge({ status }) {
  const map = {
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    accepted: 'bg-sky-50 text-sky-700 border-sky-200',
    preparing: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    ready: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    collected: 'bg-slate-100 text-slate-700 border-slate-200',
    cancelled: 'bg-red-50 text-red-700 border-red-200',
    present: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    absent: 'bg-red-50 text-red-700 border-red-200',
    on_leave: 'bg-amber-50 text-amber-700 border-amber-200',
    temporarily_away: 'bg-orange-50 text-orange-700 border-orange-200',
    not_marked: 'bg-slate-100 text-slate-600 border-slate-200',
    approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    rejected: 'bg-red-50 text-red-700 border-red-200',
    published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    draft: 'bg-amber-50 text-amber-700 border-amber-200',
    archived: 'bg-slate-100 text-slate-600 border-slate-200',
    paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    unpaid: 'bg-amber-50 text-amber-700 border-amber-200',
    open: 'bg-red-50 text-red-700 border-red-200',
    in_progress: 'bg-amber-50 text-amber-700 border-amber-200',
    resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
  const cls = map[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${cls}`}>
      {String(status || '').replace(/_/g, ' ')}
    </span>
  );
}
