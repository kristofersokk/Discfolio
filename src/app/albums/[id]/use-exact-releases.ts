import { useEffect, useState } from 'react';
import { readLibraryResponse } from '@/app/library-response';
import { notifyError, useToasts } from '@/app/toasts';
import { releaseDateLabels } from '@/library/release-groups';
import {
    catalogReleasePageSchema,
    type CatalogRelease,
} from '@/library/schemas';

export type ExactReleases = ReturnType<typeof useExactReleases>;

/**
 * The Album's Releases that the Library dialog offers, loaded each time the
 * dialog opens, and which of its pickers show them.
 */
export function useExactReleases({
    albumId,
    dialogOpen,
    releaseRevision,
}: {
    albumId: string;
    dialogOpen: boolean;
    releaseRevision: number;
}) {
    const notify = useToasts();
    const [releases, setReleases] = useState<CatalogRelease[]>([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [isIncomplete, setIncomplete] = useState(false);
    const [openPickers, setOpenPickers] = useState<Record<number, boolean>>({});

    useEffect(() => {
        if (!dialogOpen) return;
        const controller = new AbortController();
        void (async () => {
            setLoading(true);
            setError('');
            try {
                let offset: number | null = 0;
                const found: CatalogRelease[] = [];
                let incomplete = false;
                do {
                    const response = await fetch(
                        `/api/albums/${encodeURIComponent(albumId)}/releases?offset=${offset}`,
                        { signal: controller.signal },
                    );
                    const page = catalogReleasePageSchema.parse(
                        await readLibraryResponse(response, 'Releases'),
                    );
                    found.push(...page.releases);
                    incomplete ||= page.incomplete;
                    offset = page.nextOffset;
                } while (offset !== null);
                if (!controller.signal.aborted) {
                    setReleases(found);
                    setIncomplete(incomplete);
                }
            } catch (caught) {
                if (!controller.signal.aborted) {
                    const message = notifyError(
                        notify,
                        caught,
                        'Releases could not be loaded.',
                    );
                    setError(message);
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        })();
        return () => controller.abort();
    }, [albumId, dialogOpen, releaseRevision, attempt, notify]);

    /** The date each Release shows: its year, or month and year when Releases of its Edition share the year. */
    const dates = new Map<string, string>();
    for (const edition of new Set(releases.map((r) => r.editionId)))
        for (const [id, label] of releaseDateLabels(
            releases.filter((release) => release.editionId === edition),
        ))
            dates.set(id, label);

    return {
        releases,
        dates,
        loading,
        error,
        /** Whether Release discovery may still find more. */
        incomplete: isIncomplete,
        /** By the index of its draft row; unset until it was opened or closed. */
        openPickers,
        showPicker(index: number, open: boolean) {
            setOpenPickers((current) => ({ ...current, [index]: open }));
        },
        /** Loads the Releases again, for pickers that start anew. */
        restart() {
            setOpenPickers({});
            setAttempt((value) => value + 1);
        },
    };
}
