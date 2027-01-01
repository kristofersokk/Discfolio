'use client';

import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import Link from 'next/link';
import {
    type AriaAttributes,
    type ComponentProps,
    type ReactNode,
    useLayoutEffect,
    useRef,
} from 'react';
import { cn } from '@/lib/utils';
import { Spinner } from './spinner';

// A disabled button keeps its own colours at 40% opacity with a not-allowed
// cursor and no hover, so every hover class is guarded by `not-data-disabled`.
// The focus ring is the global `:focus-visible` rule in globals.css (3 px
// tertiary outline, 3 px offset); unlayered, it would beat any utility here.
const buttonVariants = cva(
    'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-transparent text-sm font-medium motion-safe:transition-colors disabled:cursor-not-allowed disabled:opacity-40 data-disabled:cursor-not-allowed data-disabled:opacity-40 data-pending:cursor-wait data-pending:opacity-100 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
    {
        variants: {
            variant: {
                primary:
                    'bg-primary text-primary-foreground not-data-disabled:hover:bg-primary/90',
                secondary:
                    'bg-secondary text-secondary-foreground not-data-disabled:hover:bg-secondary/80',
                tertiary:
                    'bg-tertiary text-tertiary-foreground not-data-disabled:hover:bg-tertiary/90',
                outline:
                    'border-input bg-background text-foreground not-data-disabled:hover:bg-border',
                // Replaces `outline` inside an outlined box, such as a card,
                // dialog or toast, where a second outline would be nested.
                filled: 'bg-filled text-foreground not-data-disabled:hover:bg-filled-hover',
                // The "On Wishlist" state, as `secondary` is "In Library".
                wishlist:
                    'bg-wishlist text-wishlist-foreground not-data-disabled:hover:bg-wishlist/85',
                ghost: 'text-foreground not-data-disabled:hover:bg-border',
                destructive:
                    'bg-destructive text-destructive-foreground not-data-disabled:hover:bg-destructive/90',
                link: 'text-tertiary underline underline-offset-4 not-data-disabled:hover:no-underline',
            },
            size: {
                sm: 'h-8 px-3 text-xs',
                md: 'h-9 px-4 py-2',
                lg: 'h-11 px-6',
                'icon-sm': 'size-8 p-0',
                icon: 'size-9 p-0',
                'icon-lg': 'size-11 p-0',
                // Keeps the surrounding font size, content height and wrapping.
                // Not one of the 18/02 design's sizes. It is for a button
                // among text: the Release group heading toggle
                // (`release-group.tsx`), where md's fixed height and
                // `whitespace-nowrap` would stop a long heading wrapping; the
                // "+N" of a Release row's countries
                // (`release-detail-chips.tsx`); the link that opens the rest of
                // an Artist's description (`artist-description.tsx`); and the
                // Retry inside the Search page's status line (`search.tsx`).
                inherit: 'h-auto whitespace-normal text-[length:inherit]',
            },
            // Long text breaks into centred, balanced, tight lines. The size
            // is then a least height, so one line looks like any button.
            wrap: {
                true: 'h-auto max-w-full min-w-0 shrink whitespace-normal text-balance text-center leading-tight',
            },
        },
        // Vertical padding small enough that one line stays within the least
        // height, so it is as high as any button of its size.
        compoundVariants: [
            { wrap: true, size: 'sm', className: 'min-h-8 py-[0.45rem]' },
            { wrap: true, size: 'md', className: 'min-h-9 py-2' },
            { wrap: true, size: 'lg', className: 'min-h-11 py-3' },
        ],
        defaultVariants: {
            variant: 'primary',
            size: 'md',
        },
    },
);

type IconSize = 'icon-sm' | 'icon' | 'icon-lg';
type Variant = NonNullable<VariantProps<typeof buttonVariants>['variant']>;
type AccessibleName = { 'aria-label': string } | { 'aria-labelledby': string };

type CommonProps = {
    variant?: Variant;
    className?: string;
    /**
     * Lets a long label break into lines, at the `sm`, `md` and `lg` sizes.
     * One that fits on one line looks as without it.
     */
    wrap?: boolean;
    /** An icon before the label. While `pending`, the Spinner replaces it. */
    leadingIcon?: ReactNode;
    /** An icon after the label. */
    trailingIcon?: ReactNode;
    children?: ReactNode;
} & Pick<AriaAttributes, 'aria-label' | 'aria-labelledby'>;

type ButtonOnlyProps = Omit<
    ButtonPrimitive.Props,
    keyof CommonProps | 'render' | 'nativeButton'
> & {
    href?: undefined;
    /** Shows a Spinner and ignores presses while an action runs. */
    pending?: boolean;
    /** Keeps the focus of a button that is `disabled` for a while. */
    focusableWhenDisabled?: boolean;
};

type LinkOnlyProps = Omit<
    ComponentProps<typeof Link>,
    keyof CommonProps | 'href'
