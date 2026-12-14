import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../../../db/config.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        await orm.em.getConnection().execute('PRAGMA schema_version');
    } finally {
        await orm.close();
    }

    return Response.json({ status: 'ok' });
}
