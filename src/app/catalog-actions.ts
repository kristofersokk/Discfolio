import type { CatalogRelease } from '../library/schemas';

type MusicBrainzEntity = 'artist' | 'release-group' | 'release';

export function musicBrainzUrl(entity: MusicBrainzEntity, id: string): string {
    return `https://musicbrainz.org/${entity}/${encodeURIComponent(id)}`;
}

export function albumRefreshMenuActions({
    hasMembership,
    refreshingAlbum,
    refreshingReleases,
}: {
    hasMembership: boolean;
    refreshingAlbum: boolean;
    refreshingReleases: boolean;
}) {
    return [
        ...(hasMembership
            ? [
                  {
                      action: 'metadata' as const,
                      label: 'Refresh album metadata',
                      disabled: refreshingAlbum,
                  },
              ]
            : []),
        {
            action: 'releases' as const,
            label: 'Refresh releases',
            disabled: refreshingReleases,
        },
    ];
}

export function editionReleases(
    releases: CatalogRelease[],
    edition: { editionId: string | null; standard: boolean },
): CatalogRelease[] {
    return releases.filter(
        (release) =>
            !release.uncertain &&
            (edition.standard
                ? release.standard
                : edition.editionId !== null &&
                  release.editionId === edition.editionId),
    );
}
