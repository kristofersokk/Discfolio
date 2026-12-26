import { Button } from '@/components/atoms/button';
import { ViewTransition } from 'react';
import { albumIdSchema } from '@/catalog/schemas';
import { ArtistDiscography } from './discography';

export default async function ArtistPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success)
        return (
            <section>
                <h1>Invalid artist ID</h1>
                <Button variant='outline' href='/search'>
                    Back to search
                </Button>
            </section>
        );
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <ArtistDiscography key={parsed.data} id={parsed.data} />
        </ViewTransition>
    );
}
