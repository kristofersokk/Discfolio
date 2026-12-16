import { ViewTransition } from 'react';
import { AlbumSearch } from './search';

export default function SearchPage() {
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <section className='browse-page'>
                <p className='eyebrow'>Explore MusicBrainz</p>
                <h1>Search albums</h1>
                <AlbumSearch />
            </section>
        </ViewTransition>
    );
}
