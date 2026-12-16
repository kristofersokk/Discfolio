import { ViewTransition } from 'react';
import { z } from 'zod';
import { AlbumSearch } from './search';

const searchReturnStateSchema = z
    .object({
        q: z.string().max(200).catch(''),
        artist: z.string().max(200).catch(''),
        album: z.string().max(200).catch(''),
        artistQuery: z.string().max(200).catch(''),
        advanced: z.enum(['0', '1']).catch('0'),
        tab: z.enum(['album', 'artist']).catch('album'),
    })
    .transform(({ q, advanced, ...state }) => ({
        ...state,
        query: q,
        advanced: advanced === '1',
    }));

export default async function SearchPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const initialSearch = searchReturnStateSchema.parse(await searchParams);
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <section className='browse-page'>
                <p className='eyebrow'>Explore MusicBrainz</p>
                <h1>Search albums</h1>
                <AlbumSearch
                    key={JSON.stringify(initialSearch)}
                    initialSearch={initialSearch}
                />
            </section>
        </ViewTransition>
    );
}
