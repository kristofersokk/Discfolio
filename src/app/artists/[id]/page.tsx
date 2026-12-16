import Link from 'next/link';
import { ViewTransition } from 'react';
import { albumIdSchema } from '../../../catalog/schemas';
import { ArtistDiscography } from './discography';

export default async function ArtistPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success)
        return (
            <section>
                <h1>Invalid artist ID</h1>
                <Link href='/search'>Back to search</Link>
            </section>
        );
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <ArtistDiscography key={parsed.data} id={parsed.data} />
        </ViewTransition>
    );
}
