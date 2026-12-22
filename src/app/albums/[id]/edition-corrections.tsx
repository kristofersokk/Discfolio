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

import type { CorrectionView } from './correction-view';

type Corrections = {
    view: CorrectionView;
    editions: Edition[];
    /** Moves a Release to an Edition, or undoes its move with null. */
    move: (releaseId: string, editionId: string | null) => Promise<void>;
    /** Renames an Edition, or undoes its rename with null. */
    rename: (editionId: string, name: string | null) => Promise<void>;
    /** Candidate C: whether the Album page is in its Edit Editions mode. */
    editing: boolean;
    setEditing: (editing: boolean) => void;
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
    view,
    editions,
    onEditions,
    children,
}: {
    albumId: string;
    view: CorrectionView;
    editions: Edition[];
    onEditions: (editions: Edition[]) => void;
    children: ReactNode;
}) {
    const notify = useToasts();
    const [editing, setEditing] = useState(false);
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
        () => ({ view, editions, move, rename, editing, setEditing }),
        [view, editions, move, rename, editing],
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

function PencilIcon({ className = 'size-3.5' }: { className?: string }) {
    return (
        <svg
            aria-hidden='true'
            className={`${className} shrink-0`}
            fill='none'
            stroke='currentColor'
            strokeLinecap='round'
            strokeLinejoin='round'
            strokeWidth='2'
            viewBox='0 0 24 24'
        >
            <path d='M4 20h4L19 9l-4-4L4 16v4Z' />
            <path d='m13.5 6.5 4 4' />
        </svg>
    );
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

// ---------------------------------------------------------------------------
// Candidate A: actions in the existing "⋯" menus, with dialogs.
// ---------------------------------------------------------------------------

/** Candidate A: the Release menu's move and undo items, with the dialog. */
export function ReleaseMoveMenuItems({
    releaseId,
    title,
    onOpenDialog,
}: {
    releaseId: string;
    title: string;
    onOpenDialog: () => void;
}) {
    const { editions, move } = useCorrections();
    const notify = useToasts();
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
                    onClick={() =>
                        void move(releaseId, null).catch((caught: unknown) =>
                            notify(
                                errorMessage(
                                    caught,
                                    `The move of ${title} could not be undone. Please retry.`,
                                ),
                                'error',
                            ),
                        )
                    }
                >
                    Undo move to {current?.name}
                </Menu.Item>
            )}
        </>
    );
}

/** Candidate A: picks the Edition a Release moves to. */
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
                            className='flex flex-col gap-2'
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
                                    className='flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 has-[[data-checked]]:border-brand has-[[data-checked]]:bg-brand/10'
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
                            <p id={errorId} role='alert'>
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

/** Candidate A: the Edition menu's rename and undo items. */
export function EditionRenameMenuItems({
    edition,
    onOpenDialog,
}: {
    edition: Edition;
    onOpenDialog: () => void;
}) {
    const { rename } = useCorrections();
    const notify = useToasts();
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
                    onClick={() =>
                        void rename(edition.id, null).catch((caught: unknown) =>
                            notify(
                                errorMessage(
                                    caught,
                                    'The rename could not be undone. Please retry.',
                                ),
                                'error',
                            ),
                        )
                    }
                >
                    Restore derived name ({edition.derivedName})
                </Menu.Item>
            )}
        </>
    );
}

/** Candidate A: a dialog with the Edition's new name. */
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
                            <p id={errorId} role='alert'>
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

// ---------------------------------------------------------------------------
// Candidate B: inline editing where the value is shown.
// ---------------------------------------------------------------------------

/**
 * Candidate B: the Release card's Edition chip is a menu button; choosing
 * an Edition moves the Release at once. A moved Release says so beside
 * the chip, with Undo.
 */
