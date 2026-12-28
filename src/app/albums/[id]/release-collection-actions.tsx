'use client';

import { useId } from 'react';
import { CollectionAction } from '@/components/molecules/collection-action';
import { collectionListLabels } from '@/library/release-collection';
import {
    useReleaseCollection,
    type RowRelease,
} from './release-collection-context';

const lists = ['library', 'wishlist'] as const;

/**
 * A Release row's Library and Wishlist actions, on for the lists that hold the
 * exact Release. An off action adds the Release; an on
 * action opens the collection dialog, where removing it is a deliberate step,
 * so neither is a toggle and each is named for what it does. An owned Release
 * cannot be wished for, and one that another Album holds cannot be added (see
 * `releaseCollectionState`).
 *
 * A row has them twice, and the stylesheet shows one by the row's own width:
 * with text before the Release menu, and in narrow rows as icons after it.
 * That way the keyboard order is the order seen in both.
 */
export function ReleaseCollectionButtons({
    release,
    iconOnly = false,
}: {
    release: RowRelease;
    iconOnly?: boolean;
}) {
    const collection = useReleaseCollection();
    const state = collection.state(release.id);
    const reasonId = useId();
    return (
        <span
            className={
                iconOnly
                    ? 'release-collection-icons'
                    : 'release-collection-buttons'
            }
        >
            {lists.map((list) => {
                const label = collectionListLabels[list];
                const on = state[list];
                const blocked = state.blocked[list];
                const name = on
                    ? `${list === 'library' ? 'In' : 'On'} ${label}: edit collection…`
                    : `Add to ${label}`;
                const pending =
                    collection.pending?.list === list &&
                    collection.pending.releaseId === release.id;
                return (
                    <CollectionAction
                        key={list}
                        list={list}
                        on={on}
                        size='sm'
                        iconOnly={iconOnly}
                        name={name}
                        aria-haspopup={on ? 'dialog' : undefined}
                        aria-describedby={
                            blocked ? `${reasonId}-${list}` : undefined
                        }
                        title={blocked ?? (iconOnly ? name : undefined)}
                        pending={pending}
                        disabled={
                            !pending &&
                            (blocked !== null ||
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
            {lists.map(
                (list) =>
                    state.blocked[list] && (
                        <span
                            key={list}
                            id={`${reasonId}-${list}`}
                            className='sr-only'
                        >
                            {state.blocked[list]}
                        </span>
                    ),
            )}
        </span>
    );
}
