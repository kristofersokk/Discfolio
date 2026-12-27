import { cookies } from 'next/headers';
import { ViewTransition } from 'react';
import { Library } from './library';
import { hadUnknownFormat, unknownFormatCookie } from './unknown-format-cookie';
import { parseCollectionBrowseState } from '@/library/collection-browsing';

export default async function LibraryPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const query = await searchParams;
    const unknownFormat = (await cookies()).get(unknownFormatCookie)?.value;
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <section>
                <p className='eyebrow'>Your collection</p>
                <h1>Library</h1>
                <Library
                    initialBrowse={parseCollectionBrowseState(query)}
                    expectUnknownFormat={hadUnknownFormat(unknownFormat)}
                />
            </section>
        </ViewTransition>
    );
}
