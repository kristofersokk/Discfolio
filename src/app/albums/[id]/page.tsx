import Link from 'next/link';
import { ViewTransition } from 'react';
import { albumIdSchema } from '@/catalog/schemas';
import { safeAlbumReturnPath } from '@/app/album-navigation';
import { AlbumDetail } from './detail';

export default async function AlbumPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{
        fromArtist?: string;
        returnTo?: string;
        /** PROTOTYPE (ticket 11/03): the "New Edition…" variant. */
        newEditionView?: string;
    }>;
}) {
    const { id } = await params;
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success) {
        return (
            <section>
                <h1>Invalid album ID</h1>
                <Link className='back-link' href='/search'>
                    Back to search
                </Link>
            </section>
        );
    }
    const query = await searchParams;
    const from = albumIdSchema.safeParse(query.fromArtist);
    const returnTo =
        safeAlbumReturnPath(query.returnTo) ??
        (from.success ? `/artists/${from.data}` : '/search');
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <AlbumDetail
                key={parsed.data}
                id={parsed.data}
                returnTo={returnTo}
                newEditionView={
                    query.newEditionView === '2' || query.newEditionView === '3'
                        ? query.newEditionView
                        : '1'
                }
            />
        </ViewTransition>
    );
}
