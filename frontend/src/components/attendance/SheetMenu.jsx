import Sheet from '../ui/Sheet.jsx';

/**
 * A short list of actions in a Sheet: the attendance sheet menu (⋯) and the row menu of a grid name cell.
 *   actions: [{ key, label, description, icon, onSelect }]
 * Selecting an action closes the menu first, then runs it.
 */
export default function SheetMenu({ open, title, actions, onClose }) {
    return (
        <Sheet open={open} onClose={onClose} title={title}>
            <ul className="divide-y divide-line rounded-lg border border-line">
                {actions.map(({ key, label, description, icon: Icon, onSelect }) => (
                    <li key={key}>
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                onSelect();
                            }}
                            className="flex min-h-11 w-full items-start gap-3 px-3 py-3 text-left hover:bg-canvas focus-visible:outline-2 focus-visible:outline-primary-500"
                        >
                            {Icon && <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary-600" />}
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-medium text-ink">{label}</span>
                                {description && <span className="block text-sm text-ink-muted">{description}</span>}
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
        </Sheet>
    );
}
