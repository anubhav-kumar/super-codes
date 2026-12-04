import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { changePassword } from '../api/auth.js';
import { updateSessionUser } from '../auth/session.js';
import FormActions from '../components/form/FormActions.jsx';
import FormError from '../components/form/FormError.jsx';
import PasswordField from '../components/form/PasswordField.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import useMutation from '../hooks/useMutation.js';
import useToast from '../hooks/useToast.js';
import { firstError, minLength, passwordsMatch, required } from '../utils/validation.js';

const WRONG_CURRENT_MESSAGE = 'Current password is incorrect';

const EMPTY_FORM = { currentPassword: '', newPassword: '', confirmPassword: '' };

const FIELDS = ['currentPassword', 'newPassword', 'confirmPassword'];

// Passwords are checked and sent exactly as typed (not trimmed), like the server.
function validate(form, rejectedCurrent) {
    return {
        currentPassword: firstError(
            required(form.currentPassword, 'Current password'),
            rejectedCurrent !== null && form.currentPassword === rejectedCurrent ? WRONG_CURRENT_MESSAGE : null
        ),
        newPassword: firstError(required(form.newPassword, 'New password'), minLength(form.newPassword, 8)),
        confirmPassword: form.confirmPassword
            ? passwordsMatch(form.newPassword, form.confirmPassword)
            : 'Enter the new password again',
    };
}

/** Change own password (F-05, /account/password). Online only. The current session stays signed in. */
export default function ChangePasswordPage() {
    const navigate = useNavigate();
    const toast = useToast();

    const [form, setForm] = useState(EMPTY_FORM);
    const [errors, setErrors] = useState({});
    // The current password the server rejected in this visit: the message stays until that field changes.
    const [rejectedCurrent, setRejectedCurrent] = useState(null);
    const formRef = useRef(null);

    const save = useMutation(changePassword);

    const change = (name) => (value) => setForm((f) => ({ ...f, [name]: value }));

    // After a submit, fields shown as invalid are checked again when they lose focus.
    const revalidateShown = () =>
        setErrors((prev) => {
            const all = validate(form, rejectedCurrent);
            const out = {};
            for (const key of Object.keys(prev)) if (prev[key]) out[key] = all[key];
            return out;
        });

    const focusFirstError = () =>
        requestAnimationFrame(() => {
            const el = formRef.current && formRef.current.querySelector('[aria-invalid="true"]');
            if (el) el.focus();
        });

    async function handleSubmit(event) {
        event.preventDefault();
        if (save.running) return;
        const found = validate(form, rejectedCurrent);
        setErrors(found);
        if (Object.values(found).some(Boolean)) {
            focusFirstError();
            return;
        }

        const res = await save.run({ currentPassword: form.currentPassword, newPassword: form.newPassword });
        if (res.ok) {
            const user = res.data;
            if (user && user.id) updateSessionUser({ fullName: user.fullName, email: user.email });
            setForm(EMPTY_FORM);
            toast.show('Password changed');
            navigate('/', { replace: true });
            return;
        }
        if (res.error && res.error.code === 'WRONG_CURRENT_PASSWORD') {
            setRejectedCurrent(form.currentPassword);
            setErrors(validate(form, form.currentPassword));
        }
        focusFirstError();
    }

    const fieldError = (name) => errors[name] || save.fieldErrors[name] || null;
    // Errors shown on a field replace the banner. Others (offline, server errors) show in the banner.
    const hasServerFieldErrors = FIELDS.some((k) => save.fieldErrors[k]);
    const formError =
        save.error &&
        save.error.code !== 'WRONG_CURRENT_PASSWORD' &&
        !(save.error.code === 'VALIDATION_FAILED' && hasServerFieldErrors)
            ? save.error
            : null;

    return (
        <>
            <PageHeader title="Change password" />
            <PageContent narrow>
                <Card>
                    <p className="mb-4 text-sm text-ink-muted">
                        Use your new password the next time you sign in. You stay signed in on this device.
                    </p>
                    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
                        <FormError error={formError} />
                        <PasswordField
                            label="Current password"
                            name="currentPassword"
                            value={form.currentPassword}
                            onChange={change('currentPassword')}
                            onBlur={revalidateShown}
                            error={fieldError('currentPassword')}
                            autoComplete="current-password"
                            maxLength={128}
                            required
                        />
                        <PasswordField
                            label="New password"
                            name="newPassword"
                            value={form.newPassword}
                            onChange={change('newPassword')}
                            onBlur={revalidateShown}
                            error={fieldError('newPassword')}
                            hint="At least 8 characters."
                            autoComplete="new-password"
                            maxLength={128}
                            required
                        />
                        <PasswordField
                            label="Confirm new password"
                            name="confirmPassword"
                            value={form.confirmPassword}
                            onChange={change('confirmPassword')}
                            onBlur={revalidateShown}
                            error={fieldError('confirmPassword')}
                            autoComplete="new-password"
                            maxLength={128}
                            required
                        />
                        <FormActions submitLabel="Change password" submitting={save.running} cancelTo="/" />
                    </form>
                </Card>
            </PageContent>
        </>
    );
}
