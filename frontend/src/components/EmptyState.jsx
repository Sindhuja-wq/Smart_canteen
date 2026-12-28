export default function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="card flex flex-col items-center justify-center px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#064E3B]">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <h3 className="font-heading text-base font-semibold text-[#0F172A]">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-[#64748B]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
