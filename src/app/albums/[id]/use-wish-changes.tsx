import { useEffect, useRef, useState } from 'react';
import type { Album } from '@/catalog/musicbrainz-albums';
import { outdatedCode } from '@/app/library-response';
import { readableMessage } from '@/app/readable-error';
import { notifyError, useToasts } from '@/app/toasts';
import type { OwnedFormat, WishTarget } from '@/library/schemas';
import { anyEditionLabel } from '@/library/wishes';
import { FulfilledWishes } from './fulfilled-wishes';
import {
    albumDetails,
    readFulfilledWishRemoval,
    readSelections,
    sendWish,
    type Fulfilled,
} from './selection-requests';
import type { OutdatedNotice } from './use-outdated-notice';
import type { SavedSelections, ShowOwn } from './use-saved-selections';

const wishNames = new Intl.ListFormat('en-GB');

/**
 * Saves and removes the wishes of the Album's and Editions' hearts, and offers
 * to remove the wishes that new Copies fulfil.
 */
export function useWishChanges({
    album,
    selections,
    outdated,
    showOwn,
}: {
    album: Album;
    selections: SavedSelections;
    outdated: OutdatedNotice;
    showOwn: ShowOwn;
}) {
    const notify = useToasts();
    const { inTurn } = selections;
    // Several hearts can wait for each other.
    const [savingCount, setSavingCount] = useState(0);
    // Withdraws the offers to remove fulfilled wishes that are still shown.
    const offers = useRef(new Set<() => void>());

    // Another page would not show what an offer's button changes here.
    useEffect(() => {
        const shown = offers.current;
        return () => {
            for (const withdraw of shown) withdraw();
        };
    }, []);

    /**
     * Saves the wish of an Album's or Edition's heart, or removes it when
     * `formats` is null, and resolves to why that failed, or to null. When the
     * Edition is no longer what the page shows, the current Editions are shown
     * with the reason above them, and the popover closes too.
     */
    async function changeWish(
        target: WishTarget,
        label: string,
        formats: OwnedFormat[] | null,
    ): Promise<string | null> {
        setSavingCount((count) => count + 1);
        outdated.clear();
        return inTurn(async () => {
            try {
                const response = await (formats
                    ? sendWish(album.id, 'PUT', {
                          target,
                          formats,
                          album: albumDetails(album),
                      })
                    : sendWish(album.id, 'DELETE', { target }));
                const code = await outdatedCode(response);
                if (code) {
                    const { current, message } =
                        await outdated.showWhatChanged(code);
                    // Without them, the popover stays to try again.
                    return current ? null : message;
                }
                selections.show(await readSelections(response));
                notify(
                    formats
                        ? `${label} saved on Wishlist.`
                        : `${label} removed from Wishlist.`,
                );
                return null;
            } catch (caught) {
                return notifyError(
                    notify,
                    caught,
                    `${label} could not be ${formats ? 'saved on' : 'removed from'} Wishlist. Please retry.`,
                );
            } finally {
                setSavingCount((count) => count - 1);
            }
        });
    }

    /** Says that a change is saved, and offers to remove the wishes it fulfils. */
    function notifySaved(message: string, fulfilled: Fulfilled | null) {
        if (!fulfilled) {
            notify(message);
            return;
        }
        offers.current.add(
            notify(message, 'success', {
                details: <FulfilledWishes wishes={fulfilled.wishes} />,
                action: 'Remove from Wishlist',
                run: () => removeFulfilledWishes(fulfilled),
            }),
        );
    }

    /**
     * Removes the wishes that the new Copies still fulfil, and resolves to why
     * that failed, or to null. A wish that was changed since stays.
     */
    async function removeFulfilledWishes({
        copyIds,
        wishes,
    }: Fulfilled): Promise<string | null> {
        setSavingCount((count) => count + 1);
        outdated.clear();
        return inTurn(async () => {
            try {
                const data = await readFulfilledWishRemoval(
                    await sendWish(album.id, 'DELETE', {
                        fulfilled: {
                            copyIds,
                            wishIds: wishes.map(({ id }) => id),
                        },
                    }),
                );
                showOwn(data, ({ id }) =>
                    wishes.some((wish) => wish.id === id),
                );
                const names = (kept: boolean) =>
                    wishes
                        .filter(
                            ({ id }) => data.keptWishIds.includes(id) === kept,
                        )
                        .map(
                            ({ editionName }) =>
                                editionName ??
                                `${anyEditionLabel} of ${album.title}`,
                        );
                const removed = names(false);
                const kept = names(true);
                if (removed.length)
                    notify(
                        `${wishNames.format(removed)} removed from Wishlist.`,
                    );
                if (kept.length)
                    notify(
                        `${wishNames.format(kept)} kept on Wishlist, as no new Copy fulfils ${kept.length === 1 ? 'it' : 'them'} now.`,
                    );
                return null;
            } catch (caught) {
                // Without an answer, they may be removed all the same.
                return readableMessage(
                    caught,
                    'Removal from Wishlist failed. Please retry.',
                );
            } finally {
                setSavingCount((count) => count - 1);
            }
        });
    }

    return { saving: savingCount > 0, changeWish, notifySaved };
}
