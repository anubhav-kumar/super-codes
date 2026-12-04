import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * One tappable row: title, subtitle, meta, trailing badge or amount, chevron when `to` is set.
 * Put rows in a <ul className="divide-y divide-line"> inside a Card with padded={false}.
 */
export default function ListItem({ title, subtitle, meta, trailing, to, onClick, muted = false }) {
    const body = (
        <>
            <div className="min-w-0 flex-1">
                <p className={`truncate text-sm font-medium sm:text-base ${muted ? 'text-ink-muted' : 'text-ink'}`}>{title}</p>
                {subtitle && <p className="truncate text-sm text-ink-muted">{subtitle}</p>}
                {meta && <p className="truncate text-xs text-ink-muted">{meta}</p>}
            </div>
            {trailing && <div className="shrink-0 text-right text-sm">{trailing}</div>}
            {to && <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-muted" />}
        </>
    );
    const classes = 'flex min-h-11 w-full items-center gap-3 px-4 py-3 text-left';

    if (to) {
        return (
            <li>
                <Link to={to} onClick={onClick} className={`${classes} transition-colors hover:bg-canvas`}>
                    {body}
                </Link>
            </li>
        );
    }
    if (onClick) {
        return (
            <li>
                <button type="button" onClick={onClick} className={`${classes} transition-colors hover:bg-canvas`}>
                    {body}
                </button>
            </li>
        );
    }
    return <li className={classes}>{body}</li>;
}
