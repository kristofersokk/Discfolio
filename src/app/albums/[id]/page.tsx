import Link from 'next/link';
import { albumIdSchema } from '../../../catalog/schemas';
import { AlbumDetail } from './detail';

export default async function AlbumPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success) {
        return (
            <section>
                <h1>Invalid album ID</h1>
                <Link className='back-link' href='/search'>
                    Back to search
                </Link>
            </section>
        );
    }
    return <AlbumDetail key={parsed.data} id={parsed.data} />;
}
