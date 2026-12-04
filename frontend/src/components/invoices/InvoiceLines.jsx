import { Users } from 'lucide-react';
import { formatDays } from '../../utils/billing.js';
import { formatMoney, formatNumber } from '../../utils/format.js';
import Card from '../ui/Card.jsx';
import Money from '../ui/Money.jsx';

const RATE_TYPE_LABEL = { DAILY: 'Daily', MONTHLY: 'Monthly' };

const rateTypeLabel = (t) => RATE_TYPE_LABEL[t] || t || '–';

function employeeLabel(line) {
    const name = line.employeeName || 'Unknown employee';
    return line.employeeCode ? `${name} (${line.employeeCode})` : name;
}

/**
 * "Daily rate SGD 500.00 × 19 billable days of 20 working days", or
 * "Monthly rate SGD 10,000.00 × 19 ÷ 20 working days". Text only: the amount always comes from the server.
 */
function calculation(line, currency) {
    const rate = formatMoney(line.rate, currency);
    const billable = formatDays(line.billableDays);
    const working = formatDays(line.workingDays);
    if (line.rateType === 'MONTHLY') return `Monthly rate ${rate} × ${billable} ÷ ${working} working days`;
    return `Daily rate ${rate} × ${billable} billable days of ${working} working days`;
}

const TH = 'px-4 py-2 text-left text-xs font-medium text-ink-muted';
const TH_NUM = 'px-4 py-2 text-right text-xs font-medium text-ink-muted';
const TD = 'px-4 py-3 align-top text-sm text-ink';
const TD_NUM = 'px-4 py-3 align-top text-right text-sm text-ink tabular-nums';

/**
 * The invoice lines card: the calculated lines (one per placement), then "Other items" (manual lines) if any.
 * Phones: one block per line with the calculation in words. md and up: a table with Employee, Role, Rate type,
 * Rate, Working days, Billable days and Amount. Every number comes from the API response.
 */
export default function InvoiceLines({ invoice }) {
    const lines = invoice.calculatedLines || [];
    const manual = invoice.manualLines || [];
    const currency = invoice.currency;

    return (
        <>
            <Card title="Lines" padded={false}>
                {lines.length === 0 ? (
                    <div className="flex items-center gap-3 px-4 py-4 text-sm text-ink-muted">
                        <Users aria-hidden="true" className="h-5 w-5 shrink-0" />
                        <p>No placements to bill for this month</p>
                    </div>
                ) : (
                    <>
                        <ul className="divide-y divide-line md:hidden">
                            {lines.map((line) => (
                                <li key={line.lineId} className="flex items-start gap-3 px-4 py-3">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium text-ink">{employeeLabel(line)}</p>
                                        {line.role && <p className="text-sm text-ink-muted">{line.role}</p>}
                                        <p className="mt-1 text-xs text-ink-muted tabular-nums">{calculation(line, currency)}</p>
                                    </div>
                                    <Money amount={line.amount} currency={currency} className="text-sm font-medium text-ink" />
                                </li>
                            ))}
                        </ul>
                        <div className="hidden overflow-x-auto md:block">
                            <table className="w-full">
                                <thead className="border-b border-line">
                                    <tr>
                                        <th scope="col" className={TH}>Employee</th>
                                        <th scope="col" className={TH}>Role</th>
                                        <th scope="col" className={TH}>Rate type</th>
                                        <th scope="col" className={TH_NUM}>Rate</th>
                                        <th scope="col" className={TH_NUM}>Working days</th>
                                        <th scope="col" className={TH_NUM}>Billable days</th>
                                        <th scope="col" className={TH_NUM}>Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {lines.map((line) => (
                                        <tr key={line.lineId}>
                                            <td className={TD}>{employeeLabel(line)}</td>
                                            <td className={TD}>{line.role || '–'}</td>
                                            <td className={TD}>{rateTypeLabel(line.rateType)}</td>
                                            <td className={TD_NUM}>
                                                <Money amount={line.rate} currency={currency} />
                                            </td>
                                            <td className={TD_NUM}>{formatDays(line.workingDays)}</td>
                                            <td className={TD_NUM}>{formatDays(line.billableDays)}</td>
                                            <td className={TD_NUM}>
                                                <Money amount={line.amount} currency={currency} className="font-medium" />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </Card>

            {manual.length > 0 && (
                <Card title="Other items" padded={false}>
                    <ul className="divide-y divide-line">
                        {manual.map((line) => (
                            <li key={line.lineId} className="flex items-start gap-3 px-4 py-3">
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium text-ink">{line.description}</p>
                                    <p className="text-xs text-ink-muted tabular-nums">
                                        {formatNumber(line.quantity, Number.isInteger(Number(line.quantity)) ? 0 : 2)} ×{' '}
                                        {formatMoney(line.unitAmount, currency)}
                                    </p>
                                </div>
                                <Money amount={line.amount} currency={currency} className="text-sm font-medium text-ink" />
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
        </>
    );
}
