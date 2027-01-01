import { realCatalogFixtures } from './real-catalog-fixtures.ts';

type OwnedFormat = 'vinyl' | 'cd' | 'digital' | 'cassette';

type PreviewReleaseCase =
    | 'standard'
    | 'deluxe'
    | 'expanded'
    | 'limited-placeholder'
    | 'gatefold-placeholder'
    | 'box-set'
    | 'multiformat';

type PreviewArtExpectation = 'available' | 'missing';

export type PreviewAlbum = {
    id: string;
    title: string;
    firstReleaseDate: string;
    primaryType: 'Album';
    artistId: string | null;
    artistName: string;
    ownedFormat: OwnedFormat;
    wishlistFormats: OwnedFormat[];
    libraryReleaseId: string | null;
    wishlistReleaseId: string | null;
};

export type PreviewArtist = {
    id: string;
    name: string;
    disambiguation: string | null;
    type: string | null;
    country: string | null;
};

export type PreviewRelease = {
    id: string;
    albumId: string;
    title: string;
    status: string | null;
    date: string | null;
    country: string | null;
    /** Where else it came out on the same date. */
    otherCountries?: string[];
    formats: string[];
    /**
     * Per disc, in the order of `formats`: its title and the MusicBrainz
     * recordings on its tracks. Discs are listed without tracks when absent.
     */
    tracklist?: { title: string | null; recordings: string[] }[];
    /** What tells the Release apart, as MusicBrainz lists it; unknown when absent. */
    identification?: {
        packaging: string;
        disambiguation: string;
        /** Empty when the Release has none; null while unknown. */
        barcode: string | null;
        labels: {
            id: string;
            name: string;
            catalogNumber: string | null;
        }[];
        quality: 'low' | 'normal' | 'high';
    };
    case: PreviewReleaseCase;
    sourceUrl: string;
    artwork: PreviewArtExpectation;
};

const ownedFormats: OwnedFormat[] = ['vinyl', 'cd', 'digital', 'cassette'];
const humanReSourcesId = 'c4f89a2b-8b94-4557-947a-75dc25b0a655';
const rayeId = '8be564c3-dfba-440b-af8c-4ffbceeef45e';
// Recordings of THIS MUSIC MAY CONTAIN HOPE., as MusicBrainz lists them on
// its vinyl sides; every Release of the Album has the same 17.
const hopeActsOneAndTwo = [
    '87f2c4a5-38f0-4696-a209-9859c834b60e',
    '704af354-e3f0-45e2-92e9-7c84b5c66b04',
    '72ac3944-dcbe-4fd2-a486-934eef5ba9ae',
    '16c59191-53ab-42c7-9840-cb22b750e1f5',
    '8e5dd210-743f-4fd8-94c7-b2f23a7d8da6',
    '9359a321-0ab5-4d5b-b2c0-d315833db7a1',
    '4b71a192-ece1-4faf-8003-8b04643cac3a',
    '65593cc9-f3d4-4845-9e2b-aae16c4a21bd',
];
const hopeActsThreeAndFour = [
    '1bf257a3-ff32-4cde-a9a5-d37dd0c0b99d',
    'e7716dc1-66a2-4870-ac39-1553b76467fb',
    '78149772-074c-4bef-92ec-5fd8739f8d27',
    'ded96e06-6cb4-40f1-8fb4-1e86f62359f8',
    '8493b88b-faf1-4735-b329-2366ad52b955',
    '421ccc2b-98d8-426a-9bca-aa4902dd664b',
    'b08cf70d-03ab-410b-973b-731985502135',
    '10a0dfe7-ccf1-4921-a75e-c8cc6ab6fc36',
    '138ac86c-bad9-40b2-8064-27d1728bca0c',
];

// Recordings of Full Circle, as MusicBrainz lists them on its CD; the
// Deluxe digital Release adds "Take 1".
const fullCircleRecordings = [
    'bb3c484d-b34d-48dd-bc9a-355385f33858',
    '0d3dd361-3159-487c-915c-19e897caf246',
    '0f12dd38-1b71-4c2e-8645-16a4f4c30b23',
    'c6361244-b2db-4009-bf9e-8ec61bab1e4e',
    'd68a28b6-5095-4dfb-972d-db261efd2080',
    '897dce58-a9a8-4613-9f28-2c59f490c854',
    '02d0fc03-616f-4340-9bf1-72a63142bd96',
    '103ce3b2-a863-423d-b7fe-1d0ffbb7f7a8',
    '24aea253-5e95-4705-96a4-fc2d010af09a',
    'cce17215-8904-4773-8c76-5b87e3a4c64f',
    'f1eb58c5-df70-45a3-a729-0105ad004282',
];

// Recordings of No Jacket Required, as MusicBrainz lists them on its LP. Its
// 1985 CDs add "We Said Hello Goodbye"; the 2016 deluxe reissue adds a disc
// of live tracks and demos, "Extra Large Jacket Required".
const noJacketRequiredRecordings = [
    '17720dfe-9f3f-4761-be56-04f7f269968c',
    '10caea12-6105-44fb-bb07-f3a801646f70',
    '63899841-2e72-4810-b8e6-db71c467cb90',
    '577f6059-017e-4932-9b59-83fff90d5ce1',
    '631c12f0-acee-469c-bfc8-9f0a43ec5902',
    '89e7ffa8-932d-4dce-8067-d17af2f170f5',
    'dad2815b-0569-45cc-bc4f-3e24d88c33f1',
    '357b9ae6-c3fc-441f-ad63-b7a331068002',
    '960d78dd-2334-4980-92bc-3843d4636c13',
    'e1b5e3d1-e03c-4255-b05e-237f69872f28',
];
const weSaidHelloGoodbye = 'a7913d37-6780-4f26-99d0-8846574186eb';
const extraLargeJacketRequired = [
    '47a67aef-150d-49e3-9a81-8c8a9c6b489d',
    '347cd318-b5ef-45da-b13f-4e34a8e74727',
    '8ccaad75-3cbb-4c81-816d-419792f3e1be',
    'c2a6e94d-315c-436c-bdce-530d35f1ef06',
    '0e50a0e4-8275-40e8-b804-8a4353be57b7',
    '29462793-bd27-4dda-971a-81be404ee719',
    '5578148a-7fd4-48f3-ac14-b576b5ad779b',
    '3932b1d0-fa72-4974-b1ef-ab3e5c152584',
    '01e2a323-3d3f-4de3-86af-15438fed15e9',
    '146c685c-164b-4ce9-8661-3b0ee98d55e6',
    '2b6db0a1-2fa6-4035-87b2-0dfc1a6a67f4',
    '91d88c12-e6ea-4d37-a196-06dbc9cb9f46',
    '22c1136e-6d5a-487a-9ad7-3f38f9d64cc5',
];
// Recordings of Girls Aloud's Ten, as MusicBrainz lists them on its CD; the
// deluxe edition adds a second CD, and its limited box set two DVDs as well.
const tenRecordings = [
    'b4be7f77-bb4d-46ac-931a-1fe0f8b16a9e',
    'b896292e-ea21-41c0-92d6-81f4bcb7fe58',
    '76e50dcc-224a-4916-834c-f58884882e3e',
    '603ed470-8198-43d6-99cb-a6d11682ac9d',
    '791aff5e-6c6a-4465-b493-cfab919e8517',
    'c1e9b28d-3971-40c0-9eba-5899a8b02fec',
    'df120998-2342-4069-b3ee-0c05a7cd35a9',
    'bb624c65-8235-4795-95c1-77f728c99aa7',
    '228c23e4-7c51-434a-b69e-c779039285da',
    'f2d38460-80d3-437c-9028-2f4da70c370c',
    '0d24b6de-9aa2-461a-9a62-daadf060749a',
    '6880e0dd-ac32-4182-81d2-37f2931b58e2',
    'd2e36fe3-6f6f-4f53-90ff-93fdd2a8e054',
    'a5f1869f-4dcd-4699-b0c6-e86356484c4f',
    'fcd21990-8edd-4ea8-92f0-66384db7d802',
    '6c4dc807-4073-4b0a-88e1-1cf6cb993413',
    '64f3fb2f-614a-446c-8504-0552b8243a27',
    '4e2edf87-5df7-42ae-8907-5e9072f0f817',
];
const tenDeluxeDisc = [
    '30848843-b693-4168-b68c-1206fa607c97',
    '88af52de-9ac6-4ed6-9868-c9eded018d59',
    '09eb8543-971e-4af9-956e-f87b154b4cc3',
    '8e24f98e-55d3-4d88-b288-9d820ad29623',
    '43123610-7812-46c5-86fd-b468fff32733',
    '82008d89-5a95-4771-a6fb-431fe1e5bd8e',
    '2b71dc7c-5d98-4c09-b635-292dfd9689eb',
    'f464991d-0f16-4166-97be-c26e02399b22',
    'ddfc090a-5459-4ed3-8cbf-b0fd5c165ed5',
    '63097ce2-18e4-4499-b080-ed9787861973',
];
const tenPassionsPartOne = [
    '5bc4d4f0-d856-4233-9ad6-8f197cc72839',
    'd78954b5-87d1-471a-9251-81871b953ae0',
];
const tenPassionsPartTwo = [
    '11fcde2f-8c7d-484b-8bd7-3a61c92faca2',
    '7e681bba-8a6f-4164-bb54-55972d648b59',
];
// Recordings of Utgard, the same on its CD, digital and vinyl Releases.
const utgardRecordings = [
    'ab3aab3a-f430-4dd5-a9f3-1996d6457a52',
    'd8deb01b-3c49-43ad-8864-4ee84ac2e131',
    '593bc12b-49a8-4e1e-9f42-a88df662766a',
    '0913df5f-14b7-4ee1-975a-0b617da5591c',
    '113ef666-3cdc-45e3-a98c-dd1ec08d2620',
    '75192fa1-7816-4ef0-a6c0-e257bb13afa2',
    '0c69e45e-3ed6-4966-9d8f-ab487cdb4531',
    '55cea44e-268a-403a-ab77-f68d57a3708e',
    'd06aae9d-8a10-4e75-92a6-d5cd1e33f935',
];

