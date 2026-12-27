import Link from 'next/link';
import { cn } from '@/lib/utils';

/** The app's mark and name, linking to the Library. */
function Brand({
    markOnly = false,
    className,
}: {
    /** Leaves out the visible name; the link keeps it for its own name. */
    markOnly?: boolean;
    className?: string;
}) {
    return (
        <Link
            href='/'
            aria-label='Discfolio'
            className={cn(
                'inline-flex items-center gap-2 rounded-full text-lg font-bold tracking-[-0.035em] text-foreground',
                className,
            )}
        >
            <svg
                aria-hidden='true'
                viewBox='0 0 40 40'
                className='size-7 shrink-0 text-tertiary'
            >
                <circle cx='20' cy='20' r='19' fill='currentColor' />
                <g fill='none' stroke='var(--color-background)' strokeWidth='1'>
                    <circle cx='20' cy='20' r='13' />
                    <circle cx='20' cy='20' r='7' />
                </g>
                <circle cx='20' cy='20' r='2' fill='var(--color-background)' />
            </svg>
            {!markOnly && <span>Discfolio</span>}
        </Link>
    );
}

export { Brand };
