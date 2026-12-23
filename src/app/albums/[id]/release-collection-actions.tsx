'use client';

import { Menu } from '@base-ui/react/menu';
import { Button } from '@/components/ui/button';
import { LibraryIcon, WishlistIcon } from '@/app/collection-icons';
import { usePhoneLayout } from '@/app/phone-layout';
import type { CatalogRelease } from '@/library/schemas';
import { useReleaseCollection } from './release-collection-context';

type RowRelease = Pick<CatalogRelease, 'id' | 'title' | 'editionId'>;

const lists = [
    { list: 'library', label: 'Library', Icon: LibraryIcon },
    { list: 'wishlist', label: 'Wishlist', Icon: WishlistIcon },
] as const;

/**
 * A Release row's Library and Wishlist buttons, pressed for the lists that
 * hold the exact Release. An off button adds the Release; an on button opens
 * the collection dialog, where removing it is a deliberate step. Hidden on
 * phones, where the Release menu has these actions.
 */
export function ReleaseCollectionButtons({ release }: { release: RowRelease }) {
    const collection = useReleaseCollection();
    const state = collection.state(release.id);
    return (
        <span className='release-collection-buttons'>
            {lists.map(({ list, label, Icon }) => {
                const on = state[list];
                const pending =
                    collection.pending?.list === list &&
                    collection.pending.releaseId === release.id;
                return (
                    <Button
                        key={list}
                        variant='secondary'
                        size='sm'
                        className={`release-collection-button release-collection-${list}`}
                        aria-pressed={on}
                        aria-haspopup={on ? 'dialog' : undefined}
                        pending={pending}
                        disabled={
                            !pending &&
                            (!collection.available ||
                                release.editionId === null)
                        }
                        onClick={(event) =>
                            on
                                ? collection.edit(
                                      list,
                                      release,
                                      event.currentTarget,
                                  )
                                : collection.add(list, release)
                        }
                    >
                        <Icon
                            {...(list === 'wishlist' ? { filled: on } : {})}
                        />
                        <span className='release-collection-label'>
                            {label}
                        </span>
                    </Button>
                );
            })}
        </span>
    );
}

/**
 * Display-only marks beside a Release's title on phones, for the lists that
 * hold it, each with its text for screen readers.
 */
export function ReleaseCollectionMarks({ release }: { release: RowRelease }) {
    const state = useReleaseCollection().state(release.id);
    if (!state.library && !state.wishlist) return null;
    return (
        <span className='release-collection-marks'>
            {state.library && (
                <span className='release-collection-mark release-collection-library'>
                    <LibraryIcon />
                    <span className='sr-only'>In Library</span>
                </span>
            )}
            {state.wishlist && (
                <span className='release-collection-mark release-collection-wishlist'>
                    <WishlistIcon filled />
                    <span className='sr-only'>In Wishlist</span>
                </span>
            )}
        </span>
    );
}

/**
 * The Release menu's Add and Remove items for the Library and Wishlist, on
 * phones only, where the row has no buttons for them.
 */
export function ReleaseCollectionMenuItems({
    release,
    trigger,
}: {
    release: RowRelease;
    trigger: () => HTMLElement | null;
}) {
    const collection = useReleaseCollection();
    const phone = usePhoneLayout();
    if (!phone) return null;
    const state = collection.state(release.id);
    return lists.map(({ list, label }) => {
        const on = state[list];
        return (
            <Menu.Item
                key={list}
                className='collection-menu-item'
                disabled={!collection.available || release.editionId === null}
                aria-haspopup={on && list === 'library' ? 'dialog' : undefined}
                onClick={() =>
                    on
                        ? collection.remove(list, release, trigger())
                        : collection.add(list, release)
                }
            >
                {on ? `Remove from ${label}` : `Add to ${label}`}
            </Menu.Item>
        );
    });
}
