// Inter, from files in this folder, so that a build needs no internet. Where
// they come from is in ./README.md.
//
// One family for each character set, because `next/font/local` gives every file
// of a call the same `unicode-range`. `--font-inter` in ../theme.css lists them,
// and the browser draws each character with the first family whose range has it,
// downloading only the files that a page needs. Only the two Latin ones are
// preloaded. The loader reads the options from this source, so each call spells
// them out.
import localFont from 'next/font/local';

const interLatin = localFont({
    src: './inter-latin.woff2',
    variable: '--font-inter-latin',
    weight: '100 900',
    style: 'normal',
    display: 'swap',
    preload: true,
    adjustFontFallback: false,
    declarations: [
        {
            prop: 'unicode-range',
            value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
        },
    ],
});

const interLatinExt = localFont({
    src: './inter-latin-ext.woff2',
    variable: '--font-inter-latin-ext',
    weight: '100 900',
    style: 'normal',
    display: 'swap',
    preload: true,
    adjustFontFallback: false,
    declarations: [
        {
            prop: 'unicode-range',
            value: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
        },
    ],
});

const interVietnamese = localFont({
    src: './inter-vietnamese.woff2',
    variable: '--font-inter-vietnamese',
    weight: '100 900',
    style: 'normal',
    display: 'swap',
    preload: false,
    adjustFontFallback: false,
    declarations: [
        {
            prop: 'unicode-range',
            value: 'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB',
        },
    ],
});

const interGreek = localFont({
    src: './inter-greek.woff2',
    variable: '--font-inter-greek',
    weight: '100 900',
    style: 'normal',
    display: 'swap',
    preload: false,
    adjustFontFallback: false,
    declarations: [
        {
            prop: 'unicode-range',
            value: 'U+0370-0377, U+037A-037F, U+0384-038A, U+038C, U+038E-03A1, U+03A3-03FF',
        },
    ],
});

const interGreekExt = localFont({
    src: './inter-greek-ext.woff2',
    variable: '--font-inter-greek-ext',
    weight: '100 900',
    style: 'normal',
    display: 'swap',
    preload: false,
    adjustFontFallback: false,
    declarations: [
        {
            prop: 'unicode-range',
            value: 'U+1F00-1FFF',
        },
    ],
});

const interCyrillic = localFont({
    src: './inter-cyrillic.woff2',
    variable: '--font-inter-cyrillic',
    weight: '100 900',
    style: 'normal',
    display: 'swap',
    preload: false,
    adjustFontFallback: false,
    declarations: [
        {
            prop: 'unicode-range',
            value: 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116',
        },
    ],
});

const interCyrillicExt = localFont({
    src: './inter-cyrillic-ext.woff2',
    variable: '--font-inter-cyrillic-ext',
    weight: '100 900',
    style: 'normal',
    display: 'swap',
    preload: false,
    adjustFontFallback: false,
    declarations: [
        {
            prop: 'unicode-range',
            value: 'U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F',
        },
    ],
});

/** The classes that define the variables of all the families. */
export const interVariables = [
    interLatin.variable,
    interLatinExt.variable,
    interVietnamese.variable,
    interGreek.variable,
    interGreekExt.variable,
    interCyrillic.variable,
    interCyrillicExt.variable,
].join(' ');
