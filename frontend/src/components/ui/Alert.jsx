import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';

const TONES = {
    info: { box: 'border-primary-100 bg-primary-50 text-ink', icon: Info, iconClass: 'text-primary-600' },
    warning: { box: 'border-warning-500/30 bg-warning-50 text-ink', icon: TriangleAlert, iconClass: 'text-warning-700' },
    danger: { box: 'border-danger-600/20 bg-danger-50 text-ink', icon: CircleAlert, iconClass: 'text-danger-700' },
    success: { box: 'border-success-600/20 bg-success-50 text-ink', icon: CircleCheck, iconClass: 'text-success-700' },
};

/** Inline callout for warnings and errors. `action` is a node (e.g. a small Button) shown on the right. */
export default function Alert({ tone = 'info', title, children, action, className = '' }) {
    const t = TONES[tone] || TONES.info;
    const Icon = t.icon;
    return (
        <div
            role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
            className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${t.box} ${className}`}
        >
            <Icon aria-hidden="true" className={`mt-0.5 h-5 w-5 shrink-0 ${t.iconClass}`} />
            <div className="min-w-0 flex-1">
                {title && <p className="font-semibold">{title}</p>}
                {children && <div className={title ? 'mt-0.5 text-ink-muted' : ''}>{children}</div>}
            </div>
            {action && <div className="-my-1 shrink-0">{action}</div>}
        </div>
    );
}
