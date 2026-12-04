import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { getSetupStatus, signIn } from '../api/auth.js';
import { setSession, takeSessionEndReason } from '../auth/session.js';
import FormActions from '../components/form/FormActions.jsx';
import FormError from '../components/form/FormError.jsx';
import PasswordField from '../components/form/PasswordField.jsx';
import TextField from '../components/form/TextField.jsx';
import AuthLayout from '../components/layout/AuthLayout.jsx';
import Alert from '../components/ui/Alert.jsx';
import { PageSpinner } from '../components/ui/Spinner.jsx';
import useMutation from '../hooks/useMutation.js';
import useOnlineStatus from '../hooks/useOnlineStatus.js';
import useSession from '../hooks/useSession.js';
import { firstError, isEmail, required } from '../utils/validation.js';

const SESSION_ENDED_MESSAGE = 'Your session ended. Sign in again.';
const WRONG_CREDENTIALS_MESSAGE = 'Incorrect email or password';

/** Screens that make no sense to return to after signing in. */
const NO_RETURN_PATHS = ['/sign-in', '/sign-out', '/setup'];

/** `next` is used only when it is a path in this app: it starts with one "/" (no other origin). */
function safeNext(raw) {
    if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/';
    const path = raw.split(/[?#]/)[0];
    return NO_RETURN_PATHS.includes(path) ? '/' : raw;
}

function validate(form) {
    return {
        email: firstError(required(form.email, 'Email'), isEmail(form.email)),
        password: required(form.password, 'Password'),
    };
}

/** Sign in (F-02, /sign-in, public). Goes to /setup while no account exists. */
export default function SignInPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const { signedIn } = useSession();
    const { online, deviceOnline } = useOnlineStatus();
    const next = safeNext(searchParams.get('next'));

    // A message passed by another screen (e.g. setup: "Setup is already done. Sign in instead."),
    // or the reason the last session ended. Read once when the screen opens.
    const [notice] = useState(() => {
        const passed = location.state && typeof location.state.message === 'string' ? location.state.message : null;
        if (passed) return passed;
        return takeSessionEndReason() === 'expired' ? SESSION_ENDED_MESSAGE : null;
    });

    // While online, ask once whether any account exists. If none does, setup comes first.
    // Offline or on an error, the form shows: signing in needs the network anyway.
    const [checking, setChecking] = useState(() => deviceOnline && !signedIn);
    const checkedRef = useRef(false);

    const [form, setForm] = useState({ email: '', password: '' });
    const [errors, setErrors] = useState({});
    const formRef = useRef(null);
    const login = useMutation(signIn);

    useEffect(() => {
        if (checkedRef.current || signedIn || !deviceOnline) {
            setChecking(false);
            return undefined;
        }
        const controller = new AbortController();
        setChecking(true);
        getSetupStatus({ signal: controller.signal })
            .then(({ data }) => {
                checkedRef.current = true;
                if (data && data.setupRequired === true) {
                    navigate('/setup', { replace: true });
                    return;
                }
                setChecking(false);
            })
            .catch((err) => {
                if (err && err.name === 'AbortError') return;
                checkedRef.current = true;
                setChecking(false);
            });
        return () => controller.abort();
    }, [deviceOnline, signedIn, navigate]);

    if (signedIn) return <Navigate to={next} replace />;

    if (checking) {
        return (
            <div className="flex min-h-dvh items-center justify-center">
                <PageSpinner />
            </div>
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
        if (login.running || !deviceOnline) return;
        const found = validate(form);
        setErrors(found);
        if (Object.values(found).some(Boolean)) {
            focusFirstError();
            return;
        }

        const res = await login.run({ email: form.email.trim(), password: form.password });
        if (res.ok) {
            await setSession(res.data);
            navigate(next, { replace: true });
            return;
        }
        focusFirstError();
    }

    const fieldError = (name) => errors[name] || login.fieldErrors[name] || null;
    const hasServerFieldErrors = ['email', 'password'].some((k) => login.fieldErrors[k]);
    let formError = null;
    // An offline failure is covered by the "Connect to the internet" line under the form.
    if (login.error && !login.error.offline) {
        if (login.error.code === 'INVALID_CREDENTIALS') formError = WRONG_CREDENTIALS_MESSAGE;
        else if (!(login.error.code === 'VALIDATION_FAILED' && hasServerFieldErrors)) formError = login.error;
    }

    return (
        <AuthLayout title="Sign in">
            <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
                {notice && !formError && <Alert tone="info">{notice}</Alert>}
                <FormError error={formError} />
                <TextField
                    label="Email"
                    name="email"
                    type="email"
                    inputMode="email"
                    value={form.email}
                    onChange={change('email')}
                    onBlur={revalidateShown}
                    error={fieldError('email')}
                    autoComplete="username"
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
                    autoComplete="current-password"
                    maxLength={128}
                    required
                />
                {!online && <p className="text-sm text-ink-muted">Connect to the internet to sign in.</p>}
                {/* Disabled only when the device has no network: a try is how an unreachable API is found again. */}
                <FormActions submitLabel="Sign in" submitting={login.running} onlineOnly={false} disabled={!deviceOnline} />
            </form>
        </AuthLayout>
    );
}
