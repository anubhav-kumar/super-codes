import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import { dismissToast, useToasts } from '../../hooks/useToast.js';

const TONES = {
    success: { icon: CircleCheck, iconClass: 'text-success-600' },
    danger: { icon: CircleAlert, iconClass: 'text-danger-600' },
    info: { icon: Info, iconClass: 'text-primary-500' },
};

/** Renders the toasts from useToast(). Placed once at app level, above the phone bottom bar. */
export default function ToastHost() {
    const toasts = useToasts();
    if (toasts.length === 0) return null;
    return (
        <div
            aria-live="polite"
            className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6"
        >
            {toasts.map((t) => {
                const tone = TONES[t.tone] || TONES.success;
                const Icon = tone.icon;
                return (
                    <button
                        key={t.id}
                        type="button"
                        onClick={() => dismissToast(t.id)}
                        className="pointer-events-auto flex max-w-sm items-center gap-2 rounded-lg bg-ink px-4 py-3 text-sm font-medium text-white shadow-lg"
                    >
                        <Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${tone.iconClass}`} />
                        {t.message}
                    </button>
                );
            })}
        </div>
    );
}
