import { ViewTransition } from 'react';
import { Library } from './library';
import { parseCollectionBrowseState } from '../library/collection-browsing';

export default async function LibraryPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const query = await searchParams;
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <section>
                <p className='eyebrow'>Your collection</p>
                <h1>Library</h1>
                <Library initialBrowse={parseCollectionBrowseState(query)} />
            </section>
        </ViewTransition>
    );
}
