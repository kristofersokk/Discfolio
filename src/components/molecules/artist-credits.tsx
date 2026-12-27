import Link from 'next/link';
import type { z } from 'zod';
import { artistHref } from '@/app/detail-navigation';
import type { artistCreditSchema } from '@/library/schemas';

/** An Album's Artists, each linked to its page, and with `year` the year. */
export function ArtistCredits({
    credits,
    fallback,
    year,
    currentArtistId,
    ownPath,
}: {
    credits: z.infer<typeof artistCreditSchema>[] | undefined;
    fallback: string;
    year?: string | null;
    currentArtistId?: string;
    /** The path of the page with the credits, for the Artist's back link. */
    ownPath: string;
}) {
    return (
        <>
            {!credits?.length && fallback}
            {credits?.map((credit, index) => (
                <span key={`${credit.id ?? credit.name}-${index}`}>
                    {credit.id && credit.id !== currentArtistId ? (
                        <Link
                            className='artist-credit-link'
                            href={artistHref(credit.id, ownPath)}
                        >
                            {credit.name}
                        </Link>
                    ) : (
                        credit.name
                    )}
                    {credit.joinPhrase}
                </span>
            ))}
            {year && (
                <>
                    {' '}
                    {/* Moves to the next line as a whole, so that no line ends in the dot. */}
                    <span className='inline-block'>{`· ${year}`}</span>
                </>
            )}
        </>
    );
}
