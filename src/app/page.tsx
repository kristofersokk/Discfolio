import { ViewTransition } from 'react';
import { pathWithSearchParams } from './album-navigation';
import { Library } from './library';

export default async function LibraryPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const returnTo = pathWithSearchParams('/', await searchParams);
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <section>
                <p className='eyebrow'>Your collection</p>
                <h1>Library</h1>
                <Library returnTo={returnTo} />
            </section>
        </ViewTransition>
    );
}
