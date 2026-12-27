import { ViewTransition } from 'react';
import { albumIdSchema } from '@/catalog/schemas';
import { safeReturnPath } from '@/app/detail-navigation';
import { BackLink } from '@/components/molecules/back-link';
import { AlbumDetail } from './detail';

export default async function AlbumPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
    const { id } = await params;
    const returnTo = safeReturnPath((await searchParams).returnTo);
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success) {
        return (
            <section>
                <BackLink returnTo={returnTo} />
                <h1>Invalid album ID</h1>
            </section>
        );
    }
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <AlbumDetail
                key={parsed.data}
                id={parsed.data}
                returnTo={returnTo}
            />
        </ViewTransition>
    );
}
