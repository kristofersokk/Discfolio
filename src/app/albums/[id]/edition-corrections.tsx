'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Radio } from '@base-ui/react/radio';
import {
    createContext,
    useCallback,
    useContext,
    useId,
    useMemo,
    useState,
} from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
    editionsResponseSchema,
    formatLabels,
    type Edition,
} from '@/library/schemas';
import { readLibraryResponse } from '@/app/library-response';
import { useToasts } from '@/app/toasts';

type Corrections = {
    editions: Edition[];
    /** Moves a Release to an Edition, or undoes its move with null. */
    move: (releaseId: string, editionId: string | null) => Promise<void>;
    /** Renames an Edition, or undoes its rename with null. */
    rename: (editionId: string, name: string | null) => Promise<void>;
};

const CorrectionsContext = createContext<Corrections | null>(null);

export function useCorrections(): Corrections {
    const corrections = useContext(CorrectionsContext);
    if (!corrections)
        throw new Error('useCorrections requires EditionCorrections.');
    return corrections;
}

/**
 * Sends the Album page's Edition corrections (ADR 0002) and hands the
 * Editions they produce to `onEditions`. Failures are thrown, so each
 * control shows them beside itself.
 */
export function EditionCorrections({
    albumId,
    editions,
    onEditions,
    children,
}: {
    albumId: string;
    editions: Edition[];
    onEditions: (editions: Edition[]) => void;
    children: ReactNode;
}) {
    const notify = useToasts();
    const send = useCallback(
        async (url: string, body: object | null, what: string) => {
            const response = await fetch(url, {
                method: body ? 'PUT' : 'DELETE',
                ...(body
                    ? {
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify(body),
                      }
                    : {}),
            });
            const result = editionsResponseSchema.parse(
                await readLibraryResponse(response, what),
            );
            onEditions(result.editions);
            return result.editions;
        },
        [onEditions],
    );
    const album = `/api/albums/${encodeURIComponent(albumId)}`;
    const move = useCallback(
        async (releaseId: string, editionId: string | null) => {
            const updated = await send(
                `${album}/releases/${encodeURIComponent(releaseId)}/edition`,
                editionId ? { editionId } : null,
                'Release move',
            );
            const edition = updated.find((item) =>
                item.releaseIds.includes(releaseId),
            );
            notify(
                editionId
                    ? `Release moved to ${edition?.name ?? 'the Edition'}.`
                    : `Move undone; the Release is back in ${edition?.name ?? 'its derived Edition'}.`,
            );
        },
        [album, notify, send],
    );
    const rename = useCallback(
        async (editionId: string, name: string | null) => {
            const updated = await send(
                `${album}/editions/${encodeURIComponent(editionId)}`,
                name === null ? null : { name },
                'Edition rename',
            );
            const edition = updated.find((item) => item.id === editionId);
            notify(
                name === null
                    ? `Rename undone; the Edition is ${edition?.name ?? 'named as derived'} again.`
                    : `Edition renamed to ${edition?.name ?? name}.`,
            );
        },
        [album, notify, send],
    );
    const value = useMemo(
        () => ({ editions, move, rename }),
        [editions, move, rename],
    );
    return (
        <CorrectionsContext.Provider value={value}>
            {children}
        </CorrectionsContext.Provider>
    );
}

function errorMessage(caught: unknown, fallback: string): string {
    return caught instanceof Error ? caught.message : fallback;
}

function formatsText(edition: Edition): string {
    return edition.formats.length
        ? edition.formats.map((format) => formatLabels[format]).join(' · ')
        : 'No Releases';
}

/** The Edition a Release is in, and the Editions it can move to. */
function releaseEditions(editions: Edition[], releaseId: string) {
    const current = editions.find((edition) =>
        edition.releaseIds.includes(releaseId),
    );
    return {
        current,
        moved: current?.movedReleaseIds.includes(releaseId) ?? false,
    };
}

