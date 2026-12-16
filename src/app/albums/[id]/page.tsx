import Link from 'next/link';
import { ViewTransition } from 'react';
import { albumIdSchema } from '../../../catalog/schemas';
import { AlbumDetail } from './detail';

export default async function AlbumPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ fromArtist?: string }>;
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
    const from = albumIdSchema.safeParse((await searchParams).fromArtist);
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <AlbumDetail
                key={parsed.data}
                id={parsed.data}
                fromArtist={from.success ? from.data : null}
            />
        </ViewTransition>
    );
}
