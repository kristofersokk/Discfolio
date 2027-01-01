import { notFound } from 'next/navigation';
import type { ComponentProps, ReactNode } from 'react';
import { LibraryIcon, WishlistIcon } from '@/components/atoms/collection-icons';
import { MissingImage } from '@/components/atoms/missing-image';
import { Button } from '@/components/atoms/button';
import { Tooltip } from '@/components/atoms/tooltip';
import { ArtistCredits } from '@/components/molecules/artist-credits';
import { BackLink } from '@/components/molecules/back-link';
import { Brand } from '@/components/molecules/brand';
import { CollectionAction } from '@/components/molecules/collection-action';
import {
    NavigationLink,
    type NavigationCount,
} from '@/components/molecules/navigation-link';
import { SavedBadges } from '@/components/molecules/saved-badges';
import { isGalleryAvailable } from './availability';
import { ChoiceChipExample } from './choice-chip-example';
import { ConfirmationDialogExample } from './confirmation-dialog-example';
import { FailedCoverExample } from './failed-cover-example';
import { FilterRowExample } from './filter-row-example';
import { FormatSelectorExample } from './format-selector-example';
import { PopoverPanelExample } from './popover-panel-example';

function longLabel(size: string) {
    return `Load more ${size} Albums by Godspeed You! Black Emperor and the London Contemporary Orchestra`;
}

