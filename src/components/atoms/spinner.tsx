import { cn } from '@/lib/utils';

/**
 * Three bouncing dots that show an action is running. Sized to sit next to a
 * button label in the current text colour. Inside a labelled button it is
 * hidden from assistive technology; elsewhere give it a `label`.
 */
function Spinner({ label, className }: { label?: string; className?: string }) {
    return (
        <span
            data-slot='spinner'
            className={cn('spinner', className)}
            {...(label
                ? { role: 'img', 'aria-label': label }
                : { 'aria-hidden': true })}
        >
            <span />
            <span />
            <span />
        </span>
    );
}

export { Spinner };
