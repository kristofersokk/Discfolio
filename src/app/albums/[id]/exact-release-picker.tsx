import {
    FormatSelector,
    FormatSelectorPanel,
    formatFilterOptions,
} from '@/components/molecules/format-selector';
import { compareReleases } from '@/library/release-order';
import { ExactReleaseChoice } from './exact-release-choice';
import type { DraftRow } from './library-draft';
import { ReleasePickerSkeleton } from './release-list-skeleton';
import type { Selections } from './selection-requests';
import type { LibraryDialogState } from './use-library-dialog';
import type { LibraryDraft } from './use-library-draft';

const releaseFormats = formatFilterOptions(true);

/** An Edition's exact Releases in the Library dialog, by format. */
export function ExactReleasePicker({
    item,
    index,
    draft,
    saved,
    dialog,
    releaseRevision,
}: {
    /** The Edition's row, and its index in the draft. */
    item: DraftRow;
    index: number;
    draft: LibraryDraft;
    saved: Selections;
    dialog: LibraryDialogState;
    releaseRevision: number;
}) {
    const { releases, dates, loading, error, incomplete, openPickers } =
        dialog.exactReleases;
    return (
        <details
            className='release-picker'
            aria-busy={loading || undefined}
            open={item.exactRelease !== null || undefined}
            onToggle={(event) =>
                dialog.exactReleases.showPicker(index, event.currentTarget.open)
            }
        >
            <summary>Choose exact Releases</summary>
            <p className='sr-only' role='status'>
                {loading ? 'Loading Releases...' : ''}
            </p>
            {error && <p role='alert'>{error} Close and reopen to retry.</p>}
            {!loading && incomplete && (
                <p role='status'>
                    Release discovery is incomplete; more choices may be
                    available.
                </p>
            )}
            <FormatSelector
                className='release-picker-tabs'
                options={releaseFormats}
                value={item.releaseFilter}
                onValueChange={(releaseFilter) =>
                    draft.changeRow(index, () => ({ releaseFilter }))
                }
                label='Release formats'
                look='segmented'
            >
                {(formatSelector) => (
                    <>
                        {formatSelector}
                        <FormatSelectorPanel
                            className='segmented-tabs-panel release-picker-panel'
                            value={item.releaseFilter}
                        >
                            {loading && <ReleasePickerSkeleton />}
                            {releases
                                .filter(
                                    (release) =>
                                        release.editionId === item.editionId,
                                )
                                .filter(
                                    (release) =>
                                        item.releaseFilter === 'all' ||
                                        (item.releaseFilter === 'unknown'
                                            ? release.formats.length === 0
                                            : release.formats.some(
                                                  (format) =>
                                                      format ===
                                                      item.releaseFilter,
                                              )),
                                )
                                .sort(compareReleases)
                                .map((release) => (
                                    <ExactReleaseChoice
                                        key={release.id}
                                        release={release}
                                        date={dates.get(release.id)}
                                        item={item}
                                        index={index}
                                        draft={draft}
                                        saved={saved}
                                        showArtwork={
                                            openPickers[index] ??
                                            item.exactRelease !== null
                                        }
                                        releaseRevision={releaseRevision}
                                        choiceRef={
                                            release.id === item.exactRelease
                                                ? dialog.exactReleaseChoice
                                                : undefined
                                        }
                                        onNavigate={dialog.leave}
                                    />
                                ))}
                        </FormatSelectorPanel>
                    </>
                )}
            </FormatSelector>
        </details>
    );
}
