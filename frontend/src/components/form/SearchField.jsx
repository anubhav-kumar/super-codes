import { Search, X } from 'lucide-react';

/** Search box with a clear button. Filters a list already loaded on the device. onChange(value). */
export default function SearchField({ value, onChange, placeholder = 'Search', label, className = '' }) {
    return (
        <div className={`relative ${className}`}>
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
                type="search"
                value={value ?? ''}
                onChange={(e) => onChange && onChange(e.target.value)}
                placeholder={placeholder}
                aria-label={label || placeholder}
                autoComplete="off"
                className="block h-11 w-full rounded-md border border-line bg-surface pr-11 pl-9 text-base text-ink placeholder:text-ink-muted/70 focus:outline-2 focus:outline-primary-500 [&::-webkit-search-cancel-button]:hidden"
            />
            {value && (
                <button
                    type="button"
                    onClick={() => onChange && onChange('')}
                    aria-label="Clear search"
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-muted hover:text-ink"
                >
                    <X aria-hidden="true" className="h-4 w-4" />
                </button>
            )}
        </div>
    );
}
