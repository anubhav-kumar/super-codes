import { useEffect, useRef } from 'react';
import Alert from '../ui/Alert.jsx';

/**
 * Banner at the top of a form for a server error that is not tied to one field.
 * `error` is an ApiError or a string. Scrolls into view when it appears.
 */
export default function FormError({ error, title }) {
    const ref = useRef(null);
    const text = error ? (typeof error === 'string' ? error : error.message) : null;

    useEffect(() => {
        if (text && ref.current) ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, [text]);

    if (!text) return null;
    return (
        <div ref={ref}>
            <Alert tone="danger" title={title}>
                {text}
            </Alert>
        </div>
    );
}
