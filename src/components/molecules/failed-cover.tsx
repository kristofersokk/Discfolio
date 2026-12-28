import type { MouseEvent } from 'react';
import { Button } from '@/components/atoms/button';
import { ErrorMark } from '@/components/atoms/error-mark';
import { cn } from '@/lib/utils';

const looks = {
    outline: 'small-cover:hover:bg-border',
    filled: 'small-cover:hover:bg-filled-hover',
    // A small cover is a button that looks like one.
    link: 'small-cover:bg-filled small-cover:text-foreground small-cover:no-underline small-cover:hover:bg-filled-hover',
} as const;

/**
 * What a cover shows when it could not be loaded: the message and a Retry. On
 * a small cover (the `small-cover` variant in globals.css), which has no room
 * for them, the Retry fills the whole cover, with an error mark above it, and
 * only screen readers get the message. It goes in a cover's frame, which is a
 * `cover` container.
 */
function FailedCover({
    title,
    message,
    urgent = false,
    label = 'Retry',
    variant,
    onRetry,
    className,
}: {
    /** Names what the cover belongs to, for the name of the Retry. */
    title: string;
    message: string;
    /** Whether screen readers interrupt to announce the message. */
    urgent?: boolean;
    /** The text of the Retry on a cover that is not small. */
    label?: 'Retry' | 'Retry artwork' | undefined;
    variant: keyof typeof looks;
    /** Without it there is no Retry, and the message shows at every size. */
    onRetry?: ((event: MouseEvent<HTMLElement>) => void) | undefined;
    className?: string;
}) {
    return (
        <div data-slot='failed-cover' className={className}>
            <span
                role={urgent ? 'alert' : 'status'}
                className={cn(onRetry && 'small-cover:sr-only')}
            >
                {message}
            </span>
            {onRetry && (
                <Button
                    type='button'
                    variant={variant}
                    aria-label={`Retry artwork of ${title}`}
                    // The focus ring is inside, as a cover's frame may cut off
                    // what is outside it. It has to beat an unlayered rule.
                    className={cn(
                        'small-cover:absolute small-cover:inset-0 small-cover:size-full small-cover:flex-col small-cover:gap-1 small-cover:rounded-[inherit] small-cover:p-0 small-cover:text-xs small-cover:leading-none small-cover:-outline-offset-3!',
                        looks[variant],
                    )}
                    onClick={onRetry}
                >
                    <ErrorMark className='hidden small-cover:block small-cover:size-4.5!' />
                    <span className='small-cover:hidden'>{label}</span>
                    <span className='hidden small-cover:inline'>Retry</span>
                </Button>
            )}
        </div>
    );
}

export { FailedCover };
