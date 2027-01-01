import { Skeleton } from '@/components/atoms/skeleton';
import { CollectionAction } from '@/components/molecules/collection-action';
import type {
    EditionSelection,
    OwnedFormat,
    WishTarget,
} from '@/library/schemas';
import {
    anyEditionLabel,
    wishesBelowAlbum,
    wishesBelowEdition,
} from '@/library/wishes';
import type { DraftRow } from './library-draft';
import type { Selections } from './selection-requests';
import { WishHeart } from './wish-heart';

/** An Edition's card, whose `editionId` is null while none is stored. */
export type CardEdition = Pick<DraftRow, 'editionId' | 'name'>;

/** What the Library buttons and hearts of the Album and its Editions share. */
export type CollectionControls = {
    loading: boolean;
    /** Whether an error disables the actions until a Retry. */
    failed: boolean;
    /** Whether a change of the Library is being saved. */
    busy: boolean;
    savingWish: boolean;
    /** The Edition whose Copies are being removed (`null`: the Album's). */
    removing: { editionId: string | null } | null;
    /** Opens the Library dialog, for one Edition or for all of them. */
    openLibrary: (
        editionId?: string | null,
        trigger?: HTMLElement | null,
    ) => void;
    removeFromLibrary: (edition?: CardEdition) => Promise<void>;
    /** Resolves to why the wish was not saved or removed, or to null. */
    changeWish: (
        target: WishTarget,
        label: string,
        formats: OwnedFormat[] | null,
    ) => Promise<string | null>;
    /** The area that shows the error. */
    errorArea: () => HTMLElement | null;
};

export const libraryDisabled = (controls: CollectionControls) =>
    controls.loading || controls.busy || controls.savingWish || controls.failed;

/** A button that cannot work yet is not shown: a Skeleton keeps its place. */
function HeroActionSkeleton() {
    return (
        <span className='album-hero-skeleton-action'>
            <Skeleton />
        </span>
    );
}

/** The Library action of the Album, or of an Edition's card. */
export function LibraryAction({
    active,
    edition,
    controls,
}: {
    /** Whether the Album or Edition has Copies in the Library. */
    active: boolean;
    edition?: CardEdition;
    controls: CollectionControls;
}) {
    const { loading, removing } = controls;
    const hero = edition === undefined;
    const target = hero ? 'Album' : edition.name;
    const name = active
        ? `Remove ${target} from Library`
        : `Add ${target} to Library`;
    if (loading && hero) return <HeroActionSkeleton />;
    return (
        <CollectionAction
            list='library'
            on={active}
            // The hero shows "In Library" when on, so its name starts with
            // that label (Label in Name). The names say what a press does,
            // so the actions are not toggles.
            name={hero && active ? `In Library: remove ${target}` : name}
            iconOnly={!hero}
            size={hero ? 'md' : 'sm'}
            wrap={hero}
            offVariant='filled'
            title={hero ? undefined : name}
            pending={
                removing !== null &&
                removing.editionId === (edition?.editionId ?? null)
            }
            disabled={libraryDisabled(controls)}
            // A failed removal's error disables the actions until a Retry.
            focusIfDisabled={controls.errorArea}
            onClick={() =>
                active
                    ? void controls.removeFromLibrary(edition)
                    : controls.openLibrary(edition?.editionId)
            }
        />
    );
}

export function AlbumHeart({
    title,
    saved,
    controls,
}: {
    /** The Album's title. */
    title: string;
    saved: Selections;
    controls: CollectionControls;
}) {
    if (controls.loading) return <HeroActionSkeleton />;
    const target = `${anyEditionLabel} of ${title}`;
    const change = (formats: OwnedFormat[] | null) =>
        controls.changeWish({ type: 'album' }, target, formats);
    return (
        <WishHeart
            name={
                saved.albumWishFormats
                    ? 'On Wishlist: change or remove Album wish'
                    : 'Add Album to Wishlist'
            }
            target={target}
            formats={saved.albumWishFormats}
            below={wishesBelowAlbum(saved)}
            disabled={controls.busy || controls.failed}
            onSave={change}
            onRemove={() => change(null)}
        />
    );
}

/** The heart of an Edition's card, without `edition` while none is stored. */
export function EditionHeart({
    name,
    edition,
    controls,
    focusHeading,
}: {
    name: string;
    edition: EditionSelection | undefined;
    controls: CollectionControls;
    /** Focuses the heading of the Editions. */
    focusHeading: () => void;
}) {
    const formats = edition?.wishlistFormats ?? null;
    const change = (next: OwnedFormat[] | null) =>
        controls.changeWish(
            {
                type: 'edition',
                editionId: edition?.id ?? null,
                kind: edition?.kind ?? 'unknown',
            },
            name,
            next,
        );
    return (
        <WishHeart
            name={
                formats
                    ? `On Wishlist: change or remove ${name} wish`
                    : `Add ${name} to Wishlist`
            }
            target={name}
            formats={formats}
            below={edition ? wishesBelowEdition(edition) : null}
            iconOnly
            disabled={controls.loading || controls.busy || controls.failed}
            onSave={change}
            onRemove={() => change(null)}
            // The card of an Edition that nothing uses any more is gone.
            onRemovedWhileOpen={focusHeading}
        />
    );
}
