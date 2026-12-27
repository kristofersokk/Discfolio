import { cn } from '@/lib/utils';

const kinds = {
    cover: { label: 'Cover image missing', glyph: 'disc' },
    album: { label: 'Album cover missing', glyph: 'disc' },
    release: { label: 'Release cover missing', glyph: 'disc' },
    artist: { label: 'Artist image missing', glyph: 'person' },
} as const;

/**
 * The placeholder for an image that does not exist: a quiet stroke glyph (a
 * disc for covers, a person for Artist portraits), about 34% of the box
 * (16-72px). Covers have the darker page colour, so that they show as a square
 * on a card; portraits have the surface fill, as they sit on the page. It fills
 * its parent and has no visible text; the screen reader name says which image
 * is missing.
 */
function MissingImage({
    kind = 'cover',
    className,
}: {
    kind?: keyof typeof kinds;
    className?: string;
}) {
    const { label, glyph } = kinds[kind];
    return (
        <div
            data-slot='missing-image'
            role='img'
            aria-label={label}
            className={cn(
                'missing-image',
                kind === 'artist' ? 'bg-surface' : 'bg-background',
                className,
            )}
        >
            <svg
                aria-hidden='true'
                viewBox='0 0 24 24'
                fill='none'
                strokeWidth='1.4'
                strokeLinecap='round'
                className='missing-image-glyph stroke-current'
            >
                {glyph === 'disc' ? (
                    <>
                        <circle cx='12' cy='12' r='9.5' />
                        <circle cx='12' cy='12' r='3' />
                    </>
                ) : (
                    <>
                        <circle cx='12' cy='8' r='4.5' />
                        <path d='M3.5 21.5c0-5 3.8-7.5 8.5-7.5s8.5 2.5 8.5 7.5' />
                    </>
                )}
            </svg>
        </div>
    );
}

export { MissingImage };