> & {
    /** Renders a Next link that looks like the button. */
    href: string;
    disabled?: boolean;
    pending?: undefined;
};

type SizeProps =
    | { size?: Exclude<VariantProps<typeof buttonVariants>['size'], IconSize> }
    | ({ size: IconSize } & AccessibleName);

/**
 * A button, or with `href` a Next link that looks like one. Give `pending` to
 * a button that starts an action: while it is true the button shows a Spinner
 * before its unchanged label, is announced as unavailable and ignores presses.
 * The Spinner's space is kept when idle, so the width does not change.
 *
 * A pending button keeps the focus, which the browser takes from a button with
 * the `disabled` attribute, so it has `aria-disabled` instead, also when it is
 * `disabled` too. `focusableWhenDisabled` does the same for a disabled button.
 *
 * A pending button also ignores a second press that comes before React has
 * rendered it pending, such as a fast double click, so its action runs once.
 *
 * An icon-only button (an `icon` size) must have an `aria-label` or
 * `aria-labelledby`; type checking fails without one.
 */
function Button({
    className,
    variant = 'primary',
    size = 'md',
    pending,
    disabled,
    leadingIcon,
    trailingIcon,
    children,
    wrap,
    ...props
}: CommonProps & (ButtonOnlyProps | LinkOnlyProps) & SizeProps) {
    const pressed = usePressGuard(pending);
    // The other sizes are squares, or wrap with their surrounding text.
    const wraps = wrap && (size === 'sm' || size === 'md' || size === 'lg');
    const classes = cn(
        buttonVariants({ variant, size, wrap: wraps, className }),
    );
    const content = (
        <ButtonContent
            pending={pending}
            leadingIcon={leadingIcon}
            trailingIcon={trailingIcon}
        >
            {children}
        </ButtonContent>
    );

    if (props.href !== undefined) {
        const { href, ...linkProps } = props as LinkOnlyProps;
        if (disabled) {
            // Keeps the name and other attributes but nothing that navigates.
            // Without an href an anchor has no link role, so it is given one
            // for `aria-disabled` to be announced.
            const {
                onClick: _onClick,
                prefetch: _prefetch,
                replace: _replace,
                scroll: _scroll,
                ...anchorProps
            } = linkProps;
            return (
                <a
                    {...anchorProps}
                    data-slot='button'
                    data-disabled=''
                    role='link'
                    aria-disabled='true'
                    className={classes}
                >
                    {content}
                </a>
            );
        }
        return (
            <Link
                data-slot='button'
                href={href}
                className={classes}
                {...linkProps}
            >
                {content}
            </Link>
        );
    }

    const {
        onClick,
        focusableWhenDisabled = false,
        ...buttonProps
    } = props as ButtonOnlyProps;
    // Not Base UI's `focusableWhenDisabled`: that also stops every key but Tab,
    // so that a focused button would keep the page from scrolling by keyboard.
    const unavailable = Boolean(pending || (disabled && focusableWhenDisabled));
    return (
        <ButtonPrimitive
            data-slot='button'
            data-pending={pending ? '' : undefined}
            className={classes}
            disabled={Boolean(disabled) && !unavailable}
            {...(unavailable && {
                'aria-disabled': true,
                'data-disabled': '',
            })}
            onClick={(event) => {
                if (unavailable || (pending !== undefined && !pressed())) {
                    // Also stops a submit button's form from submitting again.
                    event.preventDefault();
                    return;
                }
                onClick?.(event);
            }}
            {...buttonProps}
        >
            {content}
        </ButtonPrimitive>
    );
}

function ButtonContent({
    pending,
    leadingIcon,
    trailingIcon,
    children,
}: {
    pending: boolean | undefined;
    leadingIcon: ReactNode;
    trailingIcon: ReactNode;
    children: ReactNode;
}) {
    if (pending === undefined) {
        return (
            <>
                {leadingIcon}
                {children}
                {trailingIcon}
            </>
        );
    }
    if (leadingIcon) {
        return (
            <>
                {pending ? <Spinner /> : leadingIcon}
                {children}
                {trailingIcon}
            </>
        );
    }
    return (
        <>
            <span className='button-pending-content'>
                <Spinner />
                <span>{children}</span>
            </span>
            {trailingIcon}
        </>
    );
}

/**
 * Returns `press`, which is false for a press while the previous one is still
 * running. A press runs until the button has rendered: until `pending` ends if
 * the press made it pending, or until the next task if it did not.
 */
function usePressGuard(pending: boolean | undefined) {
    const running = useRef(false);
    const isPending = useRef(pending);
    useLayoutEffect(() => {
        isPending.current = pending;
        if (!pending) running.current = false;
    }, [pending]);
    return function press() {
        if (running.current || isPending.current) return false;
        running.current = true;
        setTimeout(() => {
            if (!isPending.current) running.current = false;
        });
        return true;
    };
}

export { Button, buttonVariants };
