import { AlbumSearch } from './search';

export default function SearchPage() {
    return (
        <section>
            <p className='eyebrow'>Explore MusicBrainz</p>
            <h1>Search albums</h1>
            <AlbumSearch />
        </section>
    );
}
