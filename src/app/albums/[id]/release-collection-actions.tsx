'use client';

import { Menu } from '@base-ui/react/menu';
import { useId } from 'react';
import { CollectionAction } from '@/components/molecules/collection-action';
import { usePhoneLayout } from '@/app/phone-layout';
import { collectionListLabels } from '@/library/release-collection';
import {
    useReleaseCollection,
    type RowRelease,
} from './release-collection-context';

const lists = ['library', 'wishlist'] as const;

/** Why an owned Release's Wishlist action is disabled. */
const ownedWishReason = 'Already in your Library';

/**
 * A Release row's Library and Wishlist actions on wider screens, on for the
 * lists that hold the exact Release. An off action adds the Release; an on
 * action opens the collection dialog, where removing it is a deliberate step,
 * so neither is a toggle and each is named for what it does. An owned Release
 * cannot be wished for. Phone rows offer these actions in the Release menu
 * instead (see `ReleaseCollectionMenuItems`).
 */
export function ReleaseCollectionButtons({ release }: { release: RowRelease }) {
    const collection = useReleaseCollection();
    const phone = usePhoneLayout();
    const state = collection.state(release.id);
    const reasonId = useId();
    if (phone) return null;
    return (
        <span className='release-collection-buttons'>
            {lists.map((list) => {
                const label = collectionListLabels[list];
                const on = state[list];
                const blocked = list === 'wishlist' && !state.canWish;
                const pending =
                    collection.pending?.list === list &&
                    collection.pending.releaseId === release.id;
                return (
                    <CollectionAction
                        key={list}
                        list={list}
                        on={on}
                        size='sm'
                        name={
                            on
                                ? `${list === 'library' ? 'In' : 'On'} ${label}: edit collection…`
                                : `Add to ${label}`
                        }
                        aria-haspopup={on ? 'dialog' : undefined}
                        aria-describedby={blocked ? reasonId : undefined}
                        title={blocked ? ownedWishReason : undefined}
                        pending={pending}
                        disabled={
                            !pending &&
                            (blocked ||
                                !collection.available ||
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
                    />
                );
            })}
            {!state.canWish && (
                <span id={reasonId} className='sr-only'>
                    {ownedWishReason}
                </span>
            )}
        </span>
    );
}

/**
 * The Release menu's Add and Remove items for the Library and Wishlist, on
 * phones only, where the row has no buttons for them (see
 * `ReleaseCollectionButtons`). An owned Release cannot be wished for, and its
 * item says why.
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
    const id = useId();
    if (!phone) return null;
    const state = collection.state(release.id);
    return lists.map((list) => {
        const label = collectionListLabels[list];
        const on = state[list];
        const blocked = list === 'wishlist' && !state.canWish;
        return (
            <Menu.Item
                key={list}
                className='collection-menu-item'
                disabled={
                    blocked ||
                    !collection.available ||
                    release.editionId === null
                }
                aria-labelledby={`${id}-${list}-label`}
                aria-describedby={blocked ? `${id}-${list}-reason` : undefined}
                aria-haspopup={on && list === 'library' ? 'dialog' : undefined}
                onClick={() =>
                    on
                        ? collection.remove(list, release, trigger())
                        : collection.add(list, release)
                }
            >
                <span id={`${id}-${list}-label`}>
                    {on ? `Remove from ${label}` : `Add to ${label}`}
                </span>
                {blocked && (
                    <span
                        id={`${id}-${list}-reason`}
                        className='collection-menu-item-reason'
                    >
                        {ownedWishReason}
                    </span>
                )}
            </Menu.Item>
        );
    });
}
