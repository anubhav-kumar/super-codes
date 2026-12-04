/**
 * Page body under PageHeader: page padding, max width and vertical spacing.
 * `narrow` caps the width for forms (max-w-2xl).
 */
export default function PageContent({ children, narrow = false, className = '' }) {
    return (
        <div
            className={`mx-auto w-full ${narrow ? 'max-w-2xl' : 'max-w-6xl'} space-y-4 px-4 py-4 sm:px-6 lg:px-8 lg:py-6 ${className}`}
        >
            {children}
        </div>
    );
}
