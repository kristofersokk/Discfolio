'use client';

import Link from 'next/link';
import { useEffect, useId, useRef } from 'react';
import { albumHref } from '@/app/detail-navigation';
import { Button } from '@/components/atoms/button';
import { LibraryIcon, WishlistIcon } from '@/components/atoms/collection-icons';
import { movedReleasesNote } from '@/library/edition-presentation';
import { releaseElsewhereParts } from '@/library/release-collection';
import type { EditionSelection } from '@/library/schemas';
import {
    useReleaseCollection,
    type RowRelease,
} from './release-collection-context';

/**
 * Says that a Release listed here is in the Library or on the Wishlist under
 * the Album that listed it before, with "Move here", which moves those entries
 * at once. A failed move is shown below it, and stays when the entry turns out
 * to be gone.
 */
export function ReleaseElsewhereStrip({
    release,
    buttonVariant,
    focusAfterMove,
    onNavigate,
}: {
    release: RowRelease;
    /** `filled` inside an outlined box, such as a dialog. */
    buttonVariant: 'outline' | 'filled';
    /** What gets the focus when the strip is gone with its button. */
    focusAfterMove: () => HTMLElement | null | undefined;
    /** Called when a link is followed; the event can prevent it. */
    onNavigate?: (event: { preventDefault: () => void }, href: string) => void;
}) {
    const collection = useReleaseCollection();
    const { elsewhere } = collection.state(release.id);
    const moving = collection.moving === release.id;
    const error = collection.moveErrors[release.id];
    const textId = useId();
    const button = useRef<HTMLButtonElement>(null);
    const pressed = useRef(false);
    // The focus is lost when the button is removed.
    useEffect(() => {
        if (!pressed.current || moving) return;
        pressed.current = false;
        if (button.current) return;
        const focusTarget = () => {
            const target = focusAfterMove();
            const active = document.activeElement;
            if (target && (!active || active.contains(target))) target.focus();
        };
        focusTarget();
        // When a focused element is removed from a dialog, Base UI focuses the
        // dialog itself, and once more in the next frame. It asks for that frame
        // in a microtask queued before this one, so this comes after it.
        queueMicrotask(() => requestAnimationFrame(focusTarget));
    });
    const Icon = elsewhere?.library.length ? LibraryIcon : WishlistIcon;
    return (
        <>
            {elsewhere && (
                <div
                    className='flex flex-wrap items-center gap-2 rounded-md bg-tertiary/15 py-2 pr-2 pl-3 text-sm'
                    data-slot='release-elsewhere'
                >
                    <Icon className='size-4 shrink-0' />
                    <span
                        id={textId}
                        className='min-w-0 flex-[1_1_9rem] wrap-anywhere'
                    >
                        {releaseElsewhereParts(elsewhere).map((part, index) => {
                            if (typeof part === 'string') return part;
                            const href = albumHref(part.id, collection.ownPath);
                            return (
                                <Link
                                    key={`${part.id}-${index}`}
                                    className='text-tertiary underline underline-offset-4 hover:no-underline'
                                    href={href}
                                    {...(onNavigate && {
                                        onNavigate: (event) =>
                                            onNavigate(event, href),
                                    })}
                                >
                                    {part.title}
                                </Link>
                            );
                        })}
                    </span>
                    <Button
                        ref={button}
                        type='button'
                        variant={buttonVariant}
                        size='sm'
                        wrap
                        className='ml-auto'
                        aria-describedby={textId}
                        pending={moving}
                        disabled={!moving && !collection.canMove}
                        onClick={() => {
                            pressed.current = true;
                            collection.move(release);
                        }}
                    >
                        Move here
                    </Button>
                </div>
            )}
            {error && <p role='alert'>{error}</p>}
        </>
    );
}

/**
 * On an Edition's card, says that its Copies or wishes name Releases that
 * other Albums list now, with a button to each of those Albums.
 */
export function MovedReleasesGroup({
    moved,
    ownPath,
}: {
    moved: EditionSelection['movedReleases'];
    /** The path of this Album page, for the other Album's back link. */
    ownPath: string;
}) {
    const headingId = useId();
    const note = movedReleasesNote(moved);
    if (!note) return null;
    return (
        <div
            role='group'
            aria-labelledby={headingId}
            className='mt-1 flex flex-col gap-2 rounded-md bg-tertiary/15 p-2.5 text-sm'
        >
            <h4 id={headingId} className='m-0 font-medium'>
                {note.heading}
            </h4>
            <p className='m-0 text-muted-foreground'>{note.text}</p>
            {note.albums.map((album) => (
                <Button
                    key={album.id}
                    href={albumHref(album.id, ownPath)}
                    variant='filled'
                    size='sm'
                    wrap
                    className='w-full wrap-anywhere'
                >
                    Go to {album.title}
                </Button>
            ))}
        </div>
    );
}
