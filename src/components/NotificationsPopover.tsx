import { Bell, Check, X } from 'lucide-react';
import { NotificationItem } from '../types/findit';

interface NotificationsPopoverProps {
  open: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  onMarkRead: (id: string) => void;
  onSelectNotification: (notif: NotificationItem) => void;
}

export function NotificationsPopover({
  open,
  onClose,
  notifications,
  onMarkRead,
  onSelectNotification,
}: NotificationsPopoverProps) {
  if (!open) return null;

  return (
    <div
      role="region"
      aria-label="Notifications panel"
      className="absolute right-4 top-16 z-40 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-blue-700" />
          <h3 className="text-sm font-semibold text-slate-900">Notifications</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close notifications"
          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
        {notifications.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            No alerts yet. The Notification Agent sends updates when matches or verifications occur.
          </div>
        ) : (
          notifications.map((notif) => (
            <div
              key={notif.id}
              className={`p-4 transition-colors ${notif.read ? 'bg-white' : 'bg-blue-50/40'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onSelectNotification(notif);
                    onClose();
                  }}
                  className="text-left flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  <p className="text-xs text-slate-500 mb-0.5">
                    {notif.agentName} · {new Date(notif.createdAt).toLocaleDateString()}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 leading-snug">{notif.title}</p>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{notif.message}</p>
                </button>
                {!notif.read && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(notif.id)}
                    aria-label={`Mark "${notif.title}" as read`}
                    className="shrink-0 p-1.5 rounded-md text-blue-700 hover:bg-blue-100 transition-colors"
                    title="Mark as read"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
