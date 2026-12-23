import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Spinner } from './spinner';

const buttonVariants = cva(
    'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-transparent text-sm font-medium motion-safe:transition-colors disabled:cursor-wait disabled:opacity-70 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
    {
        variants: {
            variant: {
                default:
                    'bg-primary text-primary-foreground hover:bg-primary/90',
                secondary:
                    'bg-secondary text-secondary-foreground hover:bg-secondary/80',
                outline:
                    'border-input bg-background hover:bg-accent hover:text-accent-foreground',
                ghost: 'hover:bg-accent hover:text-accent-foreground',
                destructive:
                    'bg-destructive text-destructive-foreground hover:bg-destructive/90',
                link: 'text-primary underline-offset-4 hover:underline',
            },
            size: {
                default: 'h-9 px-4 py-2',
                sm: 'h-8 rounded-md px-3 text-xs',
                lg: 'h-10 px-6',
                icon: 'size-9 p-0',
                // For buttons styled by the global `.button` classes: keeps the
                // surrounding font size, content height and wrapping.
                inherit: 'h-auto whitespace-normal text-[length:inherit]',
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'default',
        },
    },
);

/**
 * A button. Give `pending` to a button that starts an action: while it is
 * true the button shows a Spinner before its unchanged label and is disabled.
 * The Spinner's space is kept when idle, so the width does not change.
 */
function Button({
    className,
    variant = 'default',
    size = 'default',
    pending,
    disabled,
    children,
    ...props
}: ButtonPrimitive.Props &
    VariantProps<typeof buttonVariants> & { pending?: boolean }) {
    return (
        <ButtonPrimitive
            data-slot='button'
            data-pending={pending ? '' : undefined}
            className={cn(buttonVariants({ variant, size, className }))}
            disabled={Boolean(disabled || pending)}
            {...props}
        >
            {pending === undefined ? (
                children
            ) : (
                <span className='button-pending-content'>
                    <Spinner />
                    <span>{children}</span>
                </span>
            )}
        </ButtonPrimitive>
    );
}

export { Button, buttonVariants };
