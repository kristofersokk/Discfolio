import assert from 'node:assert/strict';
import { test } from 'node:test';

const { checkSubject } = (await import(
    new URL('../scripts/commit-subject.mjs', import.meta.url).href
)) as typeof import('../scripts/commit-subject.mjs');

const inEpic36 = ['docs/epics/36-ci-results/issues/06-check.md'];
const inTwoEpics = [...inEpic36, 'docs/epics/27-artist-images/map.md'];

test('a commit that changes an epic folder starts with the number of that epic', () => {
    for (const subject of [
        '36: Claim epic 36',
        '36/06: Check commit subjects',
        '36/06: Subject\n\nBody text\n',
    ])
        assert.equal(checkSubject(subject, inEpic36), undefined, subject);
});

test('any other subject is refused with the expected form', () => {
    for (const subject of [
        'Claim epics 36, 32 and 24',
        '27: Another epic',
        '27/36: Another epic with this number as its ticket',
        '36:No space',
        '36 : A space before the colon',
        '136: Another number',
        '36/: No ticket number',
        '36/06 No colon',
        '36: ',
        'Subject\n\n36: Only in the body',
    ])
        assert.match(
            checkSubject(subject, inEpic36) ?? '',
            /"36: ".*"36\/MM: "/u,
            subject,
        );
});

test('one of several changed epics is enough, and a refusal names them all', () => {
    assert.equal(checkSubject('36: Triage', inTwoEpics), undefined);
    assert.equal(checkSubject('27/02: Triage', inTwoEpics), undefined);
    const refusal = checkSubject('24: Triage', inTwoEpics) ?? '';
    assert.match(refusal, /"27: "/u);
    assert.match(refusal, /"36: "/u);
});

test('a refusal says that the own epic can be listed with a changed one', () => {
    assert.match(
        checkSubject('40/02: Triage', inEpic36) ?? '',
        /your own epic can be listed too, such as "40, 12: "/iu,
    );
});

test('a list or range of epics is accepted when it has a changed epic', () => {
    for (const subject of [
        '28, 36: Add the retro findings as tickets',
        '36, 28: Add the retro findings as tickets',
        '30-31, 36: Triage',
        '35-37: Triage',
        '36-38: Triage',
        '16-18, 23, 34-36: Triage',
        'fixup! 28, 36: Triage',
    ])
        assert.equal(checkSubject(subject, inEpic36), undefined, subject);
    assert.equal(
        checkSubject('01-15: Triage', ['docs/epics/09-search/map.md']),
        undefined,
    );
});

test('a list or range without a changed epic, or in another form, is refused', () => {
    for (const subject of [
        '28, 30: Triage',
        '30-35, 37: Triage',
        '37-35: A range backwards',
        '28,36: No space after the comma',
        '28 36: No comma',
        '28, 36, : A comma too many',
        '28, 36/06: A ticket in a list',
        '35-: No end',
        '28, 36:No space',
        '28, 36: ',
    ])
        assert.match(
            checkSubject(subject, inEpic36) ?? '',
            /"36: ".*"36\/MM: ".*list.*"28, 30: ".*"21-22, 24: "/u,
            subject,
        );
});

test('a commit that changes no epic folder is not checked', () => {
    for (const files of [
        [],
        ['src/app/page.tsx'],
        ['docs/epics/map.md'],
        ['docs/epics/36-notes.md'],
        ['tests/docs/epics/36-ci-results/map.md'],
    ])
        assert.equal(checkSubject('Any subject', files), undefined);
});

test('the subjects Git writes itself count by the subject they contain', () => {
    for (const subject of [
        'fixup! 36/06: Check',
        'squash! fixup! 36/06: Check',
        'amend! 36/06: Check',
        'Revert "36/06: Check"',
        'Reapply "36/06: Check"',
    ])
        assert.equal(checkSubject(subject, inEpic36), undefined, subject);
    for (const subject of ['fixup! Check', 'Revert "27: Check"'])
        assert.notEqual(checkSubject(subject, inEpic36), undefined, subject);
});
