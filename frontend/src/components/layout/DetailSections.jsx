import { Suspense } from 'react';
import ErrorBoundary from '../state/ErrorBoundary.jsx';
import Skeleton from '../ui/Skeleton.jsx';

/**
 * Renders a detail-sections registry list (src/sections.js) sorted by `order`.
 *   <DetailSections sections={EMPLOYEE_DETAIL_SECTIONS} props={{ employee }} />
 * Each section is lazy-loaded in its own Suspense and error boundary, so one failing section
 * does not break the page.
 */
export default function DetailSections({ sections, props }) {
    const sorted = [...(sections || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    if (sorted.length === 0) return null;
    return (
        <div className="space-y-4">
            {sorted.map(({ id, Component }) => (
                <ErrorBoundary key={id} title="This section could not be shown.">
                    <Suspense
                        fallback={
                            <div className="rounded-lg border border-line bg-surface p-4">
                                <Skeleton lines={3} />
                            </div>
                        }
                    >
                        <Component {...props} />
                    </Suspense>
                </ErrorBoundary>
            ))}
        </div>
    );
}
