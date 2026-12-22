'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Radio } from '@base-ui/react/radio';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useId,
    useMemo,
    useRef,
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
    /** Makes a collector-made Edition with the name and moves the Release in. */
    makeEdition: (releaseId: string, name: string) => Promise<void>;
    /** Renames an Edition, or undoes its rename with null. */
    rename: (editionId: string, name: string | null) => Promise<void>;
    /** Deletes a collector-made Edition that nothing uses. */
    deleteEdition: (editionId: string) => Promise<void>;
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
        async (
            url: string,
            method: 'POST' | 'PUT' | 'DELETE',
            body: object | null,
            what: string,
        ) => {
            const response = await fetch(url, {
                method,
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
                editionId ? 'PUT' : 'DELETE',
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
    const makeEdition = useCallback(
        async (releaseId: string, name: string) => {
            const updated = await send(
                `${album}/editions`,
                'POST',
                { releaseId, name },
                'New Edition',
            );
            const edition = updated.find((item) =>
                item.releaseIds.includes(releaseId),
            );
            notify(
                `${edition?.name ?? 'The Edition'} made; the Release is in it.`,
            );
        },
        [album, notify, send],
    );
    const rename = useCallback(
        async (editionId: string, name: string | null) => {
            const updated = await send(
                `${album}/editions/${encodeURIComponent(editionId)}/name`,
                name === null ? 'DELETE' : 'PUT',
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
    const deleteEdition = useCallback(
        async (editionId: string) => {
            const name =
                editions.find((item) => item.id === editionId)?.name ??
                'The Edition';
            await send(
                `${album}/editions/${encodeURIComponent(editionId)}`,
                'DELETE',
                null,
                'Edition delete',
            );
            notify(`${name} deleted.`);
        },
        [album, editions, notify, send],
    );
    const value = useMemo(
        () => ({ editions, move, makeEdition, rename, deleteEdition }),
        [editions, move, makeEdition, rename, deleteEdition],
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
    return (
        <>
            <Menu.Item
                className='collection-menu-item'
                aria-haspopup='dialog'
                aria-label={`Move ${title} to another Edition`}
                onClick={onOpenDialog}
            >
                Move to Edition…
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
                    aria-label={`Undo move of ${title} to ${current?.name ?? 'this Edition'}`}
                >
                    Undo move
                </Menu.Item>
            )}
        </>
    );
}

/** The radio value of the "New Edition…" option. */
const newOption = 'new-edition';

const radioRow =
    'flex cursor-pointer items-start gap-3 rounded-md px-3 py-2.5 hover:bg-foreground/5';
const radioClass =
    'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-input data-[checked]:border-brand';

/**
 * A dialog that picks the Edition a Release moves to. Its last option,
 * "New Edition…", shows a name field inside its row, and moving makes a
 * collector-made Edition with that name.
 */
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
    const { editions, move, makeEdition } = useCorrections();
    const { current } = releaseEditions(editions, releaseId);
    const [target, setTarget] = useState<string>(current?.id ?? '');
    const [newName, setNewName] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const nameInput = useRef<HTMLInputElement>(null);
    const errorId = useId();
    const labelId = useId();
    const nameId = useId();
    const creating = target === newOption;
    // Choosing "New Edition…" by click or Space moves focus to its name
    // field; arrowing through the options, which also selects, does not, so
    // a keyboard user can still arrow back.
    const focusName = useRef(false);
    // Whether the last choice came from an arrow key, which selects too.
    const arrowed = useRef(false);
    useEffect(() => {
        if (creating && focusName.current) nameInput.current?.focus();
        focusName.current = false;
    }, [creating]);
    async function submit(event: FormEvent) {
        event.preventDefault();
        if (creating && !newName.trim()) {
            setError('Enter a name for the new Edition.');
            nameInput.current?.focus();
            return;
        }
        if (!creating && (!target || target === current?.id)) {
            setError('Choose another Edition.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            if (creating) await makeEdition(releaseId, newName);
            else await move(releaseId, target);
            onOpenChange(false);
        } catch (caught) {
            setError(errorMessage(caught, 'The Release could not be moved.'));
            if (creating) nameInput.current?.focus();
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
                    setNewName('');
                    setError('');
                }
                onOpenChange(next);
            }}
        >
            <Dialog.Portal>
                <Dialog.Backdrop className='format-dialog-backdrop' />
                <Dialog.Popup
                    className='format-dialog compact-dialog'
                    finalFocus={finalFocus}
                >
                    <Dialog.Title>Move {title}</Dialog.Title>
                    <Dialog.Description className='muted'>
                        Choose the Edition this Release belongs to, or make a
                        new one. The move is kept when the catalog is refreshed,
                        and you can undo it from the Release&apos;s menu.
                    </Dialog.Description>
                    <form onSubmit={(event) => void submit(event)}>
                        <fieldset className='dialog-group'>
                            <legend
                                id={labelId}
                                className='dialog-group-heading'
                            >
                                Edition
                            </legend>
                            <RadioGroup
                                aria-labelledby={labelId}
                                aria-describedby={
                                    error && !creating ? errorId : undefined
                                }
                                className='dialog-group-body flex flex-col gap-0.5'
                                value={target}
                                onKeyDownCapture={(event) => {
                                    arrowed.current =
                                        event.key.startsWith('Arrow');
                                }}
                                onPointerDownCapture={() => {
                                    arrowed.current = false;
                                }}
                                onValueChange={(value) => {
                                    setTarget(
                                        typeof value === 'string' ? value : '',
                                    );
                                    setError('');
                                    focusName.current =
                                        value === newOption && !arrowed.current;
                                }}
                            >
                                {editions.map((edition) => (
                                    <label
                                        key={edition.id}
                                        className={`${radioRow} has-[[data-checked]]:bg-brand/15`}
                                    >
                                        <Radio.Root
                                            value={edition.id}
                                            className={radioClass}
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
                                            <span className='muted'>
                                                {formatsText(edition)}
                                            </span>
                                        </span>
                                    </label>
                                ))}
                                <div className='flex flex-col rounded-md has-[[data-checked]]:bg-brand/15'>
                                    <label className={radioRow}>
                                        <Radio.Root
                                            value={newOption}
                                            className={radioClass}
                                        >
                                            <Radio.Indicator className='size-2.5 rounded-full bg-brand' />
                                        </Radio.Root>
                                        <span className='flex flex-col'>
                                            <span>New Edition…</span>
                                            <span className='muted'>
                                                Make an Edition with your own
                                                name
                                            </span>
                                        </span>
                                    </label>
                                    {creating && (
                                        <div className='flex flex-col gap-1 px-3 pb-3 pl-11'>
                                            <label
                                                htmlFor={nameId}
                                                className='muted'
                                            >
                                                Name
                                            </label>
                                            <input
                                                ref={nameInput}
                                                id={nameId}
                                                aria-label='New Edition name'
                                                className='dialog-text-input'
                                                value={newName}
                                                maxLength={100}
                                                placeholder='Such as Japanese pressing'
                                                aria-invalid={
                                                    error ? true : undefined
                                                }
                                                aria-describedby={
                                                    error ? errorId : undefined
                                                }
                                                onChange={(event) =>
                                                    setNewName(
                                                        event.target.value,
                                                    )
                                                }
                                            />
                                        </div>
                                    )}
                                </div>
                            </RadioGroup>
                        </fieldset>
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
                                {busy
                                    ? 'Moving...'
                                    : creating
                                      ? 'Make Edition and move'
                                      : 'Move Release'}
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
 * The Edition menu's item to delete a collector-made Edition; the card
 * shows it only while no Release, Copy or wish uses the Edition. A failed
 * delete goes to `onError`; `onDeleted` moves focus off the removed card.
 */
export function DeleteEditionMenuItem({
    edition,
    onDeleted,
    onError,
}: {
    edition: Edition;
    onDeleted: () => void;
    onError: (message: string) => void;
}) {
    const { deleteEdition } = useCorrections();
    return (
        <Menu.Item
            className='collection-menu-item'
            aria-label={`Delete ${edition.name}`}
            onClick={() => {
                onError('');
                void deleteEdition(edition.id).then(
                    onDeleted,
                    (caught: unknown) =>
                        onError(
                            errorMessage(
                                caught,
                                `${edition.name} could not be deleted. Please retry.`,
                            ),
                        ),
                );
            }}
        >
            Delete
        </Menu.Item>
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
                aria-label={`Rename ${edition.name}`}
                onClick={onOpenDialog}
            >
                Rename…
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
                    aria-label={`Restore the derived name of ${edition.name}, ${edition.derivedName}`}
                >
                    Restore name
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
                <Dialog.Popup
                    className='format-dialog compact-dialog'
                    finalFocus={finalFocus}
                >
                    <Dialog.Title>Rename {edition.name}</Dialog.Title>
                    <form onSubmit={(event) => void submit(event)}>
                        <div className='dialog-group'>
                            <label
                                htmlFor={inputId}
                                className='dialog-group-heading'
                            >
                                Edition name
                            </label>
                            <div className='dialog-group-body flex flex-col gap-1'>
                                <input
                                    id={inputId}
                                    className='dialog-text-input'
                                    value={name}
                                    maxLength={100}
                                    aria-invalid={error ? true : undefined}
                                    aria-describedby={`${hintId}${error ? ` ${errorId}` : ''}`}
                                    onChange={(event) =>
                                        setName(event.target.value)
                                    }
                                />
                                <p id={hintId} className='muted m-0'>
                                    {edition.kind === 'collector'
                                        ? 'You made this Edition. '
                                        : `Derived name: ${edition.derivedName}. `}
                                    Your name is kept when the catalog is
                                    refreshed.
                                </p>
                            </div>
                        </div>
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
