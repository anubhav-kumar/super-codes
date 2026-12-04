const TONES = {
    neutral: 'bg-canvas text-ink-muted ring-line',
    success: 'bg-success-50 text-success-700 ring-success-600/20',
    warning: 'bg-warning-50 text-warning-700 ring-warning-500/30',
    danger: 'bg-danger-50 text-danger-700 ring-danger-600/20',
    primary: 'bg-primary-50 text-primary-700 ring-primary-500/20',
};

/** Small colored pill. */
export default function StatusBadge({ label, tone = 'neutral', className = '' }) {
    return (
        <span
            className={`inline-flex items-center rounded-sm px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${TONES[tone] || TONES.neutral} ${className}`}
        >
            {label}
        </span>
    );
}
