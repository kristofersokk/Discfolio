import { ViewTransition } from 'react';
import { pathWithSearchParams } from './album-navigation';
import { Library } from './library';
import { parseLibraryFormatFilter } from '../library/library-format-filter';

export default async function LibraryPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const query = await searchParams;
    const returnTo = pathWithSearchParams('/', query);
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <section>
                <p className='eyebrow'>Your collection</p>
                <h1>Library</h1>
                <Library
                    formatFilter={parseLibraryFormatFilter(query.format)}
                    returnTo={returnTo}
                />
            </section>
        </ViewTransition>
    );
}