// The recordings of The Shins' Port of Morrow: on every Release, on the second CD
// of the 2-CD Release, and at the end of the digital one.
const portOfMorrowRecordings = [
    '0aa89583-8d2a-4af9-bfa6-8d271f604003',
    'fa82feef-3ebe-444b-a44a-73d3b966bcc4',
    '64b181da-8352-487d-b8d7-402343c61702',
    '2d6a8fe7-1c7f-41e5-b9e2-4adc3fb78b28',
    'c78be18b-bf24-432a-be04-09da151620da',
    '7fc3be63-3ee7-4339-b28a-97e56d5128a1',
    '2e468891-662b-470a-8a36-dde1fbb0aa66',
    '4838f290-f026-4b05-9743-3d25b019f8e9',
    '1bd13602-e1a4-472c-8a2f-edea810924f6',
    'f12f99ab-c9b2-4d93-a28b-b2ea92d91c2b',
];
const portOfMorrowAcousticEp = [
    'b3bfa2b3-8c2e-4fdb-847c-c1887a59b5b6',
    'ea534700-a747-455c-9aa6-c4c0116b3f1d',
    '17f37e7c-b3f1-41af-b2a7-056e365cc4b0',
    'ae6fd6de-19cd-4923-97cc-1e8e1336e769',
];
const portOfMorrowDownloads = [
    '9a16bed3-523b-4662-9302-fec81334f1ee',
    '12faffb6-0b2f-4813-af74-d04fa4ccec7a',
    '174c323a-eaa0-48b3-a8c7-676be744e1d9',
    '3726a990-0dc2-4846-afe0-efeedda095d1',
];
const columbiaId = '011d1192-6f65-45bd-85c4-0400dd45693e';
const auralApothecaryId = '5e0e3124-1e42-4f49-bfda-31918e472927';

