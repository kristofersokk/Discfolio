import { z } from 'zod';
import { artistLinks } from './artist-links.ts';
import { askMediaWiki, readAnswer, wikidataItem } from './wikimedia.ts';

const WIKIPEDIA_URL = 'https://en.wikipedia.org/';
/**
 * Every opening of the page gets the text, so it has a limit. Of 20 well-known
 * musicians the longest introduction has 4,306 characters. One above the limit
 * is likely the whole text of an article without headings.
 */
const MAX_TEXT_LENGTH = 20_000;

/** The introduction of the Artist's article in the English Wikipedia. */
export type ArtistDescription = {
    /** Plain text as Wikipedia sent it, with a line for each paragraph. */
    text: string;
    /** The article's title. */
    title: string;
    /** The article's address. */
    url: string;
};

const articleAnswer = z.object({
    query: z.object({
        pages: z.tuple([
            z.union([
                z.object({ missing: z.literal(true) }),
                z.object({ invalid: z.literal(true) }),
                z.object({
                    title: z.string(),
                    extract: z.string(),
                    canonicalurl: z
                        .url()
                        .startsWith('https://en.wikipedia.org/wiki/'),
                }),
            ]),
        ]),
    }),
});

/**
 * The introduction of an article, or null when there is no such article or it
 * has none, as one that redirects to another subject. One that is too long
 * counts as none, because the licence does not let it be cut off unsaid. Throws
 * when Wikipedia failed.
 */
async function introduction(title: string): Promise<ArtistDescription | null> {
    const answer = await askMediaWiki(
        process.env.DISCFOLIO_WIKIPEDIA_URL ?? WIKIPEDIA_URL,
        {
            action: 'query',
            format: 'json',
            formatversion: '2',
            prop: 'extracts|info',
            exintro: '1',
            explaintext: '1',
            inprop: 'url',
            titles: title,
        },
    );
    if (answer === null) return null;
    const [page] = readAnswer(articleAnswer, answer, 'Wikipedia').query.pages;
    if (
        !('extract' in page) ||
        page.extract.trim() === '' ||
        page.extract.length > MAX_TEXT_LENGTH
    )
        return null;
    return { text: page.extract, title: page.title, url: page.canonicalurl };
}

/**
 * The Artist's description, or null when it has none: no Wikidata item that
 * names the Artist's MusicBrainz ID, no English article, or no introduction.
 * Throws when a service failed and no other item led to a description.
 */
export async function loadArtistDescription(
    id: string,
): Promise<ArtistDescription | null> {
    const failures: unknown[] = [];
    const { links, incomplete } = await artistLinks(id);
    if (incomplete)
        failures.push(new Error('MusicBrainz sent a link that is unreadable.'));
    for (const { type, resource } of links) {
        if (type !== 'wikidata') continue;
        try {
            const item = await wikidataItem(resource, id);
            if (!item) continue;
            if (item.article === undefined)
                throw new Error('Wikidata did not say which articles exist.');
            const description =
                item.article === null ? null : await introduction(item.article);
            if (description) return description;
        } catch (error) {
            failures.push(error);
        }
    }
    if (failures.length)
        throw new Error('Artist description could not be loaded.', {
            cause: failures[0],
        });
    return null;
}
