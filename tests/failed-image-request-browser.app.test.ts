import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Route } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';
import { readUntil } from './support/read-until.ts';

type Answer = NonNullable<Parameters<Route['fulfill']>[0]>;

// A demo Library Album with several Releases, and a demo Artist.
const albumId = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
const artistId = '1ee18fb3-18a6-4c7f-8ba0-bc41cdd0462e';

/** The answers that an image component does not use. */
const unused: { name: string; answer: Answer; missing?: true }[] = [
    {
        name: 'an error',
        answer: { status: 503, json: { error: 'Offline for now.' } },
    },
    {
        name: 'a 404',
        answer: { status: 404, json: { error: 'No image.' } },
        missing: true,
    },
    {
        name: 'not an image',
        answer: { contentType: 'text/html', body: '<p>Not an image</p>' },
    },
];

test(
    'an image component cancels the body of an answer that it does not use',
    { timeout: 180_000 },
    (t) =>
        withDemoApp('failed-image-request', async (base, page) => {
            // Records, for each image request, whether the page cancelled the
            // body of its answer.
            await page.addInitScript(() => {
                const answers: { url: string; cancelled: boolean }[] = [];
                Object.assign(window, { imageAnswers: answers });
                const request = window.fetch;
                window.fetch = async (input, init) => {
                    const response = await request(input, init);
                    const { body } = response;
                    const url = String(
                        input instanceof Request ? input.url : input,
                    );
                    if (
                        body &&
                        /\/api\/(?:artists|albums|releases)\/[^/]+\/(?:image|artwork)/u.test(
                            url,
                        )
                    ) {
                        const answer = { url, cancelled: false };
                        answers.push(answer);
                        const cancel = body.cancel.bind(body);
                        body.cancel = (reason) => {
                            answer.cancelled = true;
                            return cancel(reason);
                        };
                    }
                    return response;
                };
            });
            const answers = async (url: RegExp) => {
                const all = await page.evaluate(
                    () =>
                        (
                            window as unknown as {
                                imageAnswers: {
                                    url: string;
                                    cancelled: boolean;
                                }[];
                            }
                        ).imageAnswers,
                );
                return all.filter((answer) => url.test(answer.url));
            };

            for (const component of [
                {
                    name: 'Artist image',
                    pattern: '**/api/artists/*/image',
                    url: /\/api\/artists\//u,
                    path: `/artists/${artistId}`,
                    missing: 'Artist image missing',
                    frame: /Artist image$/u,
                    failure: 'Artist image could not be loaded.',
                    answers: [
                        ...unused,
                        {
                            name: 'an image with no readable credit',
                            answer: {
                                contentType: 'image/png',
                                body: 'image',
                            },
                        },
                    ],
                },
                {
                    name: 'Release cover',
                    pattern: '**/api/releases/*/artwork*',
                    url: /\/api\/releases\//u,
                    path: `/albums/${albumId}`,
                    missing: 'Release cover missing',
                    // The Album artwork above can show the same failure.
                    frame: /Release artwork$/u,
                    failure: 'Artwork could not be loaded.',
                    answers: unused,
                },
                {
                    name: 'Album artwork',
                    pattern: '**/api/albums/*/artwork*',
                    url: /\/api\/albums\//u,
                    path: `/albums/${albumId}`,
                    missing: 'Album cover missing',
                    frame: 'Album artwork',
                    failure: 'Artwork could not be loaded.',
                    answers: unused,
                },
            ])
                for (const { name, answer, ...rest } of component.answers)
                    await t.test(`${component.name}: ${name}`, async () => {
                        await page.unrouteAll();
                        await page.route(component.pattern, (route) =>
                            route.fulfill(answer),
                        );
                        await page.goto(`${base}${component.path}`);
                        await (
                            'missing' in rest
                                ? page.getByRole('img', {
                                      name: component.missing,
                                  })
                                : page
                                      .getByRole('group', {
                                          name: component.frame,
                                      })
                                      .getByText(component.failure)
                        )
                            .first()
                            .waitFor();
                        const seen = await readUntil(
                            () => answers(component.url),
                            (all) => all.every(({ cancelled }) => cancelled),
                            2000,
                        );
                        assert.ok(seen.length > 0);
                        assert.deepEqual(
                            seen.filter(({ cancelled }) => !cancelled),
                            [],
                        );
                    });
        }),
);