const variants = [
    'primary',
    'secondary',
    'tertiary',
    'outline',
    'filled',
    'wishlist',
    'ghost',
    'destructive',
    'link',
] as const;
const sizes = ['sm', 'md', 'lg', 'inherit'] as const;
const states = [
    { state: 'Not owned', list: 'library', on: false },
    { state: 'Owned', list: 'library', on: true },
    { state: 'Not wished', list: 'wishlist', on: false },
    { state: 'Wished', list: 'wishlist', on: true },
    { state: 'Pending', list: 'library', on: false, pending: true },
    { state: 'Disabled', list: 'wishlist', on: false, disabled: true },
] as const;
const iconSizes = ['icon-sm', 'icon', 'icon-lg'] as const;
const navigationCounts: (NavigationCount | null)[] = [
    { status: 'loaded', count: 12 },
    { status: 'loading' },
    { status: 'unavailable' },
    null,
];
/** Each layout in the widths its navigation gives it. */
const navigationLayouts = [
    { layout: 'row', title: 'Row', className: 'grid w-56 gap-2' },
    { layout: 'icon', title: 'Icon', className: 'flex flex-wrap gap-2' },
    {
        layout: 'bar',
        title: 'Bar',
        className: 'grid max-w-md grid-cols-4 gap-1',
    },
] as const;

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
                <Group scope='button' title='Variants' row>
                    {variants.map((variant) => (
                        <Button key={variant} variant={variant}>
                            {variant}
                        </Button>
                    ))}
                </Group>
                <Group scope='button' title='Sizes'>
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
                <Group scope='button' title='Icon layouts' row>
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
                <Group scope='button' title='Icon only'>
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
                <Group scope='button' title='Pending' row>
                    {variants.map((variant) => (
                        <Button key={variant} variant={variant} pending>
                            {variant}
                        </Button>
                    ))}
                </Group>
                <Group scope='button' title='Disabled' row>
                    {variants.map((variant) => (
                        <Button key={variant} variant={variant} disabled>
                            {variant}
                        </Button>
                    ))}
                </Group>
                <Group scope='button' title='Wrapping'>
                    {(['sm', 'md', 'lg'] as const).map((size) => (
                        <Row key={size}>
                            <Button variant='outline' size={size}>
                                {`Load more ${size}`}
                            </Button>
                            <Button variant='outline' size={size} wrap>
                                {`Load more ${size}`}
                            </Button>
                            <div className='flex w-60 flex-col items-center gap-3'>
                                <Button variant='outline' size={size} wrap>
                                    {longLabel(size)}
                                </Button>
                                <Button
                                    variant='outline'
                                    size={size}
                                    wrap
                                    pending
                                >
                                    {longLabel(size)}
                                </Button>
                            </div>
                        </Row>
                    ))}
                </Group>
                <Group scope='button' title='As a link' row>
                    <Button href='/demo'>Link to the demo</Button>
                    <Button href='/demo' variant='link'>
                        Link variant
                    </Button>
                    <Button href='/demo' variant='outline' disabled>
                        Disabled link
                    </Button>
                </Group>
            </Component>

            <Component title='Missing image'>
                <Group scope='missing-image' title='On a card'>
                    <div className='flex flex-wrap gap-3 rounded-xl bg-surface p-4'>
                        {(['cover', 'album', 'release', 'artist'] as const).map(
                            (kind) => (
                                <MissingImageSizes key={kind} kind={kind} />
                            ),
                        )}
                    </div>
                </Group>
            </Component>

            <Component title='Failed cover'>
                <Group scope='failed-cover' title='Covers, on the page' row>
                    <FailedCoverExample
                        variant='outline'
                        label='Retry artwork'
                    />
                </Group>
                <Group scope='failed-cover' title='Covers, on a card'>
                    <div className='flex flex-wrap items-start gap-3 rounded-xl bg-surface p-4'>
                        <FailedCoverExample
                            variant='filled'
                            label='Retry artwork'
                        />
                        <FailedCoverExample variant='link' />
                    </div>
                </Group>
            </Component>

            <Component title='Tooltip'>
                <Group scope='tooltip' title='Sides' row>
                    {(['top', 'right', 'bottom', 'left'] as const).map(
                        (side) => (
                            <Tooltip
                                key={side}
                                side={side}
                                content={`Tooltip on the ${side}`}
                            >
                                <Button variant='outline'>{side}</Button>
                            </Tooltip>
                        ),
                    )}
                </Group>
                <Group scope='tooltip' title='In lines' row>
                    <Tooltip
                        wraps
                        content='A long text, such as the whole title of an Album, breaks into lines'
                    >
                        <Button variant='outline'>long</Button>
                    </Tooltip>
                </Group>
                <Group scope='tooltip' title='Also on a press or tap' row>
                    <Tooltip
                        opensOnPress
                        content='Tooltip until a tap elsewhere'
                    >
                        <Button variant='outline'>press</Button>
                    </Tooltip>
                </Group>
            </Component>

            <Component title='Popover panel'>
                <Group
                    scope='popover-panel'
                    title='Fading, or also growing'
                    row
                >
                    <PopoverPanelExample />
                    <PopoverPanelExample grows />
                </Group>
            </Component>

            <Component title='Choice chip'>
                <Group scope='choice-chip' title='With a tick before the text'>
                    <ChoiceChipExample />
                </Group>
                <Group
                    scope='choice-chip'
                    title='Steady, with a tick in the padding'
                >
                    <ChoiceChipExample steady />
                </Group>
                <Group scope='choice-chip' title='Unavailable'>
                    <ChoiceChipExample disabled />
                </Group>
            </Component>

            <Component title='Artist credits'>
                <Group scope='artist-credits' title='On a card'>
                    <div className='album-card w-fit'>
                        <CreditsExample />
                    </div>
                </Group>
                <Group scope='artist-credits' title='Elsewhere'>
                    <CreditsExample />
                </Group>
            </Component>

            <Component title='Brand'>
                <Group scope='brand' title='With and without the name' row>
                    <Brand />
                    <Brand markOnly />
                </Group>
            </Component>

            <Component title='Back link'>
                <Group
                    scope='back-link'
                    title='To a page and to the Library'
                    row
                >
                    <BackLink returnTo='/search?q=RAYE' />
                    <BackLink returnTo={null} />
                </Group>
            </Component>

            <Component title='Filter field'>
                <Group scope='filter-field' title='Empty'>
                    <FilterRowExample initialValue='' />
                </Group>
                <Group scope='filter-field' title='Filled'>
                    <FilterRowExample initialValue='Thriller' />
                </Group>
            </Component>

            <Component title='Format selector'>
                <Group scope='format-selector' title='Segmented'>
                    <FormatSelectorExample look='segmented' />
                </Group>
                <Group scope='format-selector' title='Segmented, too narrow'>
                    <div className='max-w-64'>
                        <FormatSelectorExample look='segmented' />
                    </div>
                </Group>
                <Group
                    scope='format-selector'
                    title='Segmented, in the Library dialog'
                >
                    <div className='release-picker'>
                        <FormatSelectorExample look='segmented' />
                    </div>
                </Group>
                <Group scope='format-selector' title='Pills'>
                    <FormatSelectorExample look='pills' />
                </Group>
            </Component>

            <Component title='Navigation link'>
                {navigationLayouts.map(({ layout, title, className }) => (
                    <Group key={layout} scope='navigation-link' title={title}>
                        {/* Active above inactive, each with every count. */}
                        {[true, false].map((active) => (
                            <div
                                key={String(active)}
                                className={`${className} rounded-[1.25rem] bg-surface p-2`}
                            >
                                {navigationCounts.map((count) => {
                                    const state = count?.status ?? 'uncounted';
                                    return (
                                        <NavigationLink
                                            key={state}
                                            layout={layout}
                                            idPrefix={`gallery-${layout}-${active}-${state}`}
                                            item={{
                                                href: count ? '/' : '/search',
                                                label: count
                                                    ? 'Library'
                                                    : 'Search',
                                                icon: count
                                                    ? 'library'
                                                    : 'search',
                                                active,
                                                count,
                                            }}
                                        />
                                    );
                                })}
                            </div>
                        ))}
                    </Group>
                ))}
            </Component>

            <Component title='Confirmation dialog'>
                <Group
                    scope='confirmation-dialog'
                    title='A removal, a long one and discarded edits'
                    row
                >
                    <ConfirmationDialogExample />
                </Group>
            </Component>

            <Component title='Saved badges'>
                <Group scope='saved-badges' title='States, on a card'>
                    <div className='grid gap-3 rounded-xl border border-border bg-surface p-4'>
                        {(
                            [
                                ['In the Library', true, false],
                                ['On the Wishlist', false, true],
                                ['In both', true, true],
                                ['In neither', false, false],
                                ['With another', true, true, 'Saved-only'],
                            ] as const
                        ).map(([state, inLibrary, onWishlist, other]) => (
                            <Row key={state}>
                                <span className='w-32 text-sm text-muted-foreground'>
                                    {state}
                                </span>
                                <span data-state={state}>
                                    <SavedBadges
                                        inLibrary={inLibrary}
                                        onWishlist={onWishlist}
                                    >
                                        {other && (
                                            <span className='browse-badge'>
                                                {other}
                                            </span>
                                        )}
                                    </SavedBadges>
                                </span>
                            </Row>
                        ))}
                    </div>
                </Group>
            </Component>

            <Component title='Collection action'>
                {(['labelled', 'icon only'] as const).map((layout) => (
                    <Group
                        key={layout}
                        scope='collection-action'
                        title={`States, ${layout}`}
                    >
                        {states.map(({ state, list, ...props }) => (
                            <Row key={state}>
                                <span className='w-32 text-sm text-muted-foreground'>
                                    {state}
                                </span>
                                <CollectionAction
                                    list={list}
                                    name={`${state} ${list} ${layout}`}
                                    iconOnly={layout === 'icon only'}
                                    size='sm'
                                    {...props}
                                />
                                <CollectionAction
                                    list={list}
                                    name={`${state} ${list} ${layout} md`}
                                    iconOnly={layout === 'icon only'}
                                    {...props}
                                />
                            </Row>
                        ))}
                    </Group>
                ))}
                <Group
                    scope='collection-action'
                    title='States, inside an outlined box'
                >
                    <div className='grid gap-3 rounded-xl border border-border bg-surface p-4'>
                        {states.map(({ state, list, ...props }) => (
                            <Row key={state}>
                                <span className='w-32 text-sm text-muted-foreground'>
                                    {state}
                                </span>
                                <CollectionAction
                                    list={list}
                                    name={`${state} ${list} in a box`}
                                    offVariant='filled'
                                    {...props}
                                />
                            </Row>
                        ))}
                    </div>
                </Group>
            </Component>
        </section>
    );
}