/**
 * The Release menu's items to move the Release and to undo its move. A
 * failed undo goes to `onError`, so the card can show it beside itself.
 */
export function ReleaseMoveMenuItems({
    releaseId,
    title,
    onOpenDialog,
    onError,
}: {
    releaseId: string;
    title: string;
    onOpenDialog: () => void;
    onError: (message: string) => void;
}) {
    const { editions, move } = useCorrections();
    const { current, moved } = releaseEditions(editions, releaseId);
    if (editions.length < 2 && !moved) return null;
    return (
        <>
            <Menu.Item
                className='collection-menu-item'
                aria-haspopup='dialog'
                onClick={onOpenDialog}
            >
                Move to another Edition…
            </Menu.Item>
            {moved && (
                <Menu.Item
                    className='collection-menu-item'
                    onClick={() => {
                        onError('');
                        void move(releaseId, null).catch((caught: unknown) =>
                            onError(
                                errorMessage(
                                    caught,
                                    `The move of ${title} could not be undone. Please retry.`,
                                ),
                            ),
                        );
                    }}
                >
                    Undo move to {current?.name}
                </Menu.Item>
            )}
        </>
    );
}

/** A dialog that picks the Edition a Release moves to. */
export function MoveReleaseDialog({
    releaseId,
    title,
    open,
    onOpenChange,
    finalFocus,
}: {
    releaseId: string;
    title: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    finalFocus: () => HTMLElement | null;
}) {
    const { editions, move } = useCorrections();
    const { current } = releaseEditions(editions, releaseId);
    const [target, setTarget] = useState<string>(current?.id ?? '');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const errorId = useId();
    const labelId = useId();
    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!target || target === current?.id) {
            setError('Choose another Edition.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            await move(releaseId, target);
            onOpenChange(false);
        } catch (caught) {
            setError(errorMessage(caught, 'The Release could not be moved.'));
        } finally {
            setBusy(false);
        }
    }
    return (
        <Dialog.Root
            open={open}
            onOpenChange={(next) => {
                if (next) {
                    setTarget(current?.id ?? '');
                    setError('');
                }
                onOpenChange(next);
            }}
        >
            <Dialog.Portal>
                <Dialog.Backdrop className='format-dialog-backdrop' />
                <Dialog.Popup className='format-dialog' finalFocus={finalFocus}>
                    <Dialog.Title>Move {title}</Dialog.Title>
                    <Dialog.Description className='muted'>
                        Choose the Edition this Release belongs to. The move is
                        kept when the catalog is refreshed, and you can undo it
                        from the Release&apos;s menu.
                    </Dialog.Description>
                    <form onSubmit={(event) => void submit(event)}>
                        <p id={labelId} className='mt-4 mb-2 font-semibold'>
                            Edition
                        </p>
                        <RadioGroup
                            aria-labelledby={labelId}
                            aria-describedby={error ? errorId : undefined}
                            className='flex flex-col gap-1'
                            value={target}
                            onValueChange={(value) =>
                                setTarget(
                                    typeof value === 'string' ? value : '',
                                )
                            }
                        >
                            {editions.map((edition) => (
                                <label
                                    key={edition.id}
                                    className='flex cursor-pointer items-start gap-3 rounded-md px-3 py-2.5 hover:bg-foreground/5 has-[[data-checked]]:bg-brand/15'
                                >
                                    <Radio.Root
                                        value={edition.id}
                                        className='mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-input data-[checked]:border-brand'
                                    >
                                        <Radio.Indicator className='size-2.5 rounded-full bg-brand' />
                                    </Radio.Root>
                                    <span className='flex flex-col'>
                                        <span>
                                            {edition.name}
                                            {edition.id === current?.id && (
                                                <span className='muted'>
                                                    {' '}
                                                    (current)
                                                </span>
                                            )}
                                        </span>
                                        <span className='muted text-sm'>
                                            {formatsText(edition)}
                                        </span>
                                    </span>
                                </label>
                            ))}
                        </RadioGroup>
                        {error && (
                            <p id={errorId} className='mt-2' role='alert'>
                                {error}
                            </p>
                        )}
                        <div className='dialog-actions'>
                            <button
                                type='submit'
                                className='button'
                                disabled={busy}
                            >
                                {busy ? 'Moving...' : 'Move Release'}
                            </button>
                            <Dialog.Close
                                className='button secondary-button'
                                disabled={busy}
                            >
                                Cancel
                            </Dialog.Close>
                        </div>
                    </form>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}

