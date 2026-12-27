import Link from 'next/link';

/**
 * The back link at the top of a detail page. It opens `returnTo`, the page the
 * reader came from, or the Library without one, as when the page was opened
 * directly.
 */
function BackLink({ returnTo }: { returnTo: string | null }) {
    const href = returnTo ?? '/';
    return (
        <Link
            className='mb-4 inline-flex min-h-11 items-center gap-[0.4rem]'
            href={href}
            // The Artist page restores its own scroll position.
            scroll={!href.startsWith('/artists/')}
        >
            <svg
                aria-hidden='true'
                viewBox='0 0 24 24'
                focusable='false'
                className='size-[1.2rem]'
            >
                <path
                    d='m14.5 5-7 7 7 7M8 12h12'
                    fill='none'
                    stroke='currentColor'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                    strokeWidth='1.8'
                />
            </svg>
            <span>Back</span>
        </Link>
    );
}

export { BackLink };