export const previewReleases: PreviewRelease[] = [
    {
        id: 'ef2dba2a-e41f-4ba3-bff8-8287534facf0',
        albumId: 'ae1ff272-3682-4e39-8f9b-2a9eb30eddc3',
        title: 'THIS MUSIC MAY CONTAIN HOPE.',
        status: 'Official',
        date: '2026-03-27',
        country: 'XE',
        formats: ['12" Vinyl', '12" Vinyl'],
        tracklist: [
            {
                title: 'Act I (Autumn) / Act II (Winter)',
                recordings: hopeActsOneAndTwo,
            },
            {
                title: 'Act III (Spring) / Act IV (Summer)',
                recordings: hopeActsThreeAndFour,
            },
        ],
        identification: {
            packaging: 'Gatefold Cover',
            disambiguation: 'marigold yellow vinyl',
            barcode: '199806983331',
            labels: [
                {
                    id: humanReSourcesId,
                    name: 'Human Re Sources',
                    catalogNumber: 'TMMCHLP01',
                },
            ],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/ef2dba2a-e41f-4ba3-bff8-8287534facf0',
        artwork: 'available',
    },
    {
        id: 'f7d8f88a-752d-4a93-b5d1-520018ba8891',
        albumId: 'ae1ff272-3682-4e39-8f9b-2a9eb30eddc3',
        title: 'THIS MUSIC MAY CONTAIN HOPE.',
        status: 'Official',
        date: '2026-03-27',
        country: 'XE',
        formats: ['CD'],
        tracklist: [
            {
                title: null,
                recordings: [...hopeActsOneAndTwo, ...hopeActsThreeAndFour],
            },
        ],
        identification: {
            packaging: 'Jewel Case',
            disambiguation: '',
            barcode: '199806975411',
            labels: [
                {
                    id: humanReSourcesId,
                    name: 'Human Re Sources',
                    catalogNumber: '[none]',
                },
            ],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/f7d8f88a-752d-4a93-b5d1-520018ba8891',
        artwork: 'available',
    },
    {
        id: '8a503784-648b-4638-98f6-6d3ba624d198',
        albumId: 'e6c09cdc-f128-4c56-a00e-a1a1872947fb',
        title: 'Full Circle',
        status: 'Official',
        date: '2026-03-27',
        country: 'XW',
        formats: ['CD'],
        tracklist: [{ title: null, recordings: fullCircleRecordings }],
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/8a503784-648b-4638-98f6-6d3ba624d198',
        artwork: 'available',
    },
    {
        id: '85915680-f469-4ab7-bcc5-5c7a4fe7c50c',
        albumId: 'e6c09cdc-f128-4c56-a00e-a1a1872947fb',
        title: 'Full Circle (Deluxe)',
        status: 'Official',
        date: '2026-03-27',
        country: 'XW',
        formats: ['Digital Media'],
        tracklist: [
            {
                title: null,
                recordings: [
                    ...fullCircleRecordings,
                    'fb823aba-e6e2-475d-912e-ebc1b71cd2d5',
                ],
            },
        ],
        case: 'deluxe',
        sourceUrl:
            'https://musicbrainz.org/release/85915680-f469-4ab7-bcc5-5c7a4fe7c50c',
        artwork: 'available',
    },
    // MusicBrainz lists this Release's tracks, but the demo leaves them out
    // so that Full Circle also has an Unknown edition.
    {
        id: 'd52ac20b-83c9-4786-9a88-36f3e60307a0',
        albumId: 'e6c09cdc-f128-4c56-a00e-a1a1872947fb',
        title: 'Full Circle',
        status: 'Official',
        date: '2026-03-27',
        country: 'XW',
        formats: ['Digital Media'],
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/d52ac20b-83c9-4786-9a88-36f3e60307a0',
        artwork: 'available',
    },
    {
        id: '97b09a29-2740-4af8-86b1-d6750830681a',
        albumId: '565bc302-648b-4f0e-a866-1794d6fa2211',
        title: 'GIMME SOME TRUTH.',
        status: 'Official',
        date: '2020-10-09',
        country: 'US',
        formats: ['CD', 'CD'],
        case: 'multiformat',
        sourceUrl:
            'https://musicbrainz.org/release/97b09a29-2740-4af8-86b1-d6750830681a',
        artwork: 'available',
    },
    {
        id: '6c5a4490-af82-4ab7-840f-e65e6c922bc0',
        albumId: '565bc302-648b-4f0e-a866-1794d6fa2211',
        title: 'GIMME SOME TRUTH.',
        status: 'Official',
        date: '2020-10-09',
        country: 'XE',
        formats: ['CD', 'CD', 'Blu-ray'],
        case: 'multiformat',
        sourceUrl:
            'https://musicbrainz.org/release/6c5a4490-af82-4ab7-840f-e65e6c922bc0',
        artwork: 'available',
    },
    {
        id: 'ad793144-8175-4b82-89d2-fafab76389c5',
        albumId: '86b4651b-a6ea-3ac2-ba99-dcac079938d2',
        title: 'No Jacket Required',
        status: 'Official',
        date: '1985',
        country: 'AU',
        formats: ['Vinyl'],
        tracklist: [{ title: null, recordings: noJacketRequiredRecordings }],
        identification: {
            packaging: '',
            disambiguation: '',
            barcode: null,
            labels: [
                {
                    id: '9cb71385-b33b-465b-bec6-72de85b6a7e1',
                    name: 'WEA Records',
                    catalogNumber: '251699-1',
                },
            ],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/ad793144-8175-4b82-89d2-fafab76389c5',
        artwork: 'missing',
    },
    {
        id: 'fca1c583-6148-3ada-8eb5-a188ac08eb38',
        albumId: '86b4651b-a6ea-3ac2-ba99-dcac079938d2',
        title: 'No Jacket Required',
        status: 'Official',
        date: '1985-01-25',
        country: 'XE',
        formats: ['12" Vinyl'],
        tracklist: [{ title: null, recordings: noJacketRequiredRecordings }],
        identification: {
            packaging: 'Cardboard/Paper Sleeve',
            disambiguation: '',
            barcode: '022925169914',
            labels: [
                {
                    id: 'fe7ee819-e43e-4cb2-8e72-463879e4b3e7',
                    name: 'wea',
                    catalogNumber: '251 699-1',
                },
            ],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/fca1c583-6148-3ada-8eb5-a188ac08eb38',
        artwork: 'available',
    },
    {
        id: 'f7eb155b-2c24-4742-b53c-89ac38ca2098',
        albumId: '86b4651b-a6ea-3ac2-ba99-dcac079938d2',
        title: 'No Jacket Required',
        status: 'Official',
        date: '2016-04-15',
        country: 'GB',
        // Made up, for a row with several countries: MusicBrainz has only GB.
        otherCountries: ['DE', 'US'],
        formats: ['12" Vinyl'],
        tracklist: [{ title: null, recordings: noJacketRequiredRecordings }],
        identification: {
            packaging: '',
            disambiguation: '',
            barcode: '081227951894',
            labels: [
                {
                    id: '50c384a2-0b44-401b-b893-8181173339c7',
                    name: 'Atlantic',
                    catalogNumber: 'PCLP 85 081227951894',
                },
            ],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/f7eb155b-2c24-4742-b53c-89ac38ca2098',
        artwork: 'missing',
    },
    {
        id: '176c5bc0-304e-41be-8aee-6bffcd73b35d',
        albumId: '86b4651b-a6ea-3ac2-ba99-dcac079938d2',
        title: 'No Jacket Required',
        status: 'Official',
        date: '2020-10-09',
        country: 'XE',
        formats: ['12" Vinyl'],
        tracklist: [{ title: null, recordings: noJacketRequiredRecordings }],
        identification: {
            packaging: 'Cardboard/Paper Sleeve',
            disambiguation: 'limited edition, reissue, remastered, 180g',
            barcode: '081227951894',
            labels: [
                {
                    id: 'b393c927-d364-4cf7-96b7-63d4d4ada8b2',
                    name: 'Warner',
                    catalogNumber: '081227951894',
                },
                {
                    id: '50c384a2-0b44-401b-b893-8181173339c7',
                    name: 'Atlantic',
                    catalogNumber: 'PCLP 85 081227951894',
                },
            ],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/176c5bc0-304e-41be-8aee-6bffcd73b35d',
        artwork: 'available',
    },
    {
        id: '5302ea74-3f29-31ea-88f8-e3e47eb7b510',
        albumId: '86b4651b-a6ea-3ac2-ba99-dcac079938d2',
        title: 'No Jacket Required',
        status: 'Official',
        date: '1985-03-21',
        country: 'XE',
        formats: ['CD'],
        tracklist: [
            {
                title: null,
                recordings: [...noJacketRequiredRecordings, weSaidHelloGoodbye],
            },
        ],
        identification: {
            packaging: 'Jewel Case',
            disambiguation: 'on medium “2259‒51699‒2″',
            barcode: '022925169921',
            labels: [
                {
                    id: 'fe7ee819-e43e-4cb2-8e72-463879e4b3e7',
                    name: 'wea',
                    catalogNumber: '251 699-2',
                },
            ],
            quality: 'normal',
        },
        case: 'expanded',
        sourceUrl:
            'https://musicbrainz.org/release/5302ea74-3f29-31ea-88f8-e3e47eb7b510',
        artwork: 'available',
    },
    {
        id: '0136fad2-4d60-34c2-8fb6-f576cd5f9a18',
        albumId: '86b4651b-a6ea-3ac2-ba99-dcac079938d2',
        title: 'No Jacket Required',
        status: 'Official',
        date: '1985-04-17',
        country: 'US',
        formats: ['CD'],
        tracklist: [
            {
                title: null,
                recordings: [...noJacketRequiredRecordings, weSaidHelloGoodbye],
            },
        ],
        identification: {
            packaging: 'Jewel Case',
            disambiguation: 'made by JVC, Japan',
            barcode: '075678124020',
            labels: [
                {
                    id: '50c384a2-0b44-401b-b893-8181173339c7',
                    name: 'Atlantic',
                    catalogNumber: '7 81240-2',
                },
            ],
            quality: 'normal',
        },
        case: 'expanded',
        sourceUrl:
            'https://musicbrainz.org/release/0136fad2-4d60-34c2-8fb6-f576cd5f9a18',
        artwork: 'available',
    },
    {
        id: 'cba57500-1e0b-4977-8cca-ce5d1a686753',
        albumId: '86b4651b-a6ea-3ac2-ba99-dcac079938d2',
        title: 'No Jacket Required',
        status: 'Official',
        date: '2011-01-11',
        country: 'US',
        formats: ['Digital Media'],
        tracklist: [
            {
                title: null,
                recordings: [...noJacketRequiredRecordings, weSaidHelloGoodbye],
            },
        ],
        identification: {
            packaging: 'None',
            disambiguation: 'mastered for iTunes',
            barcode: '603497879700',
            labels: [
                {
                    id: 'c4f2cf49-b57c-4cc1-8061-f54400704ac4',
                    name: 'Rhino',
                    catalogNumber: null,
                },
            ],
            quality: 'normal',
        },
        case: 'expanded',
        sourceUrl:
            'https://musicbrainz.org/release/cba57500-1e0b-4977-8cca-ce5d1a686753',
        artwork: 'available',
    },
    {
        id: 'dc3e3cca-8ea2-404f-90d7-d2f2877eaa14',
        albumId: '86b4651b-a6ea-3ac2-ba99-dcac079938d2',
        title: 'No Jacket Required',
        status: 'Official',
        date: '2016-04-15',
        country: 'US',
        formats: ['CD', 'CD'],
        tracklist: [
            {
                title: 'No Jacket Required',
                recordings: [...noJacketRequiredRecordings, weSaidHelloGoodbye],
            },
            {
                title: 'Extra Large Jacket Required',
                recordings: extraLargeJacketRequired,
            },
        ],
        identification: {
            packaging: 'Digipak',
            disambiguation: 'deluxe edition',
            barcode: '0081227951900',
            labels: [
                {
                    id: '50c384a2-0b44-401b-b893-8181173339c7',
                    name: 'Atlantic',
                    catalogNumber: 'PCCD 85',
                },
            ],
            quality: 'normal',
        },
        case: 'deluxe',
        sourceUrl:
            'https://musicbrainz.org/release/dc3e3cca-8ea2-404f-90d7-d2f2877eaa14',
        artwork: 'available',
    },
    {
        id: '33add41a-483b-48a1-91c9-db8869ad35e6',
        albumId: '86b4651b-a6ea-3ac2-ba99-dcac079938d2',
        title: 'No Jacket Required',
        status: 'Official',
        date: '2016-04-15',
        country: 'XW',
        formats: ['Digital Media', 'Digital Media'],
        tracklist: [
            {
                title: 'No Jacket Required',
                recordings: [...noJacketRequiredRecordings, weSaidHelloGoodbye],
            },
            {
                title: 'Extra Large Jacket Required',
                recordings: extraLargeJacketRequired,
            },
        ],
        identification: {
            packaging: 'None',
            disambiguation: 'deluxe edition',
            barcode: '603497885251',
            labels: [
                {
                    id: 'c4f2cf49-b57c-4cc1-8061-f54400704ac4',
                    name: 'Rhino',
                    catalogNumber: null,
                },
            ],
            quality: 'normal',
        },
        case: 'deluxe',
        sourceUrl:
            'https://musicbrainz.org/release/33add41a-483b-48a1-91c9-db8869ad35e6',
        artwork: 'available',
    },
    // MusicBrainz also lists a deluxe digital Release of Ten dated 2012-01-01,
    // before the CD; the demo leaves it out, because that date would make the
    // deluxe tracklist the Standard edition.
    {
        id: '0bdfa7be-f306-4173-bf97-edb990625870',
        albumId: '3d22d747-fada-49f5-b649-ca1901beb3f2',
        title: 'Ten',
        status: 'Official',
        date: '2012-11-23',
        country: 'IE',
        formats: ['CD'],
        tracklist: [{ title: null, recordings: tenRecordings }],
        identification: {
            packaging: 'Jewel Case',
            disambiguation: '',
            barcode: '602537173037',
            labels: [
                {
                    id: 'ce24ab18-1bd6-4293-a486-546d13d6a5e2',
                    name: 'Polydor',
                    catalogNumber: '3717303',
                },
            ],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/0bdfa7be-f306-4173-bf97-edb990625870',
        artwork: 'available',
    },
    {
        id: '7e6e2199-8460-4cc7-9894-afdb7b83a83e',
        albumId: '3d22d747-fada-49f5-b649-ca1901beb3f2',
        title: 'Ten',
        status: 'Official',
        date: '2012-11-26',
        country: 'GB',
        formats: ['CD', 'CD'],
        tracklist: [
            { title: null, recordings: tenRecordings },
            { title: null, recordings: tenDeluxeDisc },
        ],
        identification: {
            packaging: 'Jewel Case',
            disambiguation: 'deluxe edition',
            barcode: '602537220137',
            labels: [
                {
                    id: 'ce24ab18-1bd6-4293-a486-546d13d6a5e2',
                    name: 'Polydor',
                    catalogNumber: '372 201-3',
                },
            ],
            quality: 'normal',
        },
        case: 'deluxe',
        sourceUrl:
            'https://musicbrainz.org/release/7e6e2199-8460-4cc7-9894-afdb7b83a83e',
        artwork: 'available',
    },
    {
        id: '4e07cf5c-49fa-4dc9-b3d9-51bd9c068322',
        albumId: '3d22d747-fada-49f5-b649-ca1901beb3f2',
        title: 'Ten',
        status: 'Official',
        date: '2012-11-26',
        country: 'GB',
        formats: ['CD', 'CD', 'DVD-Video', 'DVD-Video'],
        tracklist: [
            { title: null, recordings: tenRecordings },
            { title: null, recordings: tenDeluxeDisc },
            {
                title: 'The Passions of Girls Aloud - Part 1: Sarah & Cheryl',
                recordings: tenPassionsPartOne,
            },
            {
                title: 'The Passions of Girls Aloud - Part 2: Kimberley & Nicola',
                recordings: tenPassionsPartTwo,
            },
        ],
        identification: {
            packaging: 'Box',
            disambiguation: 'deluxe edition, limited edition',
            barcode: '602537175093',
            labels: [
                {
                    id: 'ce24ab18-1bd6-4293-a486-546d13d6a5e2',
                    name: 'Polydor',
                    catalogNumber: '372 069-0',
                },
                {
                    id: 'ce24ab18-1bd6-4293-a486-546d13d6a5e2',
                    name: 'Polydor',
                    catalogNumber: '372 201-8',
                },
            ],
            quality: 'normal',
        },
        case: 'box-set',
        sourceUrl:
            'https://musicbrainz.org/release/4e07cf5c-49fa-4dc9-b3d9-51bd9c068322',
        artwork: 'available',
    },
    {
        id: '74ed18b3-f499-4234-9836-da94b9ecfc32',
        albumId: 'c3975843-f064-4778-b341-cce2bad5c4be',
        title: 'Utgard',
        status: 'Official',
        date: '2020-10-02',
        country: 'XE',
        formats: ['CD'],
        tracklist: [{ title: null, recordings: utgardRecordings }],
        identification: {
            packaging: 'Jewel Case',
            disambiguation: '',
            barcode: '727361532727',
            labels: [
                {
                    id: '3bc70925-d654-4906-b7c0-5135d993495e',
                    name: 'Nuclear Blast',
                    catalogNumber: '27361 53272',
                },
            ],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/74ed18b3-f499-4234-9836-da94b9ecfc32',
        artwork: 'available',
    },
    {
        id: '8d1aeb81-0d15-4fe0-88a5-f3c74f1b16b3',
        albumId: 'c3975843-f064-4778-b341-cce2bad5c4be',
        title: 'Utgard',
        status: 'Official',
        date: '2020-10-02',
        country: 'XW',
        formats: ['Digital Media'],
        tracklist: [{ title: null, recordings: utgardRecordings }],
        identification: {
            packaging: 'None',
            disambiguation: '',
            barcode: '727361532765',
            labels: [
                {
                    id: '3bc70925-d654-4906-b7c0-5135d993495e',
                    name: 'Nuclear Blast',
                    catalogNumber: '[none]',
                },
            ],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/8d1aeb81-0d15-4fe0-88a5-f3c74f1b16b3',
        artwork: 'available',
    },
    {
        id: 'd2241531-ce10-4b28-8adc-ddf267d809dc',
        albumId: 'c3975843-f064-4778-b341-cce2bad5c4be',
        title: 'Utgard',
        status: 'Official',
        date: '2020-10-02',
        country: 'XE',
        formats: ['12" Vinyl'],
        tracklist: [{ title: null, recordings: utgardRecordings }],
        identification: {
            packaging: 'Gatefold Cover',
            disambiguation: 'black vinyl',
            barcode: '727361532710',
            labels: [
                {
                    id: '3bc70925-d654-4906-b7c0-5135d993495e',
                    name: 'Nuclear Blast',
                    catalogNumber: '27361 53271',
                },
                {
                    id: '3bc70925-d654-4906-b7c0-5135d993495e',
                    name: 'Nuclear Blast',
                    catalogNumber: 'NB 5327-1',
                },
            ],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/d2241531-ce10-4b28-8adc-ddf267d809dc',
        artwork: 'available',
    },
    {
        id: '20bbcaf2-39d1-4469-b71f-323c81b84fac',
        albumId: '0197ed2f-6365-498c-944e-df2c3120d885',
        title: 'Port of Morrow',
        status: 'Official',
        date: '2012-03-15',
        country: 'XE',
        formats: ['CD'],
        tracklist: [{ title: null, recordings: portOfMorrowRecordings }],
        identification: {
            packaging: 'Jewel Case',
            disambiguation: '',
            barcode: '886919574425',
            labels: [
                {
                    id: columbiaId,
                    name: 'Columbia',
                    catalogNumber: '886919574425',
                },
            ],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/20bbcaf2-39d1-4469-b71f-323c81b84fac',
        artwork: 'missing',
    },
    {
        id: '191d6c3e-2f2a-4961-abc3-d10bda2c1b80',
        albumId: '0197ed2f-6365-498c-944e-df2c3120d885',
        title: 'Port of Morrow',
        status: 'Official',
        date: '2012-03-20',
        country: 'US',
        formats: ['CD', 'CD'],
        tracklist: [
            { title: null, recordings: portOfMorrowRecordings },
            { title: 'Acoustic EP', recordings: portOfMorrowAcousticEp },
        ],
        identification: {
            packaging: 'Digipak',
            disambiguation: '',
            barcode: '886919267020',
            labels: [
                {
                    id: columbiaId,
                    name: 'Columbia',
                    catalogNumber: '88691926701',
                },
                {
                    id: auralApothecaryId,
                    name: 'Aural Apothecary',
                    catalogNumber: null,
                },
            ],
            quality: 'normal',
        },
        case: 'expanded',
        sourceUrl:
            'https://musicbrainz.org/release/191d6c3e-2f2a-4961-abc3-d10bda2c1b80',
        artwork: 'available',
    },
    {
        id: '94476f7c-ce18-4249-bc2b-adbcef8895fc',
        albumId: '0197ed2f-6365-498c-944e-df2c3120d885',
        title: 'Port of Morrow',
        status: 'Official',
        date: '2012-03-16',
        country: null,
        formats: ['Digital Media'],
        tracklist: [
            {
                title: null,
                recordings: [
                    ...portOfMorrowRecordings,
                    ...portOfMorrowDownloads,
                ],
            },
        ],
        identification: {
            packaging: 'None',
            disambiguation: '',
            barcode: '886443366145',
            labels: [
                {
                    id: auralApothecaryId,
                    name: 'Aural Apothecary',
                    catalogNumber: null,
                },
                { id: columbiaId, name: 'Columbia', catalogNumber: null },
            ],
            quality: 'normal',
        },
        case: 'expanded',
        sourceUrl:
            'https://musicbrainz.org/release/94476f7c-ce18-4249-bc2b-adbcef8895fc',
        artwork: 'available',
    },

    {
        id: '1f197be5-5b40-478d-b285-710d95b466aa',
        albumId: '7cbaea0a-8eec-4c97-8557-3aee4a99f9c8',
        title: 'McCartney III',
        status: 'Official',
        date: '2020-12-18',
        country: 'US',
        formats: ['12" Vinyl'],
        case: 'limited-placeholder',
        sourceUrl:
            'https://musicbrainz.org/release/1f197be5-5b40-478d-b285-710d95b466aa',
        artwork: 'available',
    },
    {
        id: '93b4391e-5036-470d-8b3e-b319c11c116a',
        albumId: '7cbaea0a-8eec-4c97-8557-3aee4a99f9c8',
        title: 'McCartney III',
        status: 'Promotion',
        date: '2020-10-01',
        country: 'US',
        formats: ['12" Vinyl'],
        identification: {
            packaging: 'Cardboard/Paper Sleeve',
            disambiguation: 'test pressing',
            barcode: '',
            labels: [
                {
                    id: '98e0c44a-239f-4981-8a1f-d8b14c043f23',
                    name: 'Capitol Music Group',
                    catalogNumber: 'none',
                },
            ],
            quality: 'normal',
        },
        case: 'limited-placeholder',
        sourceUrl:
            'https://musicbrainz.org/release/93b4391e-5036-470d-8b3e-b319c11c116a',
        artwork: 'available',
    },
    {
        id: '3bd2012f-318d-4c83-9350-f52f1c4b1646',
        albumId: '8e80e964-cfe8-4ccb-98df-b02b26243b57',
        title: 'Archives, Vol. II: 1972–1976',
        status: 'Official',
        date: '2020-11-21',
        country: 'CA',
        formats: ['CD', 'CD', 'CD', 'CD', 'CD', 'CD', 'CD', 'CD', 'CD', 'CD'],
        case: 'box-set',
        sourceUrl:
            'https://musicbrainz.org/release/3bd2012f-318d-4c83-9350-f52f1c4b1646',
        artwork: 'missing',
    },
    {
        id: '303383be-c7ef-46a2-b97e-75eae9a455b3',
        albumId: 'ac1c9562-2bb6-4465-924b-edd71a16f01c',
        title: 'Live From The Forum MMXVIII',
        status: 'Official',
        date: '2020-10-16',
        country: 'XE',
        formats: ['CD', 'CD', 'Blu-ray'],
        case: 'gatefold-placeholder',
        sourceUrl:
            'https://musicbrainz.org/release/303383be-c7ef-46a2-b97e-75eae9a455b3',
        artwork: 'available',
    },
    {
        id: 'ee45da69-b883-3949-9027-4052b9da0218',
        albumId: 'ead21b33-dc38-32da-95ba-99dc5247189a',
        title: 'What a Wonderful World',
        status: 'Official',
        date: '1996',
        country: 'DE',
        formats: ['CD'],
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/ee45da69-b883-3949-9027-4052b9da0218',
        artwork: 'missing',
    },
];

/** A preview Release's media as MusicBrainz lists them with recordings. */
export function previewReleaseMedia(release: PreviewRelease) {
    return release.formats.map((format, index) => {
        const disc = release.tracklist?.[index];
        const recordings = disc?.recordings ?? [];
        return {
            position: index + 1,
            format,
            title: disc?.title ?? '',
            'track-count': recordings.length,
            tracks: recordings.map((id, track) => ({
                position: track + 1,
                number: String(track + 1),
                recording: { id },
            })),
        };
    });
}

/**
 * A preview Release's Packaging, disambiguation, barcode, labels, release
 * events and data quality as MusicBrainz lists them. A Release without
 * `identification` has them unknown, apart from its release events.
 */
export function previewReleaseIdentification(release: PreviewRelease) {
    const details = release.identification;
    return {
        packaging: details?.packaging ?? null,
        disambiguation: details?.disambiguation ?? '',
        barcode: details?.barcode ?? null,
        'label-info': (details?.labels ?? []).map((label) => ({
            'catalog-number': label.catalogNumber,
            label: { id: label.id, name: label.name },
        })),
        'release-events':
            release.country || release.date
                ? [release.country, ...(release.otherCountries ?? [])].map(
                      (country) => ({
                          ...(release.date ? { date: release.date } : {}),
                          area: country
                              ? { 'iso-3166-1-codes': [country] }
                              : null,
                      }),
                  )
                : [],
        ...(details ? { quality: details.quality } : {}),
    };
}

const releasesByAlbum = previewReleases.reduce((map, release) => {
    const values = map.get(release.albumId) ?? [];
    values.push(release);
    map.set(release.albumId, values);
    return map;
}, new Map<string, PreviewRelease[]>());
const releaseById = new Map(
    previewReleases.map((release) => [release.id, release]),
);
/**
 * A made-up Release of McCartney III that MusicBrainz moved to another Album
 * after its Copy was saved. Only the database has it: the mock catalog, like
 * MusicBrainz, no longer lists it for McCartney III.
 */
export const unlistedRelease = {
    id: '50000000-0000-4000-8000-000000000001',
    albumId: '7cbaea0a-8eec-4c97-8557-3aee4a99f9c8',
    title: 'McCartney III',
    date: '2020-12-18',
    recordings: ['50000000-0000-4000-8000-000000000003'],
    movedTo: {
        id: '50000000-0000-4000-8000-000000000002',
        title: 'McCartney III (moved Release)',
    },
};
/**
 * A made-up Release of Ten that MusicBrainz moved to another Album after it
 * was wished for. It had the tracklist of the deluxe 2CD that the demo also
 * wishes for, so their Edition still has that Release.
 */
export const unlistedWishedRelease = {
    id: '50000000-0000-4000-8000-000000000011',
    albumId: '3d22d747-fada-49f5-b649-ca1901beb3f2',
    title: 'Ten',
    date: '2012-11-26',
    recordings: [...tenRecordings, ...tenDeluxeDisc].toSorted(),
    movedTo: {
        id: '50000000-0000-4000-8000-000000000012',
        title: 'Ten (moved Release)',
    },
};
/** A Release that the demo's collector moved to an Edition they made. */
export const movedRelease = {
    id: '6c5a4490-af82-4ab7-840f-e65e6c922bc0',
    albumId: '565bc302-648b-4f0e-a866-1794d6fa2211',
    edition: {
        id: '10000000-0000-4000-8000-000000000200',
        name: 'Deluxe edition with Blu-ray',
    },
};
const libraryReleaseByAlbum = new Map<string, string>([
    [
        'ae1ff272-3682-4e39-8f9b-2a9eb30eddc3',
        'ef2dba2a-e41f-4ba3-bff8-8287534facf0',
    ],
    [
        'e6c09cdc-f128-4c56-a00e-a1a1872947fb',
        '8a503784-648b-4638-98f6-6d3ba624d198',
    ],
    [
        '565bc302-648b-4f0e-a866-1794d6fa2211',
        '97b09a29-2740-4af8-86b1-d6750830681a',
    ],
    [
        '86b4651b-a6ea-3ac2-ba99-dcac079938d2',
        // A 1985 CD, so this Copy is in the Expanded edition.
        '5302ea74-3f29-31ea-88f8-e3e47eb7b510',
    ],
    [
        // The Release that the Album no longer has, so this Copy keeps an
        // Edition without Releases.
        unlistedRelease.albumId,
        unlistedRelease.id,
    ],
    [
        '8e80e964-cfe8-4ccb-98df-b02b26243b57',
        '3bd2012f-318d-4c83-9350-f52f1c4b1646',
    ],
    [
        'ac1c9562-2bb6-4465-924b-edd71a16f01c',
        '303383be-c7ef-46a2-b97e-75eae9a455b3',
    ],
    [
        'c3975843-f064-4778-b341-cce2bad5c4be',
        'd2241531-ce10-4b28-8adc-ddf267d809dc',
    ],
]);

/** Wishlist Albums whose wish names a Release, and so that Release's Edition. */
const wishlistReleaseByAlbum = new Map<string, string>([
    // Ten's deluxe 2CD, in its Deluxe edition (28 tracks).
    [
        '3d22d747-fada-49f5-b649-ca1901beb3f2',
        '7e6e2199-8460-4cc7-9894-afdb7b83a83e',
    ],
]);

const allAlbums: PreviewAlbum[] = realCatalogFixtures.map((album, index) => {
    const format = ownedFormats[index % ownedFormats.length] ?? 'vinyl';
    const wishlistFormat =
        ownedFormats[(index + 1) % ownedFormats.length] ?? 'cd';
    return {
        id: album.releaseGroupId,
        title: album.title,
        firstReleaseDate: album.firstReleaseDate,
        primaryType: 'Album',
        artistId: album.artistId,
        artistName: album.artistName,
        ownedFormat: format,
        wishlistFormats: index % 6 === 0 ? [] : [wishlistFormat],
        libraryReleaseId:
            libraryReleaseByAlbum.get(album.releaseGroupId) ?? null,
        wishlistReleaseId:
            wishlistReleaseByAlbum.get(album.releaseGroupId) ?? null,
    };
});

export const previewAlbums = allAlbums.slice(0, 100);
export const previewWishlistAlbums = allAlbums.slice(100, 150);
/** A Wishlist Album wished for in any Edition; its wish is an Album wish. */
export const albumWishAlbum = previewWishlistAlbums[0]!;
/**
 * Ten, whose wishes name a Release, is also wished for as an Album and in its
 * Standard edition, so that it has a wish at every level.
 */
export const everyLevelWishes = {
    albumId: '3d22d747-fada-49f5-b649-ca1901beb3f2',
    albumFormats: ['vinyl', 'cassette'] satisfies OwnedFormat[],
    standardEditionFormats: ['cd'] satisfies OwnedFormat[],
};
const previewAlbumById = new Map(
    allAlbums.map((album) => [album.id.toLowerCase(), album]),
);

const previewArtistMetadata: Record<
    string,
    Pick<PreviewArtist, 'disambiguation' | 'type' | 'country'>
> = {
    '8be564c3-dfba-440b-af8c-4ffbceeef45e': {
        disambiguation: 'English singer Rachel Keen',
        type: 'Person',
        country: 'GB',
    },
    'fc3e8983-1f51-4c80-b2b5-146bf2162dc2': {
        disambiguation: 'English singer-songwriter and producer',
        type: 'Person',
        country: 'GB',
    },
    '4d5447d7-c61c-4120-ba1b-d7f471d385b9': {
        disambiguation: 'English singer-songwriter and member of The Beatles',
        type: 'Person',
        country: 'GB',
    },
};

export const previewArtists: PreviewArtist[] = [
    ...allAlbums.reduce((map, album) => {
        if (!album.artistId || map.has(album.artistId)) return map;
        const extra = previewArtistMetadata[album.artistId];
        map.set(album.artistId, {
            id: album.artistId,
            name: album.artistName,
            disambiguation: extra?.disambiguation ?? null,
            type: extra?.type ?? null,
            country: extra?.country ?? null,
        });
        return map;
    }, new Map<string, PreviewArtist>()),
]
    .map(([, artist]) => artist)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

export const previewArtist = previewArtists.find(
    (artist) => artist.id === rayeId,
) ?? {
    id: rayeId,
    name: 'RAYE',
    disambiguation: 'English singer Rachel Keen',
    type: 'Person',
    country: 'GB',
};

/** The Library Albums the demo page features in its search and artist views. */
export const demoFeaturedAlbums = previewAlbums.filter((album) =>
    ['THIS MUSIC MAY CONTAIN HOPE.', 'Full Circle'].includes(album.title),
);

/**
 * The Artist descriptions that the mock Wikidata and Wikipedia know; every other
 * Artist has none. The text is the real, unchanged introduction of the article,
 * by its authors, under CC BY-SA 4.0
 * (https://creativecommons.org/licenses/by-sa/4.0/), from revision 1394291350 of
 * 1 January 2027: https://en.wikipedia.org/w/index.php?oldid=1394291350
 */
export const previewArtistDescriptions = [
    {
        artistId: rayeId,
        title: 'Raye',
        url: 'https://en.wikipedia.org/wiki/Raye',
        text: [
            'Rachel Agatha Keen (born 24 October 1997), known professionally as Raye (/reɪ/ RAY), is a British singer-songwriter and record producer. Her music blends elements of jazz, pop, dance, R&B, and soul, and her lyrics address personal experiences and contemporary issues. She has contributed as a songwriter to music by numerous other artists.',
            'She signed with Polydor Records in 2014 and gained recognition in 2016 through collaborations on Jonas Blue\'s "By Your Side"—her first entry on the UK Singles Chart—and Jax Jones\'s "You Don\'t Know Me", which reached the UK top three. Raye later released several extended plays, as well as the project Euphoric Sad Songs (2020), which spawned the UK top-ten single "Secrets", a collaboration with Regard. In 2021, she collaborated with Joel Corry and David Guetta on the UK top-three entry "Bed", and departed Polydor, citing the label\'s refusal to release her debut studio album.',
            'Raye signed with Human Re Sources in 2022 and independently released her debut studio album, My 21st Century Blues (2023), to critical acclaim. Its third single, "Escapism", became her first UK chart-topper. Raye\'s second studio album, This Music May Contain Hope (2026), also received critical acclaim and became her first number-one album on the UK Albums Chart. Its lead single, "Where Is My Husband!", became her second UK chart-topper and her highest-charting release on the Billboard Global 200.',
            "The first female recipient of the Brit Award for Songwriter of the Year, Raye has won seven Brit Awards, two Ivor Novello Awards, and a Mercury Prize, in addition to awards from the Recording Academy and the Songwriters Hall of Fame and nominations for fifteen Grammy Awards. Her six wins at the Brit Awards 2024 set the record for the most awards received by an artist in a single year. Her eleven nominations at the Grammy Awards 2027 tied Beyoncé's record for most nominated woman in a single year.",
        ].join('\n'),
    },
];

/** An Artist whose mock Wikidata item names no article. */
export const undescribedArtist = previewArtists.find(
    (artist) => artist.name === 'Tom Misch',
);

/** An Artist with Albums in the Library and on the Wishlist. */
export const savedSearchArtist = 'F Gregory Holland';

const failedImageArtistId = '1ee18fb3-18a6-4c7f-8ba0-bc41cdd0462e';

/** The Artist whose image fails in the demo: the mock Wikidata answers 503. */
export const failedImageArtist = previewArtists.find(
    (artist) => artist.id === failedImageArtistId,
) ?? {
    id: failedImageArtistId,
    name: 'Stevie Wonder',
    disambiguation: null,
    type: null,
    country: null,
};

const unreadableItemArtistId = 'f0a10584-12ac-4c69-886a-78d21c56aa67';

/**
 * The Artist whose searches and discography lose an item in the demo: the mock
 * MusicBrainz ends them with one that cannot be read.
 */
export const unreadableItemArtist = previewArtists.find(
    (artist) => artist.id === unreadableItemArtistId,
) ?? {
    id: unreadableItemArtistId,
    name: 'Eugene Nesci',
    disambiguation: null,
    type: null,
    country: null,
};

/**
 * The Artists the demo page links to, except `failedImageArtist` and
 * `unreadableItemArtist`: its Artist page, the Artists its other searches find
 * and those of the Albums it links to. The demo downloads their portraits.
 */
export const demoPageArtistIds = [
    ...new Set(
        [
            previewArtist.id,
            undescribedArtist?.id,
            ...[...previewAlbums.slice(0, 2), ...demoFeaturedAlbums].map(
                (album) => album.artistId,
            ),
        ].filter((id): id is string => Boolean(id)),
    ),
];

export const previewReleaseGroups = allAlbums.map((album) => {
    const releases = releasesByAlbum.get(album.id) ?? [];
    return {
        id: album.id,
        title: album.title,
        'primary-type': album.primaryType,
        'first-release-date': album.firstReleaseDate,
        'artist-credit': [
            {
                artist: {
                    id: album.artistId,
                    name: album.artistName,
                },
                joinphrase: '',
            },
        ],
        count: Math.max(1, releases.length),
        releases: releases.length
            ? releases.map((release) => ({
                  status: release.status ?? 'Official',
              }))
            : [{ status: 'Official' }],
    };
});
const previewReleaseGroupById = new Map(
    previewReleaseGroups.map((group) => [group.id.toLowerCase(), group]),
);

type Paged<T> = {
    items: T[];
    total: number;
    nextOffset: number | null;
};

function normalized(value: string) {
    return value.trim().toLowerCase();
}

function matchTerms(value: string, terms: string[]) {
    const text = normalized(value);
    return terms.every((term) => text.includes(term));
}

function parseFieldTerms(query: string, fields: string[]) {
    const names = new Set(fields.map((field) => field.toLowerCase()));
    const terms = new Set<string>();
    // A value ends at a space or a ")" that is not escaped.
    for (const match of query
        .toLowerCase()
        .matchAll(/(?<![a-z-])([a-z-]+):((?:\\.|[^\s)\\])+)/gu)) {
        const [_, field = '', rawValue = ''] = match;
        if (!names.has(field)) continue;
        const term = rawValue
            .replace(/\*+$/u, '')
            .replace(/\\(.)/gu, '$1')
            .trim();
        if (term) terms.add(term);
    }
    return [...terms];
}

function parsePlainTerms(query: string) {
    const terms = new Set<string>();
    for (const token of query.toLowerCase().split(/[\s()]+/u)) {
        if (!token || token.includes(':')) continue;
        const cleaned = token
            .replace(/\*+$/u, '')
            .replace(/\\(.)/gu, '$1')
            .replace(/^"+|"+$/gu, '')
            .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
            .trim();
        if (
            !cleaned ||
            cleaned === 'and' ||
            cleaned === 'or' ||
            cleaned === 'not'
        ) {
            continue;
        }
        terms.add(cleaned);
    }
    return [...terms];
}

function allTerms(...groups: string[][]) {
    return [...new Set(groups.flat())];
}

function page<T>(items: readonly T[], offset: number, limit: number): Paged<T> {
    const safeOffset = Number.isSafeInteger(offset) && offset > 0 ? offset : 0;
    const safeLimit = Number.isSafeInteger(limit) && limit > 0 ? limit : 25;
    const chunk = items.slice(safeOffset, safeOffset + safeLimit);
    const next = safeOffset + chunk.length;
    return {
        items: chunk,
        total: items.length,
        nextOffset: chunk.length > 0 && next < items.length ? next : null,
    };
}

export function searchPreviewArtists(
    query: string,
    offset = 0,
    limit = 25,
): Paged<PreviewArtist> {
    const terms = allTerms(
        parseFieldTerms(query, ['artist', 'alias']),
        parsePlainTerms(query),
    );
    const artists =
        terms.length === 0
            ? previewArtists
            : previewArtists.filter((artist) =>
                  matchTerms(
                      `${artist.name} ${artist.disambiguation ?? ''}`,
                      terms,
                  ),
              );
    return page(artists, offset, limit);
}

export function previewArtistById(id: string) {
    return previewArtists.find((artist) => artist.id === id) ?? null;
}

export function searchPreviewReleaseGroups(
    query: string,
    offset = 0,
    limit = 25,
): Paged<(typeof previewReleaseGroups)[number]> {
    // As MusicBrainz would, "(artist:x* OR releasegroup:x*)" matches either field.
    // An escaped "(" starts no group, which also keeps a long unclosed value
    // from being read again from every parenthesis in it.
    const eitherGroups: string[] = [];
    const rest = query.replace(
        /(?<!\\)\(((?:\\.|[^()\\])*\sOR\s(?:\\.|[^()\\])*)\)/gu,
        (_match, inner: string) => {
            eitherGroups.push(inner);
            return ' ';
        },
    );
    const artistTerms = parseFieldTerms(rest, ['artist']);
    const titleTerms = parseFieldTerms(rest, ['releasegroup']);
    const plainTerms = parsePlainTerms(rest);
    const groups = previewReleaseGroups.filter((group) => {
        const artistValue = group['artist-credit']
            .map((credit) => credit.artist.name)
            .join(' ');
        const combinedValue = `${group.title} ${artistValue}`;
        return (
            eitherGroups.every((either) => {
                const artists = parseFieldTerms(either, ['artist']);
                const titles = parseFieldTerms(either, ['releasegroup']);
                return (
                    (artists.length > 0 && matchTerms(artistValue, artists)) ||
                    (titles.length > 0 && matchTerms(group.title, titles))
                );
            }) &&
            (artistTerms.length === 0 ||
                matchTerms(artistValue, artistTerms)) &&
            (titleTerms.length === 0 || matchTerms(group.title, titleTerms)) &&
            (plainTerms.length === 0 || matchTerms(combinedValue, plainTerms))
        );
    });
    return page(groups, offset, limit);
}

export function browsePreviewReleaseGroupsByArtist(
    artistId: string,
    offset = 0,
    limit = 25,
): Paged<(typeof previewReleaseGroups)[number]> {
    const groups = previewReleaseGroups.filter((group) =>
        group['artist-credit'].some((credit) => credit.artist.id === artistId),
    );
    return page(groups, offset, limit);
}

export function previewReleaseGroup(id: string) {
    return previewReleaseGroupById.get(id.toLowerCase()) ?? null;
}

type SearchReleaseInput = {
    releaseGroupId?: string;
    artistId?: string;
    query?: string;
};

export function searchPreviewReleases(
    input: SearchReleaseInput,
    offset = 0,
    limit = 25,
): Paged<PreviewRelease> {
    const query = input.query ?? '';
    const releaseTerms = parseFieldTerms(query, ['release']);
    const releaseGroupTerms = parseFieldTerms(query, ['releasegroup']);
    const artistTerms = parseFieldTerms(query, ['artist']);
    const dateTerms = parseFieldTerms(query, ['date']);
    const plainTerms = parsePlainTerms(query);
    let releases = previewReleases.slice();
    if (input.releaseGroupId)
        releases = releases.filter(
            (release) => release.albumId === input.releaseGroupId,
        );
    if (input.artistId) {
        releases = releases.filter((release) => {
            const album = previewAlbumById.get(release.albumId.toLowerCase());
            return album?.artistId === input.artistId;
        });
    }
    if (query) {
        const rgid = /(?:^|\s)rgid:([0-9a-f-]{36})(?:$|\s)/iu.exec(query)?.[1];
        if (rgid)
            releases = releases.filter((release) => release.albumId === rgid);
    }
    if (
        releaseTerms.length > 0 ||
        releaseGroupTerms.length > 0 ||
        artistTerms.length > 0 ||
        dateTerms.length > 0 ||
        plainTerms.length > 0
    ) {
        releases = releases.filter((release) => {
            const album = previewAlbumById.get(release.albumId.toLowerCase());
            const albumTitle = album?.title ?? '';
            const artistName = album?.artistName ?? '';
            const date = release.date ?? '';
            return (
                (releaseTerms.length === 0 ||
                    matchTerms(
                        `${release.title} ${albumTitle}`,
                        releaseTerms,
                    )) &&
                (releaseGroupTerms.length === 0 ||
                    matchTerms(albumTitle, releaseGroupTerms)) &&
                (artistTerms.length === 0 ||
                    matchTerms(artistName, artistTerms)) &&
                (dateTerms.length === 0 || matchTerms(date, dateTerms)) &&
                (plainTerms.length === 0 ||
                    matchTerms(
                        `${release.title} ${albumTitle} ${artistName} ${date}`,
                        plainTerms,
                    ))
            );
        });
    }
    return page(releases, offset, limit);
}

export function browsePreviewReleasesByArtist(
    artistId: string,
    offset = 0,
    limit = 100,
) {
    return searchPreviewReleases({ artistId }, offset, limit);
}

export function previewReleaseById(id: string) {
    return releaseById.get(id.toLowerCase()) ?? null;
}

export function hasPreviewArtwork(
    source: 'release-group' | 'release',
    id: string,
) {
    const key = id.toLowerCase();
    if (source === 'release-group') {
        const album = previewAlbumById.get(key);
        if (!album) return false;
        return key !== 'ead21b33-dc38-32da-95ba-99dc5247189a';
    }
    return previewReleaseById(key)?.artwork === 'available';
}

function markdown(value: string) {
    return value.replaceAll('|', '\\|').replaceAll('\n', ' ');
}

type DemoVisualReviewRow = {
    releaseId: string;
    characteristic: string;
    sourceDetail: string;
};

export const demoVisualReviewRows: DemoVisualReviewRow[] = [
    {
        releaseId: 'ef2dba2a-e41f-4ba3-bff8-8287534facf0',
        characteristic: 'Standard',
        sourceDetail: 'Required RAYE example with 2x12" vinyl release detail',
    },
    {
        releaseId: '8a503784-648b-4638-98f6-6d3ba624d198',
        characteristic: 'Standard',
        sourceDetail: 'Required Tom Misch example with CD release detail',
    },
    {
        releaseId: '85915680-f469-4ab7-bcc5-5c7a4fe7c50c',
        characteristic: 'Deluxe',
        sourceDetail: 'Source title includes Deluxe',
    },
    {
        releaseId: '1f197be5-5b40-478d-b285-710d95b466aa',
        characteristic: 'Limited (placeholder)',
        sourceDetail:
            'Source confirms official vinyl; limited treatment remains a user-owned placeholder',
    },
    {
        releaseId: '303383be-c7ef-46a2-b97e-75eae9a455b3',
        characteristic: 'Gatefold (placeholder)',
        sourceDetail:
            'Source confirms multiformat release; gatefold packaging remains a user-owned placeholder',
    },
    {
        releaseId: '3bd2012f-318d-4c83-9350-f52f1c4b1646',
        characteristic: 'Box set',
        sourceDetail: '10-disc CD box-set case from source media',
    },
    {
        releaseId: 'ee45da69-b883-3949-9027-4052b9da0218',
        characteristic: 'Standard',
        sourceDetail: 'Explicit missing-artwork placeholder case',
    },
];

export const demoVisualReviewTableMarkers = {
    begin: '<!-- BEGIN:demo-visual-review-table -->',
    end: '<!-- END:demo-visual-review-table -->',
} as const;

export function renderDemoVisualReviewTable() {
    const header =
        '| Album | Artist | MusicBrainz release | Verified source formats | Review characteristic | Artwork behavior | Verification |\n' +
        '| --- | --- | --- | --- | --- | --- | --- |';
    const rows = demoVisualReviewRows.map((row) => {
        const release = previewReleaseById(row.releaseId);
        if (!release)
            throw new Error(
                `Missing representative release fixture for ${row.releaseId}.`,
            );
        const album = previewAlbumById.get(release.albumId.toLowerCase());
        if (!album)
            throw new Error(
                `Missing representative album fixture for ${release.albumId}.`,
            );
        const artwork = hasPreviewArtwork('release', release.id)
            ? 'Unverified in offline demo (404 placeholder)'
            : 'Missing in source fixture (404 placeholder)';
        const source = `[MusicBrainz](${release.sourceUrl})`;
        return `| ${markdown(album.title)} | ${markdown(album.artistName)} | \`${release.id}\` | ${markdown(release.formats.join(' + '))} | ${markdown(row.characteristic)} | ${artwork} | ${markdown(`${row.sourceDetail}. ${source}`)} |`;
    });
    return [header, ...rows].join('\n');
}
