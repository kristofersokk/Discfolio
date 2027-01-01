import type { ReactNode } from 'react';
import {
    formatLabels,
    ownedFormats,
    type EditionSelection,
} from '@/library/schemas';
import { EditionFormatLine } from './edition-labels';
import { toggled, type DraftRow } from './library-draft';
import type { LibraryDraft } from './use-library-draft';

/**
 * An Edition in the Library dialog: its switch and, while that is on, its
 * formats. `children` are its exact Releases.
 */
export function EditionChoices({
    item,
    index,
    edition,
    draft,
    disabled,
    describedBy,
    children,
}: {
    /** The Edition's row, and its index in the draft. */
    item: DraftRow;
    index: number;
    /** The Edition as it is saved; undefined while none is stored. */
    edition: EditionSelection | undefined;
    draft: LibraryDraft;
    disabled: boolean;
    describedBy: string | undefined;
    children: ReactNode;
}) {
    return (
        <fieldset disabled={disabled} aria-describedby={describedBy}>
            <legend>
                <label className='edition-switch'>
                    <span>{item.name}</span>
                    <input
                        type='checkbox'
                        role='switch'
                        checked={item.selected}
                        onChange={(event) =>
                            draft.changeRow(index, () => ({
                                selected: event.target.checked,
                            }))
                        }
                    />
                </label>
            </legend>
            <div className='sr-only'>
                <EditionFormatLine formats={edition?.formats ?? []} />
            </div>
            {(edition?.libraryCopyCount ?? 0) > 1 && (
                <p>
                    Multiple unspecified-release Copies are saved for this
                    Edition.
                </p>
            )}
            {(item.selected || item.exactRelease !== null) && (
                <>
                    {item.selected && (
                        <>
                            {item.formats.length > 0 &&
                                edition?.wishlistFormats != null && (
                                    <label>
                                        <input
                                            type='checkbox'
                                            checked={item.removeWish}
                                            onChange={(event) =>
                                                draft.changeRow(index, () => ({
                                                    removeWish:
                                                        event.target.checked,
                                                }))
                                            }
                                        />{' '}
                                        Remove {item.name} from Wishlist
                                    </label>
                                )}
                            <p className='sr-only'>
                                Unspecified Release: choose at least one owned
                                format, or choose exact Releases below.
                            </p>
                            <div className='format-options'>
                                {ownedFormats.map((format) => (
                                    <label key={format}>
                                        <input
                                            type='checkbox'
                                            checked={item.formats.includes(
                                                format,
                                            )}
                                            onChange={(event) =>
                                                draft.changeRow(
                                                    index,
                                                    (row) => ({
                                                        formats: toggled(
                                                            row.formats,
                                                            format,
                                                            event.target
                                                                .checked,
                                                        ),
                                                    }),
                                                )
                                            }
                                        />{' '}
                                        {formatLabels[format]}
                                    </label>
                                ))}
                            </div>
                        </>
                    )}
                    {children}
                    {item.selected && item.releaseIds.length > 0 && (
                        <label>
                            <input
                                type='checkbox'
                                checked={item.includeUnspecified}
                                onChange={(event) =>
                                    draft.changeRow(index, () => ({
                                        includeUnspecified:
                                            event.target.checked,
                                    }))
                                }
                            />{' '}
                            Also add an unspecified Release
                        </label>
                    )}
                </>
            )}
        </fieldset>
    );
}
