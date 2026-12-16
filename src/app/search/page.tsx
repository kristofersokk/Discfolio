import { ViewTransition } from 'react';
import { AlbumSearch } from './search';

export default async function SearchPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const params = await searchParams;
    const text = (value: string | string[] | undefined) =>
        typeof value === 'string' ? value.slice(0, 200) : '';
    const initialSearch = {
        query: text(params.q),
        artist: text(params.artist),
        album: text(params.album),
        artistQuery: text(params.artistQuery),
        advanced: params.advanced === '1',
        tab: params.tab === 'artist' ? ('artist' as const) : ('album' as const),
    };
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
