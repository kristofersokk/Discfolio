'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Album } from '../../../catalog/musicbrainz';
import {
    formatLabels,
    libraryChangeSchema,
    type OwnedFormat,
} from '../../../library/schemas';
import { AlbumArtwork } from '../../album-artwork';
import { readAlbum, readCatalogResponse } from '../../catalog-response';
import { readLibraryResponse, readSavedAlbum } from '../../library-response';

export function AlbumDetail({ id }: { id: string }) {
    const [album, setAlbum] = useState<Album | null>(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [saved, setSaved] = useState(false);
    const [formats, setFormats] = useState<OwnedFormat[]>([]);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [saveError, setSaveError] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setError('');
            try {
                const savedResponse = await fetch(
                    `/api/library/${encodeURIComponent(id)}`,
                    {
                        signal: controller.signal,
                    },
                );
                const savedAlbum = readSavedAlbum(
                    await readLibraryResponse(savedResponse),
                );
                if (controller.signal.aborted) return;
                if (savedAlbum) {
                    setSaved(true);
                    setFormats(savedAlbum.formats);
                    setAlbum(savedAlbum);
                } else {
                    const response = await fetch(
                        `/api/albums/${encodeURIComponent(id)}`,
                        {
                            signal: controller.signal,
                        },
                    );
                    const result = readAlbum(
                        await readCatalogResponse(response),
                    );
                    if (!controller.signal.aborted) setAlbum(result);
                }
            } catch (caught) {
                if (!controller.signal.aborted) {
                    setError(
                        caught instanceof Error
                            ? caught.message
                            : 'The album could not be loaded. Please retry.',
                    );
                }
            }
        }
        void load();
        return () => controller.abort();
    }, [id, attempt]);

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setMessage('');
        setSaveError('');
        const removing = saved && formats.length === 0;
        if (
            removing &&
            !window.confirm(
                'Remove this album from your Library? Its locally stored album metadata and corrections will be deleted.',
            )
        )
            return;
        const change = libraryChangeSchema.safeParse({
            mode: saved ? 'replace' : 'add',
            formats,
            confirmRemoval: removing,
        });
        if (!change.success) {
            setSaveError(
                change.error.issues[0]?.message ?? 'Invalid Library update.',
            );
            return;
        }
        setSaving(true);
        try {
            const response = await fetch(
                `/api/library/${encodeURIComponent(id)}`,
                {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(change.data),
                },
            );
            const result = readSavedAlbum(await readLibraryResponse(response));
            setSaved(result !== null);
            setFormats(result?.formats ?? []);
            if (result) setAlbum(result);
            setMessage(
                result ? 'Library updated.' : 'Album removed from Library.',
            );
        } catch (caught) {
            setSaveError(
                caught instanceof Error
                    ? caught.message
                    : 'Library update failed.',
            );
        } finally {
            setSaving(false);
        }
    }

    return (
        <section className='album-detail'>
            <Link className='back-link' href='/search'>
                Back to search
            </Link>
            {' · '}
            <Link className='back-link' href='/'>
                Library
            </Link>
            {album ? (
                <>
                    <AlbumArtwork key={album.id} id={album.id} />
                    <h1>{album.title}</h1>
                    <p className='muted'>
                        {album.artist}
                        {album.year ? ` · ${album.year}` : ''}
                    </p>
                    <form className='collection-form' onSubmit={save}>
                        <fieldset disabled={saving}>
                            <legend>
                                {saved
                                    ? 'Edit owned formats'
                                    : 'Add to Library'}
                            </legend>
                            <p className='muted'>
                                Digital means owned or downloaded music, not
                                streaming access alone.
                            </p>
                            <div className='format-options'>
                                {(
                                    Object.keys(formatLabels) as OwnedFormat[]
                                ).map((format) => (
                                    <label key={format}>
                                        <input
                                            type='checkbox'
                                            checked={formats.includes(format)}
                                            onChange={(event) =>
                                                setFormats((current) =>
                                                    event.target.checked
                                                        ? [...current, format]
                                                        : current.filter(
                                                              (item) =>
                                                                  item !==
                                                                  format,
                                                          ),
                                                )
                                            }
                                        />{' '}
                                        {formatLabels[format]}
                                    </label>
                                ))}
                            </div>
                            <button className='button' type='submit'>
                                {saved ? 'Save changes' : 'Add to Library'}
                            </button>
                        </fieldset>
                        {saveError && (
                            <p className='search-status' role='alert'>
                                {saveError}
                            </p>
                        )}
                        {message && (
                            <p className='search-status' role='status'>
                                {message}
                            </p>
                        )}
                    </form>
                </>
            ) : error ? (
                <div className='search-status' role='alert'>
                    <p>{error}</p>
                    <button
                        className='button secondary-button mt-4'
                        type='button'
                        onClick={() => setAttempt((value) => value + 1)}
                    >
                        Retry
                    </button>
                </div>
            ) : (
                <p className='search-status' role='status'>
                    Loading album...
                </p>
            )}
        </section>
    );
}
