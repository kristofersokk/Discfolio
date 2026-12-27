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
import { editionsResponseSchema, type Edition } from '@/library/schemas';
import { readLibraryResponse } from '@/app/library-response';
import { useToasts } from '@/app/toasts';
import { ErrorMark } from '@/components/atoms/error-mark';
import { Button } from '@/components/atoms/button';
import { editionFormatsText } from './edition-labels';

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

/** The Edition a Release is in, and whether the collector moved it there. */
function editionOfRelease(editions: Edition[], releaseId: string) {
    const current = editions.find((edition) =>
        edition.releaseIds.includes(releaseId),
    );
    return {
        current,
        moved: current?.movedReleaseIds.includes(releaseId) ?? false,
    };
}

/**
 * A menu item that sends one correction, such as undoing a move. A failure
 * goes to `onError`, so the card can show it beside itself; `onDone`
 * follows a success.
 */
function CorrectionMenuItem({
    label,
    children,
    correct,
    failure,
    onError,
    onDone,
}: {
    label: string;
    children: ReactNode;
    correct: () => Promise<void>;
    failure: string;
    onError: (message: string) => void;
    onDone?: () => void;
}) {
    return (
        <Menu.Item
            className='collection-menu-item'
            aria-label={label}
            onClick={() => {
                onError('');
                void correct().then(onDone, (caught: unknown) =>
                    onError(errorMessage(caught, failure)),
                );
            }}
        >
            {children}
        </Menu.Item>
    );
}

/**
 * The Release menu's items to move the Release and to undo its move. A
 * failed undo goes to `onError`, so the card can show it beside itself;
 * `onUndone` keeps the focus on the Release, which is drawn again.
 */
export function ReleaseMoveMenuItems({
    releaseId,
    title,
    onOpenDialog,
    onUndone,
    onError,
}: {
    releaseId: string;
    title: string;
    onOpenDialog: () => void;
    onUndone: () => void;
    onError: (message: string) => void;
}) {
    const { editions, move } = useCorrections();
    const { current, moved } = editionOfRelease(editions, releaseId);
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
                <CorrectionMenuItem
                    label={`Undo move of ${title} to ${current?.name ?? 'this Edition'}`}
                    correct={() => move(releaseId, null)}
                    failure={`The move of ${title} could not be undone. Please retry.`}
                    onError={onError}
                    onDone={onUndone}
                >
                    Undo move
                </CorrectionMenuItem>
            )}
        </>
    );
}

/**
 * A correction dialog's submit state: `submit` runs the correction and
 * closes the dialog, or keeps it open with the failure as `error`.
 */
function useDialogSubmit(close: () => void) {
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    async function submit(
        correct: () => Promise<void>,
        failure: string,
    ): Promise<boolean> {
        setBusy(true);
        setError('');
        try {
            await correct();
            close();
            return true;
        } catch (caught) {
            setError(errorMessage(caught, failure));
            return false;
        } finally {
            setBusy(false);
        }
    }
    return { error, setError, busy, submit };
}

/** A correction dialog's error alert, pending submit button and Cancel. */
function DialogFooter({
    error,
    errorId,
    busy,
    busyStatus,
    submitLabel,
}: {
    error: string;
    errorId: string;
    busy: boolean;
    busyStatus: string;
    submitLabel: string;
}) {
    return (
        <>
            {busy && (
                <p className='sr-only' role='status'>
                    {busyStatus}
                </p>
            )}
            {error && (
                <p
                    id={errorId}
                    className='mt-2 flex items-center gap-2'
                    role='alert'
                >
                    <ErrorMark />
                    {error}
                </p>
            )}
            <div className='dialog-actions'>
                <Button type='submit' pending={busy}>
                    {submitLabel}
                </Button>
                <Dialog.Close
                    render={<Button variant='filled' />}
                    disabled={busy}
                >
                    Cancel
                </Dialog.Close>
            </div>
        </>
    );
}

/** Where the Move dialog puts the Release: an Edition, or a new one it makes. */
type MoveTarget = { kind: 'edition'; editionId: string } | { kind: 'new' };

/** The "New Edition…" option's value. */
const newEditionTarget: MoveTarget = { kind: 'new' };

const radioRow =
    'flex cursor-pointer items-start gap-3 rounded-md px-3 py-2.5 hover:bg-foreground/5';