/**
 * The Edition menu's items to rename the Edition and to restore its
 * derived name. A failed restore goes to `onError`.
 */
export function EditionRenameMenuItems({
    edition,
    onOpenDialog,
    onError,
}: {
    edition: Edition;
    onOpenDialog: () => void;
    onError: (message: string) => void;
}) {
    const { rename } = useCorrections();
    const renamed = edition.name !== edition.derivedName;
    return (
        <>
            <Menu.Item
                className='collection-menu-item'
                aria-haspopup='dialog'
                onClick={onOpenDialog}
            >
                Rename Edition…
            </Menu.Item>
            {renamed && (
                <Menu.Item
                    className='collection-menu-item'
                    onClick={() => {
                        onError('');
                        void rename(edition.id, null).catch((caught: unknown) =>
                            onError(
                                errorMessage(
                                    caught,
                                    `The rename of ${edition.name} could not be undone. Please retry.`,
                                ),
                            ),
                        );
                    }}
                >
                    Restore derived name ({edition.derivedName})
                </Menu.Item>
            )}
        </>
    );
}

/**
 * A dialog with the Edition's new name. A refused name, such as one
 * another Edition shows, stays in the field with the reason below it.
 */
export function RenameEditionDialog({
    edition,
    open,
    onOpenChange,
    finalFocus,
}: {
    edition: Edition;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    finalFocus: () => HTMLElement | null;
}) {
    const { rename } = useCorrections();
    const [name, setName] = useState(edition.name);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const inputId = useId();
    const errorId = useId();
    const hintId = useId();
    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!name.trim()) {
            setError('Enter a name for the Edition.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            await rename(edition.id, name);
            onOpenChange(false);
        } catch (caught) {
            setError(errorMessage(caught, 'The Edition could not be renamed.'));
        } finally {
            setBusy(false);
        }
    }
    return (
        <Dialog.Root
            open={open}
            onOpenChange={(next) => {
                if (next) {
                    setName(edition.name);
                    setError('');
                }
                onOpenChange(next);
            }}
        >
            <Dialog.Portal>
                <Dialog.Backdrop className='format-dialog-backdrop' />
                <Dialog.Popup className='format-dialog' finalFocus={finalFocus}>
                    <Dialog.Title>Rename {edition.name}</Dialog.Title>
                    <form onSubmit={(event) => void submit(event)}>
                        <label
                            htmlFor={inputId}
                            className='mt-4 block font-semibold'
                        >
                            Edition name
                        </label>
                        <input
                            id={inputId}
                            className='dialog-text-input mt-1'
                            value={name}
                            maxLength={100}
                            aria-invalid={error ? true : undefined}
                            aria-describedby={`${hintId}${error ? ` ${errorId}` : ''}`}
                            onChange={(event) => setName(event.target.value)}
                        />
                        <p id={hintId} className='muted mt-1 text-sm'>
                            Derived name: {edition.derivedName}. Your name is
                            kept when the catalog is refreshed.
                        </p>
                        {error && (
                            <p id={errorId} className='mt-2' role='alert'>
                                {error}
                            </p>
                        )}
                        <div className='dialog-actions'>
                            <button
                                type='submit'
                                className='button'
                                disabled={busy}
                            >
                                {busy ? 'Saving...' : 'Save name'}
                            </button>
                            <Dialog.Close
                                className='button secondary-button'
                                disabled={busy}
                            >
                                Cancel
                            </Dialog.Close>
                        </div>
                    </form>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
