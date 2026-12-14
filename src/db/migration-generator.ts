import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { TSMigrationGenerator } from '@mikro-orm/migrations';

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
        const generated = this.generateMigrationFile(className, diff);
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