const radioClass =
    'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-input data-[checked]:border-tertiary';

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
    const { current } = editionOfRelease(editions, releaseId);
    const currentTarget = (): MoveTarget | null =>
        current ? { kind: 'edition', editionId: current.id } : null;
    const [target, setTarget] = useState<MoveTarget | null>(currentTarget);
    const [newName, setNewName] = useState('');
    const { error, setError, busy, submit } = useDialogSubmit(() =>
        onOpenChange(false),
    );
    // Radio values compare by identity, so each Edition has one option
    // value per list of Editions, and the selected one is looked up there.
    const options = useMemo(
        () =>
            editions.map(
                (edition): { edition: Edition; value: MoveTarget } => ({
                    edition,
                    value: { kind: 'edition', editionId: edition.id },
                }),
            ),
        [editions],
    );
    const selected =
        target?.kind === 'new'
            ? newEditionTarget
            : (options.find(
                  ({ edition }) =>
                      target?.kind === 'edition' &&
                      edition.id === target.editionId,
              )?.value ?? null);
    const nameInput = useRef<HTMLInputElement>(null);
    const errorId = useId();
    const labelId = useId();
    const nameId = useId();
    const creating = target?.kind === 'new';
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
    async function onSubmit(event: FormEvent) {
        event.preventDefault();
        if (target?.kind === 'new') {
            if (!newName.trim()) {
                setError('Enter a name for the new Edition.');
                nameInput.current?.focus();
                return;
            }
            if (
                !(await submit(
                    () => makeEdition(releaseId, newName),
                    'The Release could not be moved.',
                ))
            )
                nameInput.current?.focus();
            return;
        }
        if (!target || target.editionId === current?.id) {
            setError('Choose another Edition.');
            return;
        }
        await submit(
            () => move(releaseId, target.editionId),
            'The Release could not be moved.',
        );
    }
    return (
        <Dialog.Root
            open={open}
            onOpenChange={(next) => {
                if (next) {
                    setTarget(currentTarget());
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
                    <form onSubmit={(event) => void onSubmit(event)}>
                        <fieldset className='dialog-group'>
                            <legend
                                id={labelId}
                                className='dialog-group-heading'
                            >
                                Edition
                            </legend>
                            <RadioGroup<MoveTarget | null>
                                aria-labelledby={labelId}
                                aria-describedby={
                                    error && !creating ? errorId : undefined
                                }
                                className='dialog-group-body flex flex-col gap-0.5'
                                value={selected}
                                onKeyDownCapture={(event) => {
                                    arrowed.current =
                                        event.key.startsWith('Arrow');
                                }}
                                onPointerDownCapture={() => {
                                    arrowed.current = false;
                                }}
                                onValueChange={(value) => {
                                    setTarget(value);
                                    setError('');
                                    focusName.current =
                                        value?.kind === 'new' &&
                                        !arrowed.current;
                                }}
                            >
                                {options.map(({ edition, value }) => (
                                    <label
                                        key={edition.id}
                                        className={`${radioRow} has-[[data-checked]]:bg-tertiary/15`}
                                    >
                                        <Radio.Root
                                            value={value}
                                            className={radioClass}
                                        >
                                            <Radio.Indicator className='size-2.5 rounded-full bg-tertiary' />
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
                                                {editionFormatsText(
                                                    edition.formats,
                                                )}
                                            </span>
                                        </span>
                                    </label>
                                ))}
                                <div className='flex flex-col rounded-md has-[[data-checked]]:bg-tertiary/15'>
                                    <label className={radioRow}>
                                        <Radio.Root
                                            value={newEditionTarget}
                                            className={radioClass}
                                        >
                                            <Radio.Indicator className='size-2.5 rounded-full bg-tertiary' />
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
                                            <span className='dialog-input-field'>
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
                                                        error
                                                            ? errorId
                                                            : undefined
                                                    }
                                                    onChange={(event) =>
                                                        setNewName(
                                                            event.target.value,
                                                        )
                                                    }
                                                />
                                                {error && <ErrorMark />}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </RadioGroup>
                        </fieldset>
                        <DialogFooter
                            error={error}
                            errorId={errorId}
                            busy={busy}
                            busyStatus={
                                creating
                                    ? 'Making Edition and moving Release...'
                                    : 'Moving Release...'
                            }
                            submitLabel={
                                creating
                                    ? 'Make Edition and move'
                                    : 'Move Release'
                            }
                        />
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
        <CorrectionMenuItem
            label={`Delete ${edition.name}`}
            correct={() => deleteEdition(edition.id)}
            failure={`${edition.name} could not be deleted. Please retry.`}
            onError={onError}
            onDone={onDeleted}
        >
            Delete
        </CorrectionMenuItem>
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
                <CorrectionMenuItem
                    label={`Restore the derived name of ${edition.name}, ${edition.derivedName}`}
                    correct={() => rename(edition.id, null)}
                    failure={`The rename of ${edition.name} could not be undone. Please retry.`}
                    onError={onError}
                >
                    Restore name
                </CorrectionMenuItem>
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
    const { error, setError, busy, submit } = useDialogSubmit(() =>
        onOpenChange(false),
    );
    const inputId = useId();
    const labelId = useId();
    const errorId = useId();
    const hintId = useId();
    async function onSubmit(event: FormEvent) {
        event.preventDefault();
        if (!name.trim()) {
            setError('Enter a name for the Edition.');
            return;
        }
        await submit(
            () => rename(edition.id, name),
            'The Edition could not be renamed.',
        );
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
                    <form onSubmit={(event) => void onSubmit(event)}>
                        <div
                            role='group'
                            aria-labelledby={labelId}
                            className='dialog-group'
                        >
                            <label
                                id={labelId}
                                htmlFor={inputId}
                                className='dialog-group-heading'
                            >
                                Edition name
                            </label>
                            <div className='dialog-group-body flex flex-col gap-1'>
                                <span className='dialog-input-field'>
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
                                    {error && <ErrorMark />}
                                </span>
                                <p id={hintId} className='muted m-0'>
                                    {edition.kind === 'collector'
                                        ? 'You made this Edition. '
                                        : `Derived name: ${edition.derivedName}. `}
                                    Your name is kept when the catalog is
                                    refreshed.
                                </p>
                            </div>
                        </div>
                        <DialogFooter
                            error={error}
                            errorId={errorId}
                            busy={busy}
                            busyStatus='Saving name...'
                            submitLabel='Save name'
                        />
                    </form>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
