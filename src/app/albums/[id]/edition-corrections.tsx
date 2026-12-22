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

/**
 * PROTOTYPE (ticket 11/03, collector-made Editions): which place the
 * "New Edition…" choice takes in the move dialog, from `?newEditionView=`.
 * Collector-made Editions live only in this page's state until a design
 * is chosen; nothing is stored.
 */
export type NewEditionView = '1' | '2' | '3';

/** PROTOTYPE: a collector-made Edition, kept in page state only. */
type MadeEdition = {
    id: string;
    name: string;
    releaseIds: string[];
    formats: Edition['formats'];
};

/**
 * PROTOTYPE: the stored Editions with the collector-made ones laid over
 * them, after the named Editions and before Expanded and Unknown.
 */
function withMadeEditions(editions: Edition[], made: MadeEdition[]): Edition[] {
    const taken = new Set(made.flatMap((edition) => edition.releaseIds));
    const stored = editions.map((edition) => ({
        ...edition,
        releaseIds: edition.releaseIds.filter((id) => !taken.has(id)),
        movedReleaseIds: edition.movedReleaseIds.filter((id) => !taken.has(id)),
    }));
    const madeShown = made
        .map((edition) => ({
            id: edition.id,
            kind: 'named' as const,
            name: edition.name,
            derivedName: edition.name,
            formats: edition.releaseIds.length ? edition.formats : [],
            releaseIds: edition.releaseIds,
            movedReleaseIds: edition.releaseIds,
        }))
        .toSorted((a, b) => a.name.localeCompare(b.name));
    const at = stored.findIndex(
        (edition) => edition.kind === 'expanded' || edition.kind === 'unknown',
    );
    const index = at === -1 ? stored.length : at;
    return [...stored.slice(0, index), ...madeShown, ...stored.slice(index)];
}