export function InlineReleaseEditionChip({
    releaseId,
    title,
}: {
    releaseId: string;
    title: string;
}) {
    const { editions, move } = useCorrections();
    const { current, moved } = releaseEditions(editions, releaseId);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    if (!current) return null;
    async function run(editionId: string | null) {
        setBusy(true);
        setError('');
        try {
            await move(releaseId, editionId);
        } catch (caught) {
            setError(errorMessage(caught, 'The Release could not be moved.'));
        } finally {
            setBusy(false);
        }
    }
    return (
        <li className='inline-flex flex-wrap items-center gap-1.5'>
            <Menu.Root>
                <Menu.Trigger
                    className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-sm text-brand hover:bg-brand/20 data-[popup-open]:bg-brand/20 ${
                        current.kind === 'unknown' && !moved
                            ? 'border-dashed border-brand/60'
                            : 'border-brand/60 bg-brand/10'
                    }`}
                    aria-label={`Edition: ${current.name}${moved ? ', moved by you' : ''}. Move ${title} to another Edition`}
                    disabled={busy}
                    data-edition-kind={current.kind}
                >
                    {moved && <PencilIcon />}
                    {current.name}
                    <svg
                        aria-hidden='true'
                        className='size-3.5 shrink-0'
                        fill='none'
                        stroke='currentColor'
                        strokeLinecap='round'
                        strokeLinejoin='round'
                        strokeWidth='2'
                        viewBox='0 0 24 24'
                    >
                        <path d='m6 9 6 6 6-6' />
                    </svg>
                </Menu.Trigger>
                <Menu.Portal>
                    <Menu.Positioner
                        className='collection-menu-positioner'
                        side='bottom'
                        align='start'
                        sideOffset={6}
                    >
                        <Menu.Popup className='collection-menu'>
                            <Menu.Group>
                                <Menu.GroupLabel className='muted px-3 py-1 text-sm'>
                                    Move to Edition
                                </Menu.GroupLabel>
                                <Menu.RadioGroup
                                    value={current.id}
                                    onValueChange={(value) => {
                                        if (
                                            typeof value === 'string' &&
                                            value !== current.id
                                        )
                                            void run(value);
                                    }}
                                >
                                    {editions.map((edition) => (
                                        <Menu.RadioItem
                                            key={edition.id}
                                            value={edition.id}
                                            closeOnClick
                                            className='collection-menu-item flex items-center gap-2'
                                        >
                                            <span className='inline-flex size-4 items-center justify-center'>
                                                <Menu.RadioItemIndicator>
                                                    ✓
                                                </Menu.RadioItemIndicator>
                                            </span>
                                            {edition.name}
                                        </Menu.RadioItem>
                                    ))}
                                </Menu.RadioGroup>
                            </Menu.Group>
                        </Menu.Popup>
                    </Menu.Positioner>
                </Menu.Portal>
            </Menu.Root>
            {moved && (
                <span className='inline-flex items-center gap-1 text-sm text-muted-foreground'>
                    Moved by you ·
                    <button
                        type='button'
                        className='cursor-pointer text-brand underline underline-offset-2'
                        disabled={busy}
                        onClick={() => void run(null)}
                        aria-label={`Undo move of ${title}`}
                    >
                        Undo
                    </button>
                </span>
            )}
            {error && (
                <span role='alert' className='w-full text-sm'>
                    {error}
                </span>
            )}
        </li>
    );
}

/**
 * Candidate B: the Edition card's name with a pencil button that turns it
 * into a field in place. A renamed Edition shows its derived name and
 * Undo below.
 */
export function InlineEditionName({ edition }: { edition: Edition }) {
    const { rename } = useCorrections();
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState(edition.name);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const pencil = useRef<HTMLButtonElement>(null);
    const inputId = useId();
    const errorId = useId();
    const renamed = edition.name !== edition.derivedName;
    async function run(next: string | null) {
        setBusy(true);
        setError('');
        try {
            await rename(edition.id, next);
            setEditing(false);
            requestAnimationFrame(() => pencil.current?.focus());
        } catch (caught) {
            setError(errorMessage(caught, 'The Edition could not be renamed.'));
        } finally {
            setBusy(false);
        }
    }
    if (editing)
        return (
            <form
                className='flex flex-col gap-1.5'
                onSubmit={(event) => {
                    event.preventDefault();
                    void run(name);
                }}
                onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                        setEditing(false);
                        requestAnimationFrame(() => pencil.current?.focus());
                    }
                }}
            >
                <label htmlFor={inputId} className='sr-only'>
                    Name of {edition.name}
                </label>
                <input
                    id={inputId}
                    className='dialog-text-input min-h-10 py-1.5 font-semibold'
                    value={name}
                    maxLength={100}
                    // The field replaces the name the collector chose to edit.
                    // oxlint-disable-next-line jsx-a11y/no-autofocus
                    autoFocus
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(event) => setName(event.target.value)}
                />
                {error && (
                    <p id={errorId} role='alert' className='m-0 text-sm'>
                        {error}
                    </p>
                )}
                <div className='flex flex-wrap gap-2'>
                    <button
                        type='submit'
                        className='button px-3 py-1.5 text-sm'
                        disabled={busy}
                    >
                        Save
                    </button>
                    <button
                        type='button'
                        className='button secondary-button px-3 py-1.5 text-sm'
                        disabled={busy}
                        onClick={() => {
                            setEditing(false);
                            requestAnimationFrame(() =>
                                pencil.current?.focus(),
                            );
                        }}
                    >
                        Cancel
                    </button>
                </div>
            </form>
        );
    return (
        <div className='flex flex-col gap-0.5'>
            <div className='flex items-start gap-1'>
                <h3 className='min-w-0'>{edition.name}</h3>
                <button
                    ref={pencil}
                    type='button'
                    className='-my-2 inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground'
                    aria-label={`Rename ${edition.name}`}
                    title={`Rename ${edition.name}`}
                    onClick={() => {
                        setName(edition.name);
                        setError('');
                        setEditing(true);
                    }}
                >
                    <PencilIcon className='size-4' />
                </button>
            </div>
            {renamed && (
                <p className='m-0 text-sm text-muted-foreground'>
                    Renamed from {edition.derivedName} ·{' '}
                    <button
                        type='button'
                        className='cursor-pointer text-brand underline underline-offset-2'
                        disabled={busy}
                        aria-label={`Undo rename of ${edition.name}`}
                        onClick={() => void run(null)}
                    >
                        Undo
                    </button>
                </p>
            )}
            {error && (
                <p role='alert' className='m-0 text-sm'>
                    {error}
                </p>
            )}
        </div>
    );
}

// ---------------------------------------------------------------------------
// Candidate C: a dedicated "Edit Editions" mode.
// ---------------------------------------------------------------------------

/** Candidate C: turns the Edit Editions mode on and off. */
export function EditEditionsToggle({ done = false }: { done?: boolean }) {
    const { editing, setEditing } = useCorrections();
    if (done && !editing) return null;
    return (
        <button
            type='button'
            className={`button ${editing ? '' : 'secondary-button'} inline-flex! items-center gap-2 px-3 py-1.5 text-sm whitespace-nowrap`}
            aria-pressed={done ? undefined : editing}
            onClick={() => setEditing(!editing)}
        >
            {!editing && <PencilIcon />}
            {editing ? 'Done editing' : 'Edit Editions'}
        </button>
    );
}

/** Candidate C: what the Edit Editions mode does, while it is on. */
export function EditEditionsNotice() {
    const { editing } = useCorrections();
    if (!editing) return null;
    return (
        <p
            className='m-0 rounded-lg border border-brand/60 bg-brand/10 px-3 py-2 text-sm'
            role='status'
        >
            Editing Editions: rename an Edition here, or choose another Edition
            for a Release under Releases. Changes save right away and are kept
            when the catalog is refreshed.
        </p>
    );
}

/** Candidate C: a small badge for a value the collector corrected. */
export function CorrectedBadge({ label }: { label: string }) {
    return (
        <span className='inline-flex items-center gap-1 rounded-full border border-brand/60 px-2 py-0.5 text-xs font-semibold text-brand'>
            <PencilIcon className='size-3' />
            {label}
        </span>
    );
}

/** Candidate C: the Edition name as a field in the Edit Editions mode. */
export function EditionNameField({ edition }: { edition: Edition }) {
    const { rename } = useCorrections();
    const [name, setName] = useState(edition.name);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const inputId = useId();
    const errorId = useId();
    const hintId = useId();
    const renamed = edition.name !== edition.derivedName;
    async function run(next: string | null) {
        if (next !== null && next.trim() === edition.name) return;
        setBusy(true);
        setError('');
        try {
            await rename(edition.id, next);
            if (next === null) setName(edition.derivedName);
        } catch (caught) {
            setError(errorMessage(caught, 'The Edition could not be renamed.'));
        } finally {
            setBusy(false);
        }
    }
    return (
        <form
            className='flex flex-col gap-1'
            onSubmit={(event) => {
                event.preventDefault();
                void run(name);
            }}
        >
            <label htmlFor={inputId} className='text-sm font-semibold'>
                Edition name
            </label>
            <input
                id={inputId}
                className='dialog-text-input min-h-10 py-1.5'
                value={name}
                maxLength={100}
                disabled={busy}
                aria-invalid={error ? true : undefined}
                aria-describedby={`${hintId}${error ? ` ${errorId}` : ''}`}
                onChange={(event) => setName(event.target.value)}
                onBlur={() => void run(name)}
            />
            <p id={hintId} className='m-0 text-sm text-muted-foreground'>
                {renamed ? `Derived: ${edition.derivedName}` : 'Derived name'}
            </p>
            {renamed && (
                <button
                    type='button'
                    className='button secondary-button self-start px-3 py-1 text-sm'
                    disabled={busy}
                    onClick={() => void run(null)}
                >
                    Reset to {edition.derivedName}
                </button>
            )}
            {error && (
                <p id={errorId} role='alert' className='m-0 text-sm'>
                    {error}
                </p>
            )}
        </form>
    );
}

/** Candidate C: the Release's Edition as a select in the Edit Editions mode. */
export function ReleaseEditionField({
    releaseId,
    title,
}: {
    releaseId: string;
    title: string;
}) {
    const { editions, move } = useCorrections();
    const { current, moved } = releaseEditions(editions, releaseId);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const selectId = useId();
    const errorId = useId();
    async function run(editionId: string | null) {
        setBusy(true);
        setError('');
        try {
            await move(releaseId, editionId);
        } catch (caught) {
            setError(errorMessage(caught, 'The Release could not be moved.'));
        } finally {
            setBusy(false);
        }
    }
    return (
        <div className='my-2 flex flex-wrap items-end gap-2 rounded-lg border border-brand/60 bg-brand/5 p-2'>
            <label
                htmlFor={selectId}
                className='flex min-w-48 flex-1 flex-col gap-1 text-sm font-semibold'
            >
                Edition of {title}
                <select
                    id={selectId}
                    className='dialog-text-input min-h-10 py-1.5 font-normal'
                    value={current?.id ?? ''}
                    disabled={busy}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(event) => void run(event.target.value)}
                >
                    {editions.map((edition) => (
                        <option key={edition.id} value={edition.id}>
                            {edition.name}
                        </option>
                    ))}
                </select>
            </label>
            {moved && (
                <button
                    type='button'
                    className='button secondary-button px-3 py-1.5 text-sm'
                    disabled={busy}
                    onClick={() => void run(null)}
                >
                    Reset to derived
                </button>
            )}
            {error && (
                <p id={errorId} role='alert' className='m-0 w-full text-sm'>
                    {error}
                </p>
            )}
        </div>
    );
}
