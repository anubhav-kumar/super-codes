import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { getSetupStatus, setupFirstAccount } from '../api/auth.js';
import { setSession } from '../auth/session.js';
import FormActions from '../components/form/FormActions.jsx';
import FormError from '../components/form/FormError.jsx';
import PasswordField from '../components/form/PasswordField.jsx';
import TextField from '../components/form/TextField.jsx';
import AuthLayout from '../components/layout/AuthLayout.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import { PageSpinner } from '../components/ui/Spinner.jsx';
import useMutation from '../hooks/useMutation.js';
import useOnlineStatus from '../hooks/useOnlineStatus.js';
import useSession from '../hooks/useSession.js';
import useToast from '../hooks/useToast.js';
import { firstError, isEmail, minLength, passwordsMatch, required } from '../utils/validation.js';

/** Shown by the sign-in screen (F-02) when it gets this in location.state.message. */
const SETUP_DONE_MESSAGE = 'Setup is already done. Sign in instead.';

const EMPTY_FORM = { fullName: '', email: '', password: '', confirmPassword: '' };

function validate(form) {
    return {
        fullName: required(form.fullName, 'Full name'),
        email: firstError(required(form.email, 'Email'), isEmail(form.email)),
        password: firstError(required(form.password, 'Password'), minLength(form.password, 8)),
        confirmPassword: form.confirmPassword
            ? passwordsMatch(form.password, form.confirmPassword)
            : 'Enter the password again',
    };
}

/** First account setup (F-01, /setup, public). Only reachable while no account exists. */
export default function FirstSetupPage() {
    const navigate = useNavigate();
    const toast = useToast();
    const { signedIn } = useSession();
    const { deviceOnline } = useOnlineStatus();

    // status: 'checking' | 'ready' | 'offline' | 'error'
    const [check, setCheck] = useState({ status: 'checking', error: null });
    const [attempt, setAttempt] = useState(0);
    const readyRef = useRef(false);

    const [form, setForm] = useState(EMPTY_FORM);
    const [errors, setErrors] = useState({});
    const formRef = useRef(null);
    const idRef = useRef(null);
    if (!idRef.current) idRef.current = crypto.randomUUID();

    const setup = useMutation(setupFirstAccount);

    // Ask whether any account exists. Re-checks when the device comes back online or on Retry.
    useEffect(() => {
        if (readyRef.current || signedIn) return undefined;
        if (!deviceOnline) {
            setCheck({ status: 'offline', error: null });
            return undefined;
        }
        const controller = new AbortController();
        setCheck({ status: 'checking', error: null });
        getSetupStatus({ signal: controller.signal })
            .then(({ data }) => {
                if (data && data.setupRequired === false) {
                    navigate('/sign-in', { replace: true });
                    return;
                }
                readyRef.current = true;
                setCheck({ status: 'ready', error: null });
            })
            .catch((err) => {
                if (err && err.name === 'AbortError') return;
                setCheck(err && err.offline ? { status: 'offline', error: null } : { status: 'error', error: err });
            });
        return () => controller.abort();
    }, [deviceOnline, attempt, signedIn, navigate]);

    if (signedIn) return <Navigate to="/" replace />;

    if (check.status === 'checking') {
        return (
            <div className="flex min-h-dvh items-center justify-center">
                <PageSpinner />
            </div>
        );
    }

    const retry = () => setAttempt((n) => n + 1);

    if (check.status === 'offline' || check.status === 'error') {
        return (
            <AuthLayout title="Set up your account">
                {check.status === 'offline' ? (
                    <p className="text-sm text-ink-muted">Connect to the internet to set up the app.</p>
                ) : (
                    <Alert tone="danger">{check.error ? check.error.message : 'Something went wrong. Try again.'}</Alert>
                )}
                <Button variant="secondary" fullWidth className="mt-4" onClick={retry} disabled={!deviceOnline}>
                    Try again
                </Button>
            </AuthLayout>
        );
    }

    const change = (name) => (value) => setForm((f) => ({ ...f, [name]: value }));

    // After a submit, fields shown as invalid are checked again when they lose focus.
    const revalidateShown = () =>
        setErrors((prev) => {
            const all = validate(form);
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
        if (setup.running) return;
        const found = validate(form);
        setErrors(found);
        if (Object.values(found).some(Boolean)) {
            focusFirstError();
            return;
        }

        const res = await setup.run({
            id: idRef.current,
            fullName: form.fullName.trim(),
            email: form.email.trim(),
            password: form.password,
        });
        if (res.ok) {
            await setSession(res.data);
            toast.show('Account created');
            navigate('/', { replace: true });
            return;
        }
        if (res.error && res.error.code === 'SETUP_ALREADY_DONE') {
            navigate('/sign-in', { replace: true, state: { message: SETUP_DONE_MESSAGE } });
            return;
        }
        focusFirstError();
    }

    const fieldError = (name) => errors[name] || setup.fieldErrors[name] || null;
    // Server field errors shown on a field replace the banner. Others (e.g. `id`) still show in the banner.
    const hasServerFieldErrors = ['fullName', 'email', 'password'].some((k) => setup.fieldErrors[k]);
    const formError =
        setup.error && !(setup.error.code === 'VALIDATION_FAILED' && hasServerFieldErrors) ? setup.error : null;

    return (
        <AuthLayout title="Set up your account">
            <p className="-mt-2 mb-5 text-sm text-ink-muted">
                Create the first account for your agency. You can add your team after.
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
                    autoComplete="name"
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
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={254}
                    required
                />
                <PasswordField
                    label="Password"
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
                <PasswordField
                    label="Confirm password"
                    name="confirmPassword"
                    value={form.confirmPassword}
                    onChange={change('confirmPassword')}
                    onBlur={revalidateShown}
                    error={fieldError('confirmPassword')}
                    autoComplete="new-password"
                    maxLength={128}
                    required
                />
                <FormActions submitLabel="Create account" submitting={setup.running} />
            </form>
        </AuthLayout>
    );
}
