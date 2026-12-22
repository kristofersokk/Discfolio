import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { TSMigrationGenerator } from '@mikro-orm/migrations';

export const TABLE_CHECKS: Record<string, string[]> = {
    editions: [
        "check (`kind` in ('standard', 'named', 'collector', 'expanded', 'unknown'))",
    ],
    copies: [
        "check (`format` is null or `format` in ('vinyl', 'cd', 'digital', 'cassette'))",
        'check (`release_id` is null or `format` is null)',
        'check (`release_id` is not null or `format` is not null)',
    ],
    wishlist_selections: [
        "check (json_valid(`formats`) and json_type(`formats`) = 'array')",
    ],
};

function normalizeSql(sql: string): string {
    return sql.toLowerCase().replace(/[`"\s]/gu, '');
}

function preserveTableChecks(sql: string): string {
    const table =
        /^(\s*create\s+table\s+(?:if\s+not\s+exists\s+)?[`"]([^`"]+)[`"]\s*\()([\s\S]*)(\)\s*;?\s*)$/iu.exec(
            sql,
        );
    if (!table) return sql;
    const baseName = table[2]!.replace(/__temp_alter$/u, '').toLowerCase();
    const checks = TABLE_CHECKS[baseName];
    if (!checks) return sql;

    const body = table[3]!;
    const normalizedBody = normalizeSql(body);
    const missingChecks = checks.filter(
        (check) => !normalizedBody.includes(normalizeSql(check)),
    );
    if (!missingChecks.length) return sql;

    return `${table[1]}${body.trimEnd()}, ${missingChecks.join(', ')}${table[4]}`;
}

export class NumberedMigrationGenerator extends TSMigrationGenerator {
    override async generate(
        diff: { up: string[]; down: string[] },
        path?: string,
        name?: string,
    ): Promise<[string, string]> {
        if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(name)) {
            throw new Error(
                'Provide a lowercase, hyphen-separated migration description with --name.',
            );
        }
        if (this.options.emit !== 'ts') {
            throw new Error('Discfolio migrations must be TypeScript files.');
        }
        const outputPath = path ?? this.options.pathTs ?? this.options.path;
        if (!outputPath)
            throw new Error('Migration output path is not configured.');
        const directory = resolve(
            this.driver.config.get('baseDir'),
            outputPath,
        );
        await mkdir(directory, { recursive: true });
        const files = await readdir(directory);
        const indexes = files.flatMap((file) => {
            const match = /^(\d{3})-.*\.[cm]?[jt]s$/u.exec(file);
            return match ? [Number(match[1])] : [];
        });
        const index = Math.max(0, ...indexes) + 1;
        if (index > 999) throw new Error('Migration index exceeds 999.');
        const prefix = String(index).padStart(3, '0');
        const fileName = `${prefix}-${name}.ts`;
        const className = `Migration${prefix}${name
            .split('-')
            .map((part) => part[0]!.toUpperCase() + part.slice(1))
            .join('')}`;
        const checkedDiff = {
            up: diff.up.map(preserveTableChecks),
            down: diff.down.map(preserveTableChecks),
        };
        const generated = this.generateMigrationFile(className, checkedDiff);
        const defaultName = `override name = '${className}';`;
        if (!generated.includes(defaultName)) {
            throw new Error('Unexpected MikroORM migration template.');
        }
        const code = generated.replace(
            defaultName,
            `override name = '${prefix}-${name}';`,
        );
        await writeFile(resolve(directory, fileName), code, { flag: 'wx' });
        return [code, fileName];
    }
}
