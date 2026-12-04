import { KeyRound, UserCheck, UserX } from 'lucide-react';
import { useState } from 'react';
import { setTeamMemberPassword, setTeamMemberStatus } from '../../api/team.js';
import useMutation from '../../hooks/useMutation.js';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import useToast from '../../hooks/useToast.js';
import { firstError, minLength, required } from '../../utils/validation.js';
import FormError from '../form/FormError.jsx';
import PasswordField from '../form/PasswordField.jsx';
import Button from '../ui/Button.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import Sheet from '../ui/Sheet.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

export const STATUS_BADGES = {
    ACTIVE: { label: 'Active', tone: 'success' },
    DEACTIVATED: { label: 'Deactivated', tone: 'neutral' },
};

const OFFLINE_HINT = 'Connect to the internet to change this account.';

const validatePassword = (value) => firstError(required(value, 'New password'), minLength(value, 8));

/**
 * Actions on one team member (F-04), opened from a row of the team list:
 *   - another member: "Set new password", and "Deactivate" (with a confirmation) or "Reactivate"
 *   - the user's own row: neither, only a link to Change password
 * Online only: offline the actions stay visible but disabled. `onUpdated(user)` gets the User the API returned.
 */
export default function TeamMemberSheet({ member, isSelf, onClose, onUpdated }) {
    const toast = useToast();
    const { online } = useOnlineStatus();

    const [password, setPassword] = useState('');
    const [passwordError, setPasswordError] = useState(null);
    const [confirming, setConfirming] = useState(false);

    const passwordSave = useMutation((value) => setTeamMemberPassword(member.id, value));
    const statusSave = useMutation((status) => setTeamMemberStatus(member.id, status));
    const busy = passwordSave.running || statusSave.running;

    const deactivated = member.status === 'DEACTIVATED';
    const badge = STATUS_BADGES[member.status] || { label: member.status, tone: 'neutral' };

    async function handleSetPassword(event) {
        event.preventDefault();
        if (busy) return;
        const error = validatePassword(password);
        setPasswordError(error);
        if (error) return;
        const res = await passwordSave.run(password);
        if (res.ok) {
            if (res.data) onUpdated(res.data);
            toast.show('Password set');
            onClose();
        }
    }

    async function changeStatus(status) {
        if (busy) return;
        const res = await statusSave.run(status);
        if (res.ok) {
            if (res.data) onUpdated(res.data);
            toast.show(status === 'DEACTIVATED' ? 'Account deactivated' : 'Account reactivated');
            onClose();
        }
    }

    // A server error on newPassword shows on the field; anything else (404, 409, offline) in the banner.
    const serverPasswordError = passwordSave.fieldErrors.newPassword || null;
    const passwordFormError = passwordSave.error && !serverPasswordError ? passwordSave.error : null;

    return (
        <>
            <Sheet open={!confirming} onClose={busy ? undefined : onClose} title={member.fullName}>
                <div className="space-y-5">
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 flex-1 truncate text-sm text-ink-muted">{member.email}</p>
                        {isSelf && <StatusBadge label="You" tone="primary" />}
                        <StatusBadge label={badge.label} tone={badge.tone} />
                    </div>

                    {isSelf ? (
                        <div className="space-y-3">
                            <p className="text-sm text-ink">
                                This is your account. You can't deactivate it or set its password here.
                            </p>
                            <Button variant="secondary" icon={KeyRound} to="/account/password" fullWidth>
                                Change your own password
                            </Button>
                        </div>
                    ) : (
                        <>
                            {!online && <p className="text-sm text-ink-muted">{OFFLINE_HINT}</p>}

                            <form onSubmit={handleSetPassword} noValidate className="space-y-3">
                                <h3 className="text-sm font-semibold text-ink">Set new password</h3>
                                <FormError error={passwordFormError} />
                                <PasswordField
                                    label="New password"
                                    name="newPassword"
                                    value={password}
                                    onChange={(value) => setPassword(value)}
                                    onBlur={() => {
                                        if (passwordError) setPasswordError(validatePassword(password));
                                    }}
                                    error={passwordError || serverPasswordError}
                                    hint="At least 8 characters. Their old password stops working at once."
                                    autoComplete="new-password"
                                    maxLength={128}
                                    disabled={!online || statusSave.running}
                                    required
                                />
                                <Button
                                    type="submit"
                                    variant="secondary"
                                    loading={passwordSave.running}
                                    disabled={!online || statusSave.running}
                                    fullWidth
                                >
                                    Set password
                                </Button>
                            </form>

                            <div className="space-y-3 border-t border-line pt-4">
                                <h3 className="text-sm font-semibold text-ink">
                                    {deactivated ? 'Reactivate account' : 'Deactivate account'}
                                </h3>
                                <p className="text-sm text-ink-muted">
                                    {deactivated
                                        ? 'They can sign in again with their current password.'
                                        : "They can't sign in anymore, and their open sessions stop working. You can reactivate them later."}
                                </p>
                                {deactivated && statusSave.error && <FormError error={statusSave.error} />}
                                {deactivated ? (
                                    <Button
                                        icon={UserCheck}
                                        onClick={() => changeStatus('ACTIVE')}
                                        loading={statusSave.running}
                                        disabled={!online || passwordSave.running}
                                        fullWidth
                                    >
                                        Reactivate
                                    </Button>
                                ) : (
                                    <Button
                                        variant="danger"
                                        icon={UserX}
                                        onClick={() => {
                                            statusSave.reset();
                                            setConfirming(true);
                                        }}
                                        disabled={!online || passwordSave.running}
                                        fullWidth
                                    >
                                        Deactivate
                                    </Button>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </Sheet>

            <ConfirmDialog
                open={confirming}
                title={`Deactivate ${member.fullName}?`}
                message="They can't sign in anymore, and their open sessions stop working."
                confirmLabel="Deactivate"
                tone="danger"
                busy={statusSave.running}
                error={statusSave.error}
                confirmDisabled={!online}
                onConfirm={() => changeStatus('DEACTIVATED')}
                onCancel={() => setConfirming(false)}
            >
                {!online && <p className="text-sm text-ink-muted">{OFFLINE_HINT}</p>}
            </ConfirmDialog>
        </>
    );
}
