import { SearchX } from 'lucide-react';
import Button from '../components/ui/Button.jsx';

export default function NotFoundPage() {
    return (
        <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-50 text-primary-600">
                <SearchX aria-hidden="true" className="h-6 w-6" />
            </span>
            <p className="mt-4 text-sm font-semibold tracking-widest text-primary-600 uppercase">404</p>
            <h1 className="mt-2 text-2xl font-bold text-ink">Page not found</h1>
            <p className="mt-2 text-ink-muted">This page does not exist.</p>
            <Button to="/" className="mt-8">
                Go home
            </Button>
        </main>
    );
}
