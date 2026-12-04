import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createTeamMember } from '../api/team.js';
import FormActions from '../components/form/FormActions.jsx';
import FormError from '../components/form/FormError.jsx';
import PasswordField from '../components/form/PasswordField.jsx';
import TextField from '../components/form/TextField.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import useMutation from '../hooks/useMutation.js';
import useToast from '../hooks/useToast.js';
import { firstError, isEmail, minLength, required } from '../utils/validation.js';

const EMAIL_TAKEN_MESSAGE = 'This email is already used by another account';

const EMPTY_FORM = { fullName: '', email: '', password: '' };

/** The server compares emails trimmed and lowercased. */
const normalizeEmail = (email) => email.trim().toLowerCase();

function validate(form, takenEmails) {
    return {
        fullName: required(form.fullName, 'Full name'),
        email: firstError(
            required(form.email, 'Email'),
            isEmail(form.email),
            takenEmails.includes(normalizeEmail(form.email)) ? EMAIL_TAKEN_MESSAGE : null
        ),
        password: firstError(required(form.password, 'Initial password'), minLength(form.password, 8)),
    };
}

/** Add a team member account (F-03, /team/new). Online only. The new member signs in with the initial password. */
export default function TeamMemberNewPage() {
    const navigate = useNavigate();
    const toast = useToast();

    const [form, setForm] = useState(EMPTY_FORM);
    const [errors, setErrors] = useState({});
    // Emails the server rejected with EMAIL_TAKEN in this visit: the message stays until the email changes.
    const [takenEmails, setTakenEmails] = useState([]);
    const formRef = useRef(null);
    // One id per visit, so a retry after a lost response returns the account already created.
    const idRef = useRef(null);
    if (!idRef.current) idRef.current = crypto.randomUUID();

    const create = useMutation(createTeamMember);

    const change = (name) => (value) => setForm((f) => ({ ...f, [name]: value }));

    // After a submit, fields shown as invalid are checked again when they lose focus.
    const revalidateShown = () =>
        setErrors((prev) => {
            const all = validate(form, takenEmails);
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
        if (create.running) return;
        const found = validate(form, takenEmails);
        setErrors(found);
        if (Object.values(found).some(Boolean)) {
            focusFirstError();
            return;
        }

        const res = await create.run({
            id: idRef.current,
            fullName: form.fullName.trim(),
            email: form.email.trim(),
            password: form.password,
        });
        if (res.ok) {
            toast.show('Account added');
            navigate('/team', { replace: true });
            return;
        }
        if (res.error && res.error.code === 'EMAIL_TAKEN') {
            const taken = normalizeEmail(form.email);
            const nextTaken = [...takenEmails, taken];
            setTakenEmails(nextTaken);
            setErrors(validate(form, nextTaken));
        }
        focusFirstError();
    }

    const fieldError = (name) => errors[name] || create.fieldErrors[name] || null;
    // Errors shown on a field replace the banner. Others (e.g. a server error on `id`) still show in the banner.
    const hasServerFieldErrors = ['fullName', 'email', 'password'].some((k) => create.fieldErrors[k]);
    const formError =
        create.error &&
        create.error.code !== 'EMAIL_TAKEN' &&
        !(create.error.code === 'VALIDATION_FAILED' && hasServerFieldErrors)
            ? create.error
            : null;

    return (
        <>
            <PageHeader title="Add team member" backTo="/team" />
            <PageContent narrow>
                <Card>
                    <p className="mb-4 text-sm text-ink-muted">
                        They sign in with this email and initial password, and can change the password after.
                    </p>
                    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
                        <FormError error={formError} />
                        <TextField
                            label="Full name"
                            name="fullName"
                            value={form.fullName}
                            onChange={change('fullName')}
                            onBlur={revalidateShown}
                            error={fieldError('fullName')}
                            autoComplete="off"
                            maxLength={100}
                            required
                        />
                        <TextField
                            label="Email"
                            name="email"
                            type="email"
                            inputMode="email"
                            value={form.email}
                            onChange={change('email')}
                            onBlur={revalidateShown}
                            error={fieldError('email')}
                            autoComplete="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            maxLength={254}
                            required
                        />
                        <PasswordField
                            label="Initial password"
                            name="password"
                            value={form.password}
                            onChange={change('password')}
                            onBlur={revalidateShown}
                            error={fieldError('password')}
                            hint="At least 8 characters."
                            autoComplete="new-password"
                            maxLength={128}
                            required
                        />
                        <FormActions submitLabel="Add team member" submitting={create.running} cancelTo="/team" />
                    </form>
                </Card>
            </PageContent>
        </>
    );
}
