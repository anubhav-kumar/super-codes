import { Inbox } from 'lucide-react';

/** Icon, title, message and an optional action (a node, usually a Button). */
export default function EmptyState({ icon: Icon = Inbox, title, message, action }) {
    return (
        <div className="flex flex-col items-center rounded-lg border border-dashed border-line bg-surface px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-50 text-primary-600">
                <Icon aria-hidden="true" className="h-6 w-6" />
            </span>
            {title && <h2 className="mt-4 text-base font-semibold text-ink">{title}</h2>}
            {message && <p className="mt-1 max-w-sm text-sm text-ink-muted">{message}</p>}
            {action && <div className="mt-5">{action}</div>}
        </div>
    );
}
