import { Outlet } from 'react-router-dom';
import { APP_NAME } from '../../config.js';

/** Public layout (sign-in, setup): a centered card with the app name and no navigation. */
export default function AuthLayout({ title, children }) {
    return (
        <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
            <p className="mb-6 text-lg font-bold tracking-tight text-primary-600">{APP_NAME}</p>
            <div className="w-full max-w-sm rounded-lg border border-line bg-surface p-6 shadow-sm">
                {title && <h1 className="mb-4 text-xl font-semibold text-ink">{title}</h1>}
                {children ?? <Outlet />}
            </div>
        </main>
    );
}
