import Link from 'next/link';
import type { z } from 'zod';
import type { artistCreditSchema } from '../library/schemas';

export function ArtistCredits({
    credits,
    fallback,
    currentArtistId,
}: {
    credits: z.infer<typeof artistCreditSchema>[] | undefined;
    fallback: string;
    currentArtistId?: string;
}) {
    if (!credits?.length) return <>{fallback}</>;
    return (
        <>
            {credits.map((credit, index) => (
                <span key={`${credit.id ?? credit.name}-${index}`}>
                    {credit.id && credit.id !== currentArtistId ? (
                        <Link
                            className='back-link artist-credit-link'
                            href={`/artists/${credit.id}`}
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
