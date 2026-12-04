import { useMemo } from 'react';
import { listClients } from '../../api/clients.js';
import useResource from '../../hooks/useResource.js';
import SelectField from '../form/SelectField.jsx';
import Button from '../ui/Button.jsx';
import { CLIENT_STATUS, sortedClients } from './clientList.js';

const ALL_CLIENTS = '';

/**
 * Client picker (owned by P-04, used by P-06, P-07 and P-08). Loads its own data with listClients(), the same
 * cached request as the Clients list, so it works offline once the client list has been loaded online.
 *
 * Props (keep stable):
 *   value      client id, or '' for none / "All clients"
 *   onChange   onChange(value, event, client): `client` is the chosen ClientSummary
 *              ({ id, companyName, country, billingCurrency, status }), or null for none / "All clients"
 *   status     'Active' (default): only Active clients; 'all': every client, archived ones marked "(archived)".
 *              The selected client is always listed, even when it does not match `status`.
 *   label, error, hint, name, required, disabled, onBlur, labelHidden, className: as SelectField
 *   allowAll   adds "All clients" (value '') as the first option, for filters
 *   placeholder  text of the empty option when `allowAll` is off (default "Choose a client")
 */
export default function ClientSelect({
    value,
    onChange,
    status = 'Active',
    label = 'Client',
    error,
    hint,
    allowAll = false,
    placeholder = 'Choose a client',
    disabled = false,
    ...rest
}) {
    const resource = useResource(({ signal }) => listClients({ signal }), []);
    const clients = useMemo(() => sortedClients(resource.data), [resource.data]);
    const showAll = String(status).toUpperCase() === 'ALL';

    const options = useMemo(() => {
        const listed = clients.filter((c) => showAll || c.status === CLIENT_STATUS.ACTIVE || c.id === value);
        const opts = listed.map((c) => ({
            value: c.id,
            label: c.status === CLIENT_STATUS.ARCHIVED ? `${c.companyName} (archived)` : c.companyName,
        }));
        return allowAll ? [{ value: ALL_CLIENTS, label: 'All clients' }, ...opts] : opts;
    }, [clients, showAll, allowAll, value]);

    const { status: loadStatus, reload } = resource;
    const loaded = loadStatus === 'loaded';
    const choices = options.filter((o) => o.value !== ALL_CLIENTS);

    let stateHint = null;
    if (loadStatus === 'unavailable') stateHint = 'Clients are not available offline. Open Clients once while online.';
    else if (loadStatus === 'error') stateHint = 'Could not load clients.';
    else if (loaded && choices.length === 0) stateHint = showAll ? 'No clients yet.' : 'No active clients yet.';

    let emptyLabel;
    if (!loaded) emptyLabel = loadStatus === 'loading' ? 'Loading clients…' : 'Clients not loaded';
    else if (!allowAll) emptyLabel = placeholder;

    const handleChange = (id, event) => {
        if (!onChange) return;
        const client = id ? clients.find((c) => c.id === id) || null : null;
        onChange(id, event, client);
    };

    return (
        <div>
            <SelectField
                label={label}
                value={loaded ? (value ?? ALL_CLIENTS) : ALL_CLIENTS}
                onChange={handleChange}
                options={loaded ? options : []}
                placeholder={emptyLabel}
                error={error}
                hint={stateHint || hint}
                disabled={disabled || !loaded || choices.length === 0}
                {...rest}
            />
            {(loadStatus === 'unavailable' || loadStatus === 'error') && (
                <Button size="sm" variant="ghost" onClick={reload} className="mt-1">
                    Retry
                </Button>
            )}
        </div>
    );
}
