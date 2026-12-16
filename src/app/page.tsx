import { ViewTransition } from 'react';
import { Library } from './library';
import { parseLibraryFormatFilter } from '../library/library-format-filter';

export default async function LibraryPage({
    searchParams,
}: {
    searchParams: Promise<{
        [key: string]: string | string[] | undefined;
    }>;
}) {
    const { format } = await searchParams;
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <section>
                <p className='eyebrow'>Your collection</p>
                <h1>Library</h1>
                <Library formatFilter={parseLibraryFormatFilter(format)} />
            </section>
        </ViewTransition>
    );
}
