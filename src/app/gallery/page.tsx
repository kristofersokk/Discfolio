import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { LibraryIcon, WishlistIcon } from '@/app/collection-icons';
import { Button } from '@/components/atoms/button';
import { isGalleryAvailable } from './availability';

const variants = [
    'primary',
    'secondary',
    'tertiary',
    'outline',
    'ghost',
    'destructive',
    'link',
] as const;
const sizes = ['sm', 'md', 'lg', 'inherit'] as const;
const iconSizes = ['icon-sm', 'icon', 'icon-lg'] as const;

export default function GalleryPage() {
    if (!isGalleryAvailable()) notFound();

    return (
        <section className='browse-page'>
            <p className='eyebrow'>Developers only · not in production</p>
            <h1>Component gallery</h1>
            <p>
                Every shared component in all its variants and states. Add a
                section here when a component moves into the shared folders.
            </p>

            <Component title='Button'>
                <Group title='Variants' row>
                    {variants.map((variant) => (
                        <Button key={variant} variant={variant}>
                            {variant}
                        </Button>
                    ))}
                </Group>
                <Group title='Sizes'>
                    {variants.map((variant) => (
                        <Row key={variant}>
                            {sizes.map((size) => (
                                <Button
                                    key={size}
                                    variant={variant}
                                    size={size}
                                >
                                    {`${variant} ${size}`}
                                </Button>
                            ))}
                        </Row>
                    ))}
                </Group>
                <Group title='Icon layouts' row>
                    <Button leadingIcon={<LibraryIcon />}>Leading icon</Button>
                    <Button trailingIcon={<WishlistIcon />}>
                        Trailing icon
                    </Button>
                    <Button
                        variant='outline'
                        leadingIcon={<LibraryIcon />}
                        trailingIcon={<WishlistIcon />}
                    >
                        Both icons
                    </Button>
                </Group>
                <Group title='Icon only'>
                    {variants.map((variant) => (
                        <Row key={variant}>
                            {iconSizes.map((size) => (
                                <Button
                                    key={size}
                                    variant={variant}
                                    size={size}
                                    aria-label={`${size} ${variant}`}
                                >
                                    <LibraryIcon />
                                </Button>
                            ))}
                        </Row>
                    ))}
                </Group>
                <Group title='Pending' row>
                    {variants.map((variant) => (
                        <Button key={variant} variant={variant} pending>
                            {variant}
                        </Button>
                    ))}
                </Group>
                <Group title='Disabled' row>
                    {variants.map((variant) => (
                        <Button key={variant} variant={variant} disabled>
                            {variant}
                        </Button>
                    ))}
                </Group>
                <Group title='As a link' row>
                    <Button href='/demo'>Link to the demo</Button>
                    <Button href='/demo' variant='link'>
                        Link variant
                    </Button>
                    <Button href='/demo' variant='outline' disabled>
                        Disabled link
                    </Button>
                </Group>
            </Component>
        </section>
    );
}

function Component({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) {
    const id = `gallery-${title.toLowerCase()}`;
    return (
        <section aria-labelledby={id} className='mt-10'>
            <h2 id={id} className='mb-4'>
                {title}
            </h2>
            <div className='grid gap-6'>{children}</div>
        </section>
    );
}

function Group({
    title,
    row = false,
    children,
}: {
    title: string;
    /** Puts the children in one wrapping row. */
    row?: boolean;
    children: ReactNode;
}) {
    const id = `gallery-button-${title.toLowerCase().replaceAll(' ', '-')}`;
    return (
        <section aria-labelledby={id}>
            <h3 id={id} className='mb-2 text-sm text-muted-foreground'>
                {title}
            </h3>
            <div className='grid gap-3'>
                {row ? <Row>{children}</Row> : children}
            </div>
        </section>
    );
}

function Row({ children }: { children: ReactNode }) {
    return <div className='flex flex-wrap items-center gap-3'>{children}</div>;
}