type Corrections = {
    editions: Edition[];
    /** PROTOTYPE: the IDs of collector-made Editions. */
    madeIds: ReadonlySet<string>;
    /** PROTOTYPE: the Editions the stored ones were before the overlay. */
    storedEditions: Edition[];
    newEditionView: NewEditionView;
    /** PROTOTYPE: makes an Edition with the name and moves the Release in. */
    moveToNew: (releaseId: string, name: string) => Promise<void>;
    /** PROTOTYPE: deletes an empty collector-made Edition. */
    deleteEdition: (editionId: string) => void;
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
    editions: storedEditions,
    onEditions,
    newEditionView = '1',
    children,
}: {
    albumId: string;
    editions: Edition[];
    onEditions: (editions: Edition[]) => void;
    newEditionView?: NewEditionView | undefined;
    children: ReactNode;
}) {
    const notify = useToasts();
    const [made, setMade] = useState<MadeEdition[]>([]);
    const editions = useMemo(
        () => withMadeEditions(storedEditions, made),
        [storedEditions, made],
    );
    const madeIds = useMemo(
        () => new Set(made.map((edition) => edition.id)),
        [made],
    );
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
            const inMade = made.find((edition) =>
                edition.releaseIds.includes(releaseId),
            );
            const target = made.find((edition) => edition.id === editionId);
            if (inMade || target) {
                // PROTOTYPE: moves into or out of a collector-made Edition
                // stay in page state.
                setMade((current) =>
                    current.map((edition) => ({
                        ...edition,
                        releaseIds:
                            edition.id === editionId
                                ? [...edition.releaseIds, releaseId]
                                : edition.releaseIds.filter(
                                      (id) => id !== releaseId,
                                  ),
                    })),
                );
                if (target) {
                    notify(`Release moved to ${target.name}.`);
                    return;
                }
                if (editionId === null) {
                    notify(
                        'Move undone; the Release is back in its derived Edition.',
                    );
                    return;
                }
            }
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
        [album, made, notify, send],
    );
    const moveToNew = useCallback(
        async (releaseId: string, name: string) => {
            const trimmed = name.trim();
            if (!trimmed) throw new Error('Enter a name for the new Edition.');
            if (trimmed.length > 100)
                throw new Error(
                    'Use at most 100 characters for the Edition name.',
                );
            const taken = editions.find(
                (edition) =>
                    edition.name.toLocaleLowerCase('en') ===
                    trimmed.toLocaleLowerCase('en'),
            );
            if (taken)
                throw new Error(
                    `Another Edition is already called ${taken.name}. Choose a different name.`,
                );
            const source = editions.find((edition) =>
                edition.releaseIds.includes(releaseId),
            );
            setMade((current) => [
                ...current.map((edition) => ({
                    ...edition,
                    releaseIds: edition.releaseIds.filter(
                        (id) => id !== releaseId,
                    ),
                })),
                {
                    id: crypto.randomUUID(),
                    name: trimmed,
                    releaseIds: [releaseId],
                    formats: source?.formats ?? [],
                },
            ]);
            notify(`${trimmed} made; the Release is in it.`);
        },
        [editions, notify],
    );
    const deleteEdition = useCallback(
        (editionId: string) => {
            const edition = made.find((item) => item.id === editionId);
            if (!edition || edition.releaseIds.length) return;
            setMade((current) =>
                current.filter((item) => item.id !== editionId),
            );
            notify(`${edition.name} deleted.`);
        },
        [made, notify],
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
        () => ({
            editions,
            madeIds,
            storedEditions,
            newEditionView,
            moveToNew,
            deleteEdition,
            move,
            rename,
        }),
        [
            editions,
            madeIds,
            storedEditions,
            newEditionView,
            moveToNew,
            deleteEdition,
            move,
            rename,
        ],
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
    const { editions, move, moveToNew, newEditionView } = useCorrections();
    const { current } = releaseEditions(editions, releaseId);
    const [target, setTarget] = useState<string>(current?.id ?? '');
    const [newName, setNewName] = useState('');
    const [step, setStep] = useState<'choose' | 'name'>('choose');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const errorId = useId();
    const labelId = useId();
    const nameId = useId();
    const creating =
        (newEditionView === '1' && target === newOption) ||
        (newEditionView === '2' && step === 'name') ||
        (newEditionView === '3' && newName.trim() !== '');
    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!creating && (!target || target === current?.id)) {
            setError('Choose another Edition.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            if (creating) await moveToNew(releaseId, newName);
            else await move(releaseId, target);
            onOpenChange(false);
        } catch (caught) {
            setError(errorMessage(caught, 'The Release could not be moved.'));
        } finally {
            setBusy(false);
        }
    }
    const nameInput = (
        <input
            id={nameId}
            className='dialog-text-input'
            value={newName}
            maxLength={100}
            placeholder='Such as Japanese pressing'
            aria-invalid={error && creating ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
                setNewName(event.target.value);
                if (newEditionView === '3') setTarget('');
            }}
        />
    );
    // Inside the "New Edition…" row, the field is part of that option.
    const inlineNameField = (
        <div className='flex flex-col gap-1'>
            <label htmlFor={nameId} className='text-muted-foreground'>
                Name
            </label>
            {nameInput}
        </div>
    );
    // On its own, the field is a subsection with a heading.
    const nameGroup = (heading: string) => (
        <div className='dialog-group'>
            <label htmlFor={nameId} className='dialog-group-heading'>
                {heading}
            </label>
            <div className='dialog-group-body'>{nameInput}</div>
        </div>
    );
    const options = (
        <fieldset className='dialog-group'>
            <legend id={labelId} className='dialog-group-heading'>
                Edition
            </legend>
            <RadioGroup
                aria-labelledby={labelId}
                aria-describedby={error ? errorId : undefined}
                className='dialog-group-body flex flex-col gap-0.5'
                value={target}
                onValueChange={(value) => {
                    setTarget(typeof value === 'string' ? value : '');
                    if (newEditionView === '3') setNewName('');
                }}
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
                                    <span className='muted'> (current)</span>
                                )}
                            </span>
                            <span className='muted text-sm'>
                                {formatsText(edition)}
                            </span>
                        </span>
                    </label>
                ))}
                {newEditionView === '1' && (
                    <div className='flex flex-col gap-2 rounded-md has-[[data-checked]]:bg-brand/15'>
                        <label className='flex cursor-pointer items-start gap-3 rounded-md px-3 py-2.5 hover:bg-foreground/5'>
                            <Radio.Root
                                value={newOption}
                                className='mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-input data-[checked]:border-brand'
                            >
                                <Radio.Indicator className='size-2.5 rounded-full bg-brand' />
                            </Radio.Root>
                            <span className='flex flex-col'>
                                <span>New Edition…</span>
                                <span className='muted text-sm'>
                                    Make an Edition with your own name
                                </span>
                            </span>
                        </label>
                        {target === newOption && (
                            <div className='px-3 pb-3 pl-11'>
                                {inlineNameField}
                            </div>
                        )}
                    </div>
                )}
            </RadioGroup>
        </fieldset>
    );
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
                <Dialog.Popup
                    className='format-dialog compact-dialog'
                    finalFocus={finalFocus}
                >
                    <Dialog.Title>
                        {step === 'name'
                            ? `New Edition for ${title}`
                            : `Move ${title}`}
                    </Dialog.Title>
                    <Dialog.Description className='muted'>
                        {step === 'name'
                            ? 'Name the Edition. It is made with this Release in it, and kept when the catalog is refreshed.'
                            : "Choose the Edition this Release belongs to. The move is kept when the catalog is refreshed, and you can undo it from the Release's menu."}
                    </Dialog.Description>
                    <form onSubmit={(event) => void submit(event)}>
                        {step === 'name'
                            ? nameGroup('New Edition name')
                            : options}
                        {newEditionView === '2' && step === 'choose' && (
                            <button
                                type='button'
                                className='mt-2 inline-flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-brand hover:bg-foreground/5'
                                onClick={() => {
                                    setError('');
                                    setStep('name');
                                }}
                            >
                                <span aria-hidden='true'>+</span> New Edition…
                            </button>
                        )}
                        {newEditionView === '3' &&
                            nameGroup('Or put it in a new Edition')}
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
                            {step === 'name' ? (
                                <button
                                    type='button'
                                    className='button secondary-button'
                                    disabled={busy}
                                    onClick={() => {
                                        setError('');
                                        setStep('choose');
                                    }}
                                >
                                    Back
                                </button>
                            ) : (
                                <Dialog.Close
                                    className='button secondary-button'
                                    disabled={busy}
                                >
                                    Cancel
                                </Dialog.Close>
                            )}
                        </div>
                    </form>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}

/** PROTOTYPE: the radio value of the "New Edition…" row. */
const newOption = 'new-edition';

/**
 * PROTOTYPE: the Edition menu's item to delete a collector-made Edition,
 * enabled only while nothing uses it.
 */
export function DeleteEditionMenuItem({ edition }: { edition: Edition }) {
    const { deleteEdition } = useCorrections();
    const empty = edition.releaseIds.length === 0;
    return (
        <Menu.Item
            className='collection-menu-item'
            disabled={!empty}
            aria-label={`Delete ${edition.name}`}
            onClick={() => deleteEdition(edition.id)}
        >
            {empty ? 'Delete' : 'Delete (move its Releases out first)'}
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
                                    Derived name: {edition.derivedName}. Your
                                    name is kept when the catalog is refreshed.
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
