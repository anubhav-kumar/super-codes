import { Link } from 'react-router-dom';
import Spinner from './Spinner.jsx';

const VARIANTS = {
    primary: 'bg-primary-600 text-white hover:bg-primary-700 active:bg-primary-700 disabled:bg-primary-600/50',
    secondary: 'border border-line bg-surface text-ink hover:bg-canvas active:bg-line/50 disabled:text-ink-muted',
    ghost: 'text-primary-600 hover:bg-primary-50 active:bg-primary-100 disabled:text-ink-muted',
    danger: 'bg-danger-600 text-white hover:bg-danger-700 active:bg-danger-700 disabled:bg-danger-600/50',
};

const SIZES = {
    md: 'h-11 px-4 text-sm gap-2',
    sm: 'h-9 px-3 text-sm gap-1.5',
};

/**
 * All buttons and button-styled links.
 * `to` renders a router Link. `icon` is a lucide-react component. `loading` shows a spinner and disables.
 */
export default function Button({
    variant = 'primary',
    size = 'md',
    icon: Icon,
    loading = false,
    disabled = false,
    type = 'button',
    to,
    onClick,
    fullWidth = false,
    className = '',
    children,
    ...rest
}) {
    const classes = [
        'inline-flex shrink-0 items-center justify-center rounded-md font-semibold whitespace-nowrap transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 disabled:cursor-not-allowed',
        VARIANTS[variant] || VARIANTS.primary,
        SIZES[size] || SIZES.md,
        fullWidth ? 'w-full' : '',
        className,
    ].join(' ');

    const content = (
        <>
            {loading ? <Spinner className="h-4 w-4" /> : Icon ? <Icon aria-hidden="true" className="h-4 w-4" /> : null}
            {children}
        </>
    );

    if (to && !disabled && !loading) {
        return (
            <Link to={to} className={classes} onClick={onClick} {...rest}>
                {content}
            </Link>
        );
    }

    return (
        <button type={type} className={classes} onClick={onClick} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
            {content}
        </button>
    );
}
