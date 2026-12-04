import { Link } from 'react-router-dom';

/** Icon-only button (44 px touch target) with an accessible label. `to` renders a router Link. */
export default function IconButton({ icon: Icon, label, onClick, disabled = false, to, className = '', ...rest }) {
    const classes = `inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-2 focus-visible:outline-primary-500 disabled:cursor-not-allowed disabled:opacity-40 ${className}`;
    if (to && !disabled) {
        return (
            <Link to={to} aria-label={label} title={label} className={classes} {...rest}>
                <Icon aria-hidden="true" className="h-5 w-5" />
            </Link>
        );
    }
    return (
        <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className={classes} {...rest}>
            <Icon aria-hidden="true" className="h-5 w-5" />
        </button>
    );
}
