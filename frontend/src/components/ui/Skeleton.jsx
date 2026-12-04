/**
 * Loading placeholder shaped like the content.
 *   <Skeleton lines={3} />          text lines
 *   <Skeleton variant="list" />     list rows in a card
 *   <Skeleton variant="detail" />   detail cards
 */
const Bar = ({ className = '' }) => <div className={`animate-pulse rounded-sm bg-line ${className}`} />;

export default function Skeleton({ lines, variant, rows = 6 }) {
    if (variant === 'list') {
        return (
            <div aria-busy="true" aria-label="Loading" className="divide-y divide-line rounded-lg border border-line bg-surface">
                {Array.from({ length: rows }, (_, i) => (
                    <div key={i} className="flex min-h-11 items-center gap-3 px-4 py-3">
                        <div className="flex-1 space-y-2">
                            <Bar className="h-4 w-2/5" />
                            <Bar className="h-3 w-3/5" />
                        </div>
                        <Bar className="h-5 w-14" />
                    </div>
                ))}
            </div>
        );
    }
    if (variant === 'detail') {
        return (
            <div aria-busy="true" aria-label="Loading" className="grid gap-4 md:grid-cols-2">
                {[0, 1].map((card) => (
                    <div key={card} className="space-y-4 rounded-lg border border-line bg-surface p-4">
                        <Bar className="h-5 w-1/3" />
                        {Array.from({ length: 4 }, (_, i) => (
                            <div key={i} className="space-y-1.5">
                                <Bar className="h-3 w-1/4" />
                                <Bar className="h-4 w-2/3" />
                            </div>
                        ))}
                    </div>
                ))}
            </div>
        );
    }
    const count = lines || 3;
    return (
        <div aria-busy="true" aria-label="Loading" className="space-y-2">
            {Array.from({ length: count }, (_, i) => (
                <Bar key={i} className={`h-4 ${i === count - 1 ? 'w-2/3' : 'w-full'}`} />
            ))}
        </div>
    );
}
