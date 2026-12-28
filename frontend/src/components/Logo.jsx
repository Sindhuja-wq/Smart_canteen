export default function Logo({ light = false, size = 'md', loginBrand = false }) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const titleSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`${iconSize} flex items-center justify-center rounded-xl ${
          light ? 'bg-white/15 text-white border border-white/25' : 'bg-[#064E3B] text-white'
        } shadow-sm`}
      >
        {/* Original FoodBite minimal logo: stylized dome/bite + leaf accent */}
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M7 20C7 14.5 11.1 10.5 16 10.5C18.3 10.5 20.4 11.4 22 12.9C20.7 13.5 20 14.8 20.4 16.2C20.8 17.6 22.3 18.3 23.7 17.9C24.3 18.5 24.7 19.2 25 20H7Z"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path d="M5 23.5H27" stroke="#10B981" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M16 6.5C16 6.5 18.2 8 18.2 10" stroke="#F59E0B" strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="23.5" cy="11.5" r="1.6" fill="#10B981" />
        </svg>
      </div>
      <div className="leading-tight">
        <div
          className={`${loginBrand ? '' : `font-heading font-bold tracking-tight ${titleSize}`} ${
            light ? 'text-white' : 'text-[#0F172A]'
          }`}
          style={
            loginBrand
              ? {
                  fontFamily: "'Outfit', system-ui, -apple-system, sans-serif",
                  fontWeight: 800,
                  fontSize: '26px',
                  letterSpacing: '-0.5px',
                  lineHeight: 1.1,
                }
              : undefined
          }
        >
          Food<span className="text-[#10B981]">Bite</span>
        </div>
        <div
          className={`text-[10px] font-medium tracking-wide uppercase ${
            light ? 'text-emerald-100/80' : 'text-[#64748B]'
          }`}
        >
          Smart Canteen &amp; Mess
        </div>
      </div>
    </div>
  );
}
