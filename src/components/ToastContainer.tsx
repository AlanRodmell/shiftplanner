import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useRoster } from '../context/RosterContext';

/** Pure React toast rendering — zero innerHTML (XSS-safe). */
export function ToastContainer() {
  const { toasts, dismissToast } = useRoster();
  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon =
          t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertCircle : Info;
        return (
          <div key={t.id} className={`toast ${t.type}`}>
            <Icon size={15} />
            <span style={{ flex: 1 }}>{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              style={{ border: 'none', background: 'transparent', color: '#fff', padding: 2 }}
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
