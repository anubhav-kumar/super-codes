import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { shiftMonth } from '../../utils/format.js';

/** YYYY-MM with previous and next arrows and a native month input. onChange(month). */
export default function MonthPicker({ value, onChange, label = 'Month', min, max, className = '' }) {
    const id = useId();
    const prev = shiftMonth(value, -1);
    const next = shiftMonth(value, 1);
    const canPrev = !min || prev >= min;
    const canNext = !max || next <= max;
    const arrow =
        'inline-flex h-11 w-11 items-center justify-center rounded-md text-ink-muted hover:bg-canvas hover:text-ink disabled:cursor-not-allowed disabled:opacity-40';
    return (
        <div className={`inline-flex items-center gap-1 ${className}`}>
            <button type="button" className={arrow} onClick={() => onChange(prev)} disabled={!canPrev} aria-label="Previous month">
                <ChevronLeft aria-hidden="true" className="h-5 w-5" />
            </button>
            <label htmlFor={id} className="sr-only">
                {label}
            </label>
            <input
                id={id}
                type="month"
                value={value || ''}
                min={min}
                max={max}
                onChange={(e) => e.target.value && onChange(e.target.value)}
                className="h-11 rounded-md border border-line bg-surface px-3 text-base text-ink tabular-nums focus:outline-2 focus:outline-primary-500"
            />
            <button type="button" className={arrow} onClick={() => onChange(next)} disabled={!canNext} aria-label="Next month">
                <ChevronRight aria-hidden="true" className="h-5 w-5" />
            </button>
        </div>
    );
}
