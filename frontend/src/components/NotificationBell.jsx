import { Bell, CheckCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';

export default function NotificationBell({ viewAllPath }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ unread_count: 0, items: [] });
  const ref = useRef(null);
  const navigate = useNavigate();

  const fetchNotes = async () => {
    try {
      const res = await api.get('/engagement/notifications');
      setData(res.data);
    } catch {
      // silent background poll
    }
  };

  useEffect(() => {
    fetchNotes();
    const timer = setInterval(fetchNotes, 20000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const markRead = async (note) => {
    if (!note.is_read) {
      await api.put(`/engagement/notifications/${note.id}/read`);
      fetchNotes();
    }
    setOpen(false);
    if (note.link_url) navigate(note.link_url);
  };

  const markAllRead = async () => {
    await api.put('/engagement/notifications/read-all');
    fetchNotes();
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC] transition-colors"
        aria-label="Notifications"
      >
        <Bell className="h-4.5 w-4.5 text-[#475569]" />
        {data.unread_count > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
            {data.unread_count > 9 ? '9+' : data.unread_count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 sm:w-96 rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
            <span className="font-heading text-sm font-semibold text-[#0F172A]">
              Notifications ({data.unread_count} unread)
            </span>
            {data.unread_count > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#064E3B] hover:text-[#10B981]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0]">
            {data.items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#64748B]">
                No notifications yet.
              </div>
            ) : (
              data.items.slice(0, 8).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => markRead(n)}
                  className={`w-full text-left px-4 py-3 hover:bg-[#F8FAFC] transition-colors ${
                    !n.is_read ? 'bg-[#ECFDF5]/50' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0F172A]">{n.title}</p>
                    {!n.is_read && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#64748B] line-clamp-2">{n.message}</p>
                </button>
              ))
            )}
          </div>
          {viewAllPath && (
            <div className="border-t border-[#E2E8F0] p-2 text-center">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate(viewAllPath);
                }}
                className="w-full rounded-xl py-1.5 text-xs font-semibold text-[#064E3B] hover:bg-[#ECFDF5]"
              >
                View all notifications
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
