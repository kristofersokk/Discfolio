import Link from 'next/link';
import type { z } from 'zod';
import { artistHref } from '@/app/detail-navigation';
import type { artistCreditSchema } from '@/library/schemas';

export function ArtistCredits({
    credits,
    fallback,
    currentArtistId,
    ownPath,
}: {
    credits: z.infer<typeof artistCreditSchema>[] | undefined;
    fallback: string;
    currentArtistId?: string;
    /** The path of the page with the credits, for the Artist's back link. */
    ownPath: string;
}) {
    if (!credits?.length) return <>{fallback}</>;
    return (
        <>
            {credits.map((credit, index) => (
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
        </>
    );
}
