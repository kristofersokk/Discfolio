import type { RefObject } from 'react';
import { releaseBadge } from '@/library/release-groups';
import { formatLabels, type CatalogRelease } from '@/library/schemas';
import { toggled, type DraftRow } from './library-draft';
import { ReleaseElsewhereStrip } from './moved-release';
import { ReleaseArtwork } from './release-artwork';
import { useReleaseCollection } from './release-collection-context';
import {
    ReleaseDetailChips,
    ReleaseDetailsLine,
    ReleaseDisambiguation,
} from './release-detail-chips';
import type { Selections } from './selection-requests';
import type { LibraryDraft } from './use-library-draft';

/**
 * One exact Release in the Library dialog, which adds or removes its Copy, and
 * its wish when both are saved.
 */
export function ExactReleaseChoice({
    release,
    date,
    item,
    index,
    draft,
    saved,
    showArtwork,
    releaseRevision,
    choiceRef,
    onNavigate,
}: {
    release: CatalogRelease;
    /** The date the Release shows (see `releaseDateLabels`). */
    date: string | undefined;
    /** The draft row of the Release's Edition, and its index in the draft. */
    item: DraftRow;
    index: number;
    draft: LibraryDraft;
    saved: Selections;
    showArtwork: boolean;
    releaseRevision: number;
    choiceRef: RefObject<HTMLInputElement | null> | undefined;
    /** Called when a link is followed; the event can prevent it. */
    onNavigate: (event: { preventDefault: () => void }, href: string) => void;
}) {
    const collection = useReleaseCollection();
    const pick = `release-pick-${index}-${release.id}`;
    const inLibrary = saved.libraryReleaseIds.includes(release.id);
    const removed = draft.removedReleaseIds.includes(release.id);
    const chosen = item.releaseIds.includes(release.id);
    /** Why the Release cannot be chosen, or null: another Album holds it. */
    const blocked = collection.state(release.id).blocked.library;
    const copyCount =
        saved.libraryReleaseCopyCounts.find(
            (entry) => entry.releaseId === release.id,
        )?.count ?? 0;
    return (
        <div>
            <div className='release-pick'>
                {showArtwork ? (
                    <ReleaseArtwork
                        retryVariant='filled'
                        releaseId={release.id}
                        title={release.title}
                        revision={releaseRevision}
                    />
                ) : (
                    <div />
                )}
                <div className='release-pick-text'>
                    <h3 id={`${pick}-title`}>{release.title}</h3>
                    <ReleaseDisambiguation
                        disambiguation={releaseBadge(release, {
                            name: item.name,
                        })}
                    />
                    <p className='release-pick-status' id={`${pick}-note`}>
                        {inLibrary && <span>Already saved</span>}

                        {copyCount > 1 && <span>{copyCount} Copies saved</span>}
                    </p>
                    <ReleaseDetailsLine
                        release={release}
                        date={date}
                        id={`${pick}-details`}
                    />
                    <span className='sr-only' id={`${pick}-formats`}>
                        {release.formats.length > 0
                            ? `${release.formats.length > 1 ? 'Formats' : 'Format'}: ${release.formats
                                  .map((format) => formatLabels[format])
                                  .join(', ')}`
                            : 'Unknown format'}
                    </span>
                </div>
                <input
                    aria-labelledby={`${pick}-title ${pick}-formats ${pick}-note ${pick}-details`}
                    type='checkbox'
                    id={`${pick}-choice`}
                    disabled={blocked !== null && !chosen}
                    ref={choiceRef}
                    checked={chosen || (inLibrary && !removed)}
                    onChange={(event) => {
                        const checked = event.target.checked;
                        if (inLibrary) {
                            draft.keepRelease(release.id, checked);
                            return;
                        }
                        draft.changeRow(index, (row) => ({
                            releaseIds: toggled(
                                row.releaseIds,
                                release.id,
                                checked,
                            ),
                            removeWishReleaseIds: checked
                                ? row.removeWishReleaseIds
                                : toggled(
                                      row.removeWishReleaseIds,
                                      release.id,
                                      false,
                                  ),
                        }));
                    }}
                />
                <ReleaseDetailChips release={release} hideUnknown />
                <div className='release-pick-elsewhere'>
                    <ReleaseElsewhereStrip
                        release={release}
                        buttonVariant='filled'
                        focusAfterMove={() => {
                            const choice = document.getElementById(
                                `${pick}-choice`,
                            );
                            return choice?.matches(':disabled')
                                ? choice
                                      .closest('details')
                                      ?.querySelector('summary')
                                : choice;
                        }}
                        onNavigate={onNavigate}
                    />
                </div>
            </div>
            {saved.wishlistReleaseIds.includes(release.id) &&
                !removed &&
                inLibrary && (
                    <label>
                        <input
                            type='checkbox'
                            checked={item.removeWishReleaseIds.includes(
                                release.id,
                            )}
                            onChange={(event) => {
                                const checked = event.target.checked;
                                draft.changeRow(index, (row) => ({
                                    removeWishReleaseIds: toggled(
                                        row.removeWishReleaseIds,
                                        release.id,
                                        checked,
                                    ),
                                }));
                            }}
                        />{' '}
                        Remove {release.title} from Wishlist
                    </label>
                )}
        </div>
    );
}
