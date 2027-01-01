'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ArtistDescription } from '@/catalog/artist-description';
import { Button } from '@/components/atoms/button';
import { Skeleton } from '@/components/atoms/skeleton';

/** As in `-webkit-line-clamp` of `.artist-description-text`. */
const SHORTENED_LINES = 4;
const MOVE = { duration: 250, easing: 'ease', fill: 'forwards' } as const;

/**
 * The Artists whose description was opened, so that the page has the same
 * height when it is returned to, and its remembered scroll position fits.
 */
const opened = new Set<string>();

/** Whether the text has more lines than are shown while it is shortened. */
function isLong(text: HTMLElement): boolean {
    if (text.dataset.shortened === 'true')
        return text.scrollHeight > text.clientHeight + 1;
    const lineHeight = Number.parseFloat(getComputedStyle(text).lineHeight);
    const lines = [...text.children].reduce(
        (sum, paragraph) =>
            sum +
            Math.round(paragraph.getBoundingClientRect().height / lineHeight),
        0,
    );
    return lines > SHORTENED_LINES;
}

/** The introduction of the Artist's Wikipedia article, with its credit. */
export function ArtistDescriptionText({
    artistId,
    description,
}: {
    artistId: string;
    description: ArtistDescription;
}) {
    const textId = useId();
    const textRef = useRef<HTMLDivElement>(null);
    const move = useRef<Animation | null>(null);
    const [open, setOpen] = useState(() => opened.has(artistId));
    // The whole text stays while its height shrinks.
    const [closing, setClosing] = useState(false);
    const [long, setLong] = useState(false);
    const shortened = !open && !closing;

    useLayoutEffect(() => {
        const text = textRef.current;
        if (!text) return;
        const measure = () => setLong(isLong(text));
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(text);
        return () => observer.disconnect();
    }, [description.text, shortened]);

    function toggle() {
        const text = textRef.current;
        if (!text) return;
        const before = text.getBoundingClientRect();
        const scroll = window.scrollY;
        move.current?.cancel();
        if (open) opened.delete(artistId);
        else opened.add(artistId);
        flushSync(() => {
            setOpen(!open);
            setClosing(false);
        });
        const { height } = text.getBoundingClientRect();
        const moves = !window.matchMedia('(prefers-reduced-motion: reduce)')
            .matches;
        if (open) {
            if (moves) flushSync(() => setClosing(true));
            // Without this, closing a text whose start is above the window
            // would leave the reader far down in the discography.
            if (before.top < 0) text.scrollIntoView({ behavior: 'instant' });
            else window.scrollTo({ top: scroll, behavior: 'instant' });
        }
        if (!moves) return;
        const animation = text.animate(
            [{ height: `${before.height}px` }, { height: `${height}px` }],
            MOVE,
        );
        move.current = animation;
        animation.onfinish = () => {
            flushSync(() => setClosing(false));
            animation.cancel();
        };
    }

    return (
        <div className='artist-description' data-slot='artist-description'>
            <div
                ref={textRef}
                id={textId}
                className='artist-description-text'
                data-shortened={shortened}
            >
                {description.text
                    .split('\n')
                    .filter((paragraph) => paragraph.trim() !== '')
                    .map((paragraph, index) => (
                        <p key={index}>{paragraph}</p>
                    ))}
            </div>
            {long && (
                <Button
                    type='button'
                    variant='link'
                    size='inherit'
                    className='artist-description-toggle'
                    aria-expanded={open}
                    aria-controls={textId}
                    onClick={toggle}
                >
                    {open ? 'Show less' : 'Read more'}
                </Button>
            )}
            <p className='artist-description-credit'>
                Text from <a href={description.url}>Wikipedia</a> ·{' '}
                <a href='https://creativecommons.org/licenses/by-sa/4.0/'>
                    CC BY-SA 4.0
                </a>
            </p>
        </div>
    );
}

/** The lines of a shortened description that may still come. */
export function ArtistDescriptionSkeleton() {
    return (
        <div className='artist-description artist-description-skeleton'>
            {Array.from({ length: SHORTENED_LINES }, (_, index) => (
                <Skeleton key={index} />
            ))}
        </div>
    );
}
