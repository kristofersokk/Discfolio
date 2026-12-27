import type { AlbumLink, EditionSelection } from '@/library/schemas';

/**
 * What an Edition's card says about the Releases that its Copies and wishes
 * name and that other Albums list now: a heading, a sentence such as "Your
 * Copy’s Release is now on another Album.", and those Albums.
 */
export function movedReleasesNote(
    moved: EditionSelection['movedReleases'],
): { heading: string; text: string; albums: AlbumLink[] } | null {
    if (!moved.length) return null;
    const albums = [
        ...new Map(moved.map(({ album }) => [album.id, album])).values(),
    ];
    const copies = moved.reduce((total, entry) => total + entry.copies, 0);
    const wishes = moved.reduce((total, entry) => total + entry.wishes, 0);
    const owners = [
        ...(copies ? [copies === 1 ? 'Copy’s' : 'Copies’'] : []),
        ...(wishes ? [wishes === 1 ? 'wish’s' : 'wishes’'] : []),
    ].join(' and ');
    const several = moved.length > 1;
    return {
        heading: several ? 'Releases moved' : 'Release moved',
        text: `Your ${owners} ${several ? 'Releases are' : 'Release is'} now on ${albums.length > 1 ? 'other Albums' : 'another Album'}.`,
        albums,
    };
}
