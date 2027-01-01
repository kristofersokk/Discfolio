import { albumIdSchema } from '@/catalog/schemas';
import { wishRemovalSchema, wishSaveSchema } from '@/library/schemas';
import {
    removeFulfilledWishes,
    removeWish,
    saveWish,
} from '@/library/selections';
import {
    EditionsChangedError,
    editionsChangedCode,
    LibraryError,
} from '@/library/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

const invalid = (error: string) => Response.json({ error }, { status: 400 });

/** Answers with the Album's selections after the change, or with its failure. */
async function answer(
    change: () => Promise<unknown>,
    failure: string,
): Promise<Response> {
    try {
        return Response.json(await change());
    } catch (error) {
        if (error instanceof EditionsChangedError)
            return Response.json(
                { error: error.message, code: editionsChangedCode },
                { status: error.status },
            );
        if (error instanceof LibraryError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        console.error('Changing a wish failed:', error);
        return Response.json({ error: failure }, { status: 500 });
    }
}

/** Saves the wish that the body names, or changes its Formats. */
export async function PUT(
    request: Request,
    { params }: Context,
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success) return invalid('Invalid album ID.');
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return invalid('Invalid JSON.');
    }
    const wish = wishSaveSchema.safeParse(body);
    if (!wish.success)
        return invalid(wish.error.issues[0]?.message ?? 'Invalid wish.');
    if (wish.data.album && wish.data.album.id !== id.data)
        return invalid('Album ID does not match.');
    return answer(
        () => saveWish(id.data, wish.data),
        'The wish was not saved. Please retry.',
    );
}

/** Removes only the wish that the body names, or the fulfilled ones. */
export async function DELETE(
    request: Request,
    { params }: Context,
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success) return invalid('Invalid album ID.');
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return invalid('Invalid JSON.');
    }
    const removal = wishRemovalSchema.safeParse(body);
    if (!removal.success) return invalid('Invalid removal.');
    return answer(
        () =>
            'target' in removal.data
                ? removeWish(id.data, removal.data.target)
                : removeFulfilledWishes(id.data, removal.data.fulfilled),
        'Nothing was removed. Please retry.',
    );
}
