import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Bottom sheet on phones, centered modal from lg.
 * Traps focus, closes on Esc and backdrop tap, restores focus to the opener, and locks page scroll.
 */
export default function Sheet({ open, onClose, title, children, footer }) {
    const panelRef = useRef(null);
    const titleId = useId();
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        if (!open) return undefined;
        const opener = document.activeElement;
        const panel = panelRef.current;
        // Focus the dialog itself: focusing an input would open the phone keyboard straight away.
        if (panel) panel.focus();

        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';

        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                if (onCloseRef.current) onCloseRef.current();
                return;
            }
            if (event.key !== 'Tab' || !panel) return;
            const nodes = Array.from(panel.querySelectorAll(FOCUSABLE)).filter((n) => n.offsetParent !== null);
            if (nodes.length === 0) {
                event.preventDefault();
                return;
            }
            const firstNode = nodes[0];
            const lastNode = nodes[nodes.length - 1];
            if (event.shiftKey && document.activeElement === firstNode) {
                event.preventDefault();
                lastNode.focus();
            } else if (!event.shiftKey && document.activeElement === lastNode) {
                event.preventDefault();
                firstNode.focus();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            document.body.style.overflow = overflow;
            if (opener && typeof opener.focus === 'function') opener.focus();
        };
    }, [open]);

    if (!open) return null;

    return createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center lg:p-6">
            <div aria-hidden="true" className="absolute inset-0 bg-ink/40" onClick={() => onClose && onClose()} />
            <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={title ? titleId : undefined}
                tabIndex={-1}
                className="relative flex max-h-[90dvh] w-full flex-col rounded-t-xl bg-surface shadow-xl outline-none lg:max-w-lg lg:rounded-xl"
            >
                <div className="flex items-center gap-2 border-b border-line py-1 pr-1 pl-4">
                    <h2 id={titleId} className="min-w-0 flex-1 truncate text-base font-semibold text-ink">
                        {title}
                    </h2>
                    <button
                        type="button"
                        onClick={() => onClose && onClose()}
                        aria-label="Close"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-md text-ink-muted hover:bg-canvas hover:text-ink"
                    >
                        <X aria-hidden="true" className="h-5 w-5" />
                    </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
                {footer && (
                    <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-3">
                        {footer}
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
}