function MissingImageSizes({
    kind,
}: {
    kind: NonNullable<ComponentProps<typeof MissingImage>['kind']>;
}) {
    return [32, 80, 160, 240].map((size) => (
        <div key={size} style={{ height: size, width: size }}>
            <MissingImage kind={kind} />
        </div>
    ));
}

function Component({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) {
    const id = `gallery-${title.toLowerCase().replaceAll(' ', '-')}`;
    return (
        <section aria-labelledby={id} className='mt-10'>
            <h2 id={id} className='mb-4'>
                {title}
            </h2>
            <div className='grid gap-6'>{children}</div>
        </section>
    );
}

/** An Artist with a page, then one without, and the year. */
function CreditsExample() {
    return (
        <p className='muted'>
            <ArtistCredits
                credits={[
                    {
                        id: '10000000-0000-4000-8000-000000000001',
                        name: 'Linked Artist',
                        joinPhrase: ' & ',
                    },
                    { id: null, name: 'Unlinked Artist', joinPhrase: '' },
                ]}
                fallback=''
                year='2001'
                ownPath='/'
            />
        </p>
    );
}

function Group({
    scope,
    title,
    row = false,
    children,
}: {
    /** The component the group belongs to, for its heading's id. */
    scope: string;
    title: string;
    /** Puts the children in one wrapping row. */
    row?: boolean;
    children: ReactNode;
}) {
    const id = `gallery-${scope}-${title.toLowerCase().replaceAll(' ', '-')}`;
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
