import { cn } from '@/lib/utils';

/**
 * A white "!" on a destructive disc. It marks an error where colour alone
 * (destructive is below 3:1 on the surface) must not carry the meaning. It is
 * hidden from assistive technology: the error text beside it is the message.
 */
function ErrorMark({ className }: { className?: string }) {
    return (
        <svg
            data-slot='error-mark'
            aria-hidden='true'
            viewBox='0 0 24 24'
            className={cn('size-5 shrink-0', className)}
        >
            <circle cx='12' cy='12' r='11' className='fill-destructive' />
            <path
                d='M12 6.5v7M12 16.8v.2'
                className='stroke-destructive-foreground'
                fill='none'
                strokeWidth='2.4'
                strokeLinecap='round'
            />
        </svg>
    );
}

export { ErrorMark };
