# Modern Web UI: Style Trends, Accessibility, UX, and Component Choices

## Executive summary

Modern web UI is best approached as a task-fit problem, not a trend-following exercise: use visual expression to strengthen hierarchy and recognition, while preserving familiar structure and clear actions. Start with semantic HTML and native controls; choose custom widgets only when a real product need justifies their added keyboard, focus, and assistive-technology work. Make accessibility part of component selection and verification, not a final polish pass: WCAG 2.2 includes concrete requirements for contrast, keyboard use, focus, target size, reflow, forms, and status messages. For UX, favor task-oriented navigation, low-friction forms, clear recovery from errors, and persistent feedback for consequential outcomes. The report also maps these principles to the UI patterns visible in Discfolio at the indexed commit.

## Scope and assumptions

This is general guidance for responsive web product interfaces, with Discfolio included as a concrete contextual example. “Modern” is treated as current design practice, not a prediction that a particular aesthetic will last. Standards statements are distinguished from design-system recommendations and usability research; their evidence and scope differ.

## Visual direction: expressive, but legible

- **Use expression to clarify hierarchy, not obscure it.** Material 3 Expressive emphasizes color, shape, size, and containment; Apple’s 2025 Liquid Glass direction uses translucent, dynamic layers. These are examples of influential visual directions, not proof that either style is best for every product.[^1][^2]
- **Build hierarchy before choosing a display style.** IBM Carbon distinguishes compact, task-oriented product typography from larger expressive editorial typography. The transferable principle is a deliberate type hierarchy suited to the content and task—not a requirement to use a specific typeface.[^3]
- **Use semantic color tokens and preserve contrast across themes.** Role-based tokens make color usage consistent; system-aware light/dark styling can respect user preferences. Do not equate an attractive palette with an accessible one: WebAIM found low-contrast text on 79.1% of the home pages in its 2025 sample.[^4][^5][^6]
- **Choose density for the content and task.** Dense tables can help comparison or scanning at scale, while more generous spacing can help when content is multiline or touch interaction is common. Carbon documents table row heights from 24px to 64px and gives 40px as a default; these are design-system options, not WCAG target-size substitutes.[^7]
- **Keep motion purposeful and adjustable.** Small transitions can communicate state; prominent animation may suit a rare, meaningful event. Respect reduced-motion preferences and do not rely on animation alone to communicate information.[^8][^9]
- **Prefer durable foundations over visual fads.** Contrast, hierarchy, recognizable controls, and user choice are broadly transferable. Glass effects, highly expressive styling, and other visual treatments should be optional and tested in context. Google reports that an expressive email design made its Send action visible up to four times faster, but multiple design variables changed together, and removing familiar labels or list structure hurt usability in its tests.[^1]

## Choosing UI elements and components

The table gives starting points, not rigid laws. Choose the simplest pattern that makes the task clear and remains accessible in the actual context.

| User need                                | Prefer                                                                                         | Choose an alternative when                                                                 | Why / cautions                                                                                                                                                                                                    |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Perform an action                        | Native `<button>`                                                                              | The outcome is navigation to a resource; use an `<a href>`                                 | Buttons and links carry different expected behavior. A custom ARIA role does not supply keyboard behavior or browser link features.[^10]                                                                          |
| Navigate among destinations              | Links or standard navigation                                                                   | Users are switching between related panels in place; consider tabs                         | Tabs are for mutually exclusive related panels, not merely links styled as a tab bar. Avoid tabs if users need to compare or read all panels.[^11]                                                                |
| Select one item from a short, fixed set  | Radio group or native `<select>`                                                               | Choose based on list size, scanability, and platform context                               | Radios expose choices; selects conserve space. GOV.UK recommends select only as a last resort in its service context, but this should not be generalized into a universal ban.[^12][^13]                          |
| Select multiple independent items        | Checkboxes                                                                                     | A compact native multi-select is appropriate and tested for the target audience/platform   | Checkboxes make independent choices visible. Native multi-select keyboard behavior varies by browser and OS, and GOV.UK warns of usability and assistive-technology problems.[^14]                                |
| Search a large set of known values       | Editable combobox/autocomplete                                                                 | A plain search field, filters, or a small visible choice set solves the task more simply   | A custom combobox adds focus and keyboard requirements. `<datalist>` supplies suggestions but does not restrict accepted input and has reported support/announcement limitations.[^15][^16]                       |
| Turn a binary setting on/off             | Checkbox or switch                                                                             | The setting is not truly binary or needs a distinct confirmation                           | Use a switch when “on/off” is the clearest mental model. Keep its label stable; a switch is not a substitute for a multi-option choice.[^17]                                                                      |
| Reveal secondary content                 | Native `<details><summary>` disclosure                                                         | The content is central or must be visible for comparison                                   | Native disclosure provides behavior without custom scripting. For a custom accordion, use heading-wrapped buttons and synchronized expanded state; do not hide essential information by default.[^18][^19]        |
| Compare records with the same attributes | Semantic table                                                                                 | Items are primarily independent, image-led, or have varied content; use a list or cards    | Tables support cross-record comparison but need real header/data relationships. Cards can fit individual-item browsing but make column comparison less direct.[^20][^21]                                          |
| Browse a long result set                 | Pagination or explicit “Load more”                                                             | An exploratory feed has a strong reason for continuous scrolling and preserves orientation | Pagination supports return to a specific result; infinite scroll can make backtracking and keyboard use harder. “Load more” provides an explicit pause but still needs a position-restoration strategy.[^22][^23] |
| Provide extra help or detail             | Inline text or disclosure                                                                      | The user must resolve a focused, blocking task before continuing; consider a modal         | Modals are costly interruptions and require focus management, keyboard escape, and focus restoration. Keep routine content and actions inline where possible.[^24][^25]                                           |
| Confirm an action or report status       | Nearby persistent feedback for consequential outcomes; brief toast for low-stakes confirmation | A message is important, actionable, or needed later; keep it visible and discoverable      | Dynamic status should be programmatically exposed without unnecessarily moving focus. Do not make a transient toast the only place to find a critical error or next step.[^26][^27]                               |
| Narrow or locate content                 | Filters for exploration; search/autocomplete for known terms                                   | The dataset is small enough for a visible choice list                                      | Search and filters can complement each other. Use domain-meaningful filter categories and an accessible keyboard-operable combobox when autocomplete is needed.[^15][^28]                                         |

### A practical native-versus-custom rule

Use the native HTML element that matches the task as the default. Native elements carry browser semantics and interaction behavior; ARIA communicates roles and state but does not implement interaction. Custom widgets are appropriate when native controls cannot meet a real requirement, but then the implementation must explicitly handle focus, keyboard interaction, selection, state, and assistive-technology testing. WAI-ARIA APG examples are patterns to learn from—not drop-in guarantees of production compatibility.[^29][^30]

## UX recommendations: do and don’t

### Information architecture and navigation

- **Do** organize and name content around what people are trying to do. Test labels and hierarchy with tree tests; test navigation separately from the page’s visual design.[^31]
- **Do** use consistent terminology and preserve useful browser behavior, including the Back action and previously entered answers.[^32]
- **Do** use breadcrumbs for a meaningful hierarchy. **Don’t** use them as a substitute for primary navigation on a flat site or as a transaction-progress indicator.[^33]

### Forms and errors

- **Do** ask only for information needed for the task; explain unusual requests, accept reasonable input variations, and preserve answers when validation fails.[^34]
- **Do** identify errors in text and explain how to correct them when known. A linked error summary plus field-level messages is a useful pattern in GOV.UK’s design system; WCAG requires error identification and, at AA, known correction suggestions, subject to security and purpose exceptions.[^35][^36]
- **Usually do** validate on submission rather than marking fields erroneous while a person is still typing. Earlier feedback can be useful when waiting would waste effort (for example, communicating a character limit); choose timing based on the interaction and user research.[^37]
- **Don’t** make color the only indication of error or state. Associate labels, instructions, and error text with the relevant input and expose invalid state programmatically where needed.[^38]

### Search, empty states, onboarding, and feedback

- **Do** support likely forms of a query, including alternate names or identifiers when relevant. In a no-results state, retain the query and explain that no match was found, then suggest correction or another route.[^39]
- **Do** distinguish loading, truly empty, and failed states. Pair each with a useful next action, such as retrying a failed request or starting the first item in an empty collection.[^40]
- **Do** tell users what they need before a task and provide retrievable contextual help. Avoid mandatory tours that delay action unless research shows they are needed.[^41]
- **Do** confirm consequential actions and show meaningful progress. Expose status changes accessibly without moving focus unnecessarily.[^26][^27]
- **Don’t** hide refusal, cancellation, or cost information behind visually unequal choices, or use pressure and shame to steer consent. A 2020 field experiment with 40 participants found that removing an opt-out on the first page increased consent by 22–23 percentage points; the result demonstrates presentation sensitivity in that study, not a universal effect size.[^42][^43]

## Accessibility: baseline requirements and verification

WCAG success criteria are normative requirements; WAI techniques and APG patterns are informative ways to implement or understand them. Confirm the applicable conformance level for the product rather than treating every recommendation or AAA criterion as an AA requirement.[^44]

### Keyboard, focus, and target interaction

- **Keyboard:** All functionality must be operable through a keyboard interface, except when the underlying function inherently depends on the path of movement (such as freehand drawing). Prevent keyboard traps and keep focus order meaningful.[^45]
- **Visible focus:** Provide visible keyboard focus (2.4.7 AA). WCAG 2.2 also requires a focused component not to be entirely hidden by author-created content (2.4.11 AA); test sticky headers, banners, and overlays. The stronger focus-area/contrast criterion 2.4.13 is AAA, not the AA minimum.[^46]
- **Target size:** WCAG 2.2 SC 2.5.8 (AA) generally requires pointer targets to fit a 24 × 24 CSS-pixel square. Exceptions include qualifying spacing, an equivalent control, inline targets, unmodified user-agent controls, and essential/legal presentation. The spacing exception uses a 24px-diameter circle centered on each undersized target; larger targets remain preferable when practical.[^47]
- **Dragging:** If an action uses dragging, provide a single-pointer alternative unless the movement is essential or the behavior is unmodified user-agent functionality. Keyboard support alone does not satisfy this pointer alternative.[^48]

### Contrast, zoom, and responsive layout

- **Text contrast:** At AA, normal text needs 4.5:1 and large text needs 3:1. Exceptions include inactive or decorative text and logotypes; do not round a failing contrast ratio up.[^49]
- **Non-text contrast and color:** Meaningful control/state indicators and graphics generally need 3:1 against adjacent colors (1.4.11 AA), with specified exceptions. Never rely on color alone to convey information (1.4.1 A).[^50]
- **Resize and reflow:** Text must resize to 200% without loss (1.4.4 AA). At 320 CSS pixels wide, vertically scrolling content must reflow without loss of content/functionality or two-dimensional scrolling, except for content whose use or meaning requires a two-dimensional layout (1.4.10 AA). Do not apply that exception indiscriminately to surrounding content or table cells.[^51]
- **Text spacing:** At WCAG’s specified overrides—line-height 1.5×, paragraph spacing 2×, letter spacing 0.12×, and word spacing 0.16× font size—content must remain usable without loss (1.4.12 AA). Authors do not have to use these as default styles.[^52]

### Forms, semantics, status, and motion

- **Labels and structure:** Use native semantics where possible, associate visible labels, and group related controls. WCAG covers programmatic relationships, names/roles/values, and ensuring an accessible name contains the visible label.[^53]
- **Errors and status:** Identify automatically detected errors in text (3.3.1 A); provide known correction suggestions unless doing so would jeopardize security or purpose (3.3.3 AA). Expose qualifying status messages programmatically without requiring focus to move (4.1.3 AA).[^35][^54]
- **Avoid redundant re-entry:** In the same process, previously supplied information that is required again must be auto-populated or selectable, except when re-entry is essential, needed for security, or the information is no longer valid (3.3.7 A). Authentication must also meet 3.3.8 AA’s cognitive-function-test requirements or its listed alternatives/exceptions.[^55]
- **Motion:** Automatically moving/blinking/scrolling content lasting over five seconds alongside other content needs a pause/stop/hide mechanism unless essential. Automatically updating information has no five-second grace period (2.2.2 A). Avoid more than three flashes per second unless below defined thresholds (2.3.1 A). WCAG’s interaction-animation disablement requirement is AAA (2.3.3); honoring `prefers-reduced-motion` is a useful implementation approach.[^56][^9]

### Test with people and tools

Automated checks are useful but not a complete accessibility evaluation. Combine them with manual keyboard and focus checks, zoom/reflow, contrast, reduced-motion settings, and screen-reader testing across the browsers and assistive technologies relevant to the audience. Test custom ARIA widgets especially carefully, and include disabled users in usability work when possible.[^57][^30]

## Discfolio context at the indexed commit

The GitHub-indexed Discfolio snapshot uses Next.js, React, TypeScript, Tailwind CSS, Base UI, and a shared button primitive. Its theme uses dark surface/foreground/brand/focus tokens.[^58][^59]

Patterns observed in that snapshot include:

- Library, Wishlist, and Search navigation with a labeled navigation landmark, current-page state, and screen-reader descriptions; the application layout includes a skip link and main landmark.[^60]
- Search and library screens with labeled controls, loading/error/empty states, retry or other next actions, and live status for search results.[^61]
- A named-edition dialog with a title, focus handling, labeled fields, field-associated errors, busy status, and a close control.[^62]
- Album results presented as a labeled list of cards with a real title link, rather than a table; shared CSS includes visible focus, reduced-motion handling, responsive card grids, and a constrained dialog.[^63][^64]
- Browser tests that exercise keyboard menu navigation, Escape, and focus restoration.[^65]

This is a contextual snapshot, not an accessibility audit. The search found only a shared button component in the UI directory and feature-specific implementations elsewhere; it did not establish that the application has no other reusable patterns. The repository head differs from the indexed commit; findings below cite that indexed SHA.

## Confidence assessment

- **High confidence:** WCAG success-criterion requirements and exceptions, because they are linked to the normative WCAG 2.2 text. WAI’s understanding documents and APG clarify implementation but remain guidance rather than normative requirements.
- **Good practical confidence, context-dependent:** Component-selection recommendations, because they synthesize WAI patterns and established design-system guidance. Native controls are a robust default, not an absolute answer for every product or platform.
- **Moderate confidence:** Trend characterizations and UX recommendations. Vendor design systems document their own intended practices, and usability recommendations should be tested against a product’s tasks and audience. The cited Google comparison is vendor-reported and changes multiple design variables; the cited Baymard field-count finding applies to ecommerce checkout, not arbitrary forms.[^1][^66]
- **Repository scope:** Discfolio observations are tied to the indexed commit below and representative files only. They are evidence of patterns present in that snapshot, not proof of current HEAD behavior or a comprehensive compliance evaluation.

## Footnotes

[^1]: Google, [“Expressive designs are easier to use” / “Context still matters”](https://design.google/library/expressive-material-design-google-research), Material 3 Expressive research, undated.

[^2]: Apple, [“Apple introduces a delightful and elegant new software design”](https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/), June 9, 2025.

[^3]: IBM Carbon, [Productive and expressive type sets](https://www.carbondesignsystem.com/building-blocks/foundations/typography/overview), updated September 29, 2026.

[^4]: IBM Carbon, [Implementing color](https://www.carbondesignsystem.com/building-blocks/foundations/color/overview), updated September 25, 2026.

[^5]: web.dev, [Introducing `light-dark()`](https://web.dev/articles/light-dark), Baseline May 2024.

[^6]: WebAIM, [2025 Low Contrast Text findings](https://webaim.org/projects/million/2025/), February 2025.

[^7]: IBM Carbon, [Data table sizing and expandable rows](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines), updated September 30, 2026.

[^8]: IBM Carbon, [Motion](https://www.carbondesignsystem.com/building-blocks/foundations/motion/overview), updated August 12, 2026.

[^9]: MDN, [`prefers-reduced-motion`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion), updated December 10, 2026.

[^10]: WAI-ARIA APG, [Button Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/button/) and [Link Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/link/); MDN, [`<button>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button).

[^11]: GOV.UK Design System, [Tabs: when to use](https://design-system.service.gov.uk/components/tabs/#when-to-use-this-component); WAI-ARIA APG, [Tabs keyboard interaction](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/#keyboard-interaction).

[^12]: MDN, [`<select>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/select).

[^13]: GOV.UK Design System, [Select: when to use](https://design-system.service.gov.uk/components/select/).

[^14]: MDN, [Selecting multiple options](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/select#selecting_multiple_options); GOV.UK Design System, [Select: multiple options](https://design-system.service.gov.uk/components/select/).

[^15]: WAI-ARIA APG, [Combobox Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/).

[^16]: MDN, [`<datalist>` accessibility](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/datalist#accessibility) and [customizable select elements](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Customizable_select).

[^17]: WAI-ARIA APG, [Switch Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/switch/).

[^18]: MDN, [`<details>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/details); GOV.UK Design System, [Details: when to use](https://design-system.service.gov.uk/components/details/).

[^19]: WAI-ARIA APG, [Accordion Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/accordion/).

[^20]: IBM Carbon, [Data table: when to use](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines#when-to-use).

[^21]: W3C WAI, [Tables concepts and tutorial](https://www.w3.org/WAI/tutorials/tables/).

[^22]: Nielsen Norman Group, [Infinite scrolling](https://www.nngroup.com/articles/infinite-scrolling/).

[^23]: GOV.UK Design System, [Pagination: when not to use](https://design-system.service.gov.uk/components/pagination/#when-not-to-use-this-component).

[^24]: GOV.UK Design System, [Details: when not to use](https://design-system.service.gov.uk/components/details/#when-not-to-use-this-component).

[^25]: WAI-ARIA APG, [Modal dialog keyboard interaction](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/#keyboard-interaction).

[^26]: IBM Carbon, [Notification dismissal](https://www.carbondesignsystem.com/building-blocks/core/components/notification/guidelines#dismissal).

[^27]: WCAG 2.2, [4.1.3 Status Messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html).

[^28]: Nielsen Norman Group, [Filter categories and values](https://www.nngroup.com/articles/filter-categories-values/).

[^29]: WAI-ARIA APG, [Read Me First: a role is a promise](https://www.w3.org/WAI/ARIA/apg/practices/read-me-first/#principle-1-a-role-is-a-promise).

[^30]: WAI-ARIA APG, [Browser and assistive technology support](https://www.w3.org/WAI/ARIA/apg/practices/read-me-first/#browser-and-assistive-technology-support).

[^31]: GOV.UK Service Manual, [Introduction to designing government services](https://www.gov.uk/service-manual/design/introduction-designing-government-services); Nielsen Norman Group, [Navigation and information architecture tests](https://www.nngroup.com/articles/navigation-ia-tests/), 2014.

[^32]: GOV.UK Design System, [Question pages](https://design-system.service.gov.uk/patterns/question-pages/).

[^33]: GOV.UK Design System, [Breadcrumbs](https://design-system.service.gov.uk/components/breadcrumbs/).

[^34]: GOV.UK Design System, [Question pages](https://design-system.service.gov.uk/patterns/question-pages/).

[^35]: WCAG 2.2, [3.3.1 Error Identification](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html) and [3.3.3 Error Suggestion](https://www.w3.org/WAI/WCAG22/Understanding/error-suggestion.html).

[^36]: GOV.UK Design System, [Error summary](https://design-system.service.gov.uk/components/error-summary/).

[^37]: GOV.UK Design System, [When to tell users about validation errors](https://design-system.service.gov.uk/patterns/validation/#when-to-tell-the-user-about-validation-errors).

[^38]: WCAG 2.2, [3.3.2 Labels or Instructions](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html); W3C WAI, [ARIA21: using `aria-invalid`](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA21).

[^39]: Baymard Institute, [Ecommerce search query types](https://baymard.com/research-articles/ecommerce-search-query-types); Nielsen Norman Group, [No-results search pages](https://www.nngroup.com/articles/search-no-results-serp/), 2014.

[^40]: Nielsen Norman Group, [Empty state interface design](https://www.nngroup.com/articles/empty-state-interface-design/), 2021; WCAG 2.2, [3.3.1 Error Identification](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html).

[^41]: Nielsen Norman Group, [Onboarding tutorials](https://www.nngroup.com/articles/onboarding-tutorials/), 2023; GOV.UK Service Manual, [Introduction to designing government services](https://www.gov.uk/service-manual/design/introduction-designing-government-services).

[^42]: Nouwens et al., [Dark Patterns after the GDPR: Scraping Consent Pop-ups and Demonstrating their Influence](https://arxiv.org/abs/2001.02479), CHI 2020.

[^43]: GOV.UK Design System, [Cookies page pattern](https://design-system.service.gov.uk/patterns/cookies-page/); Princeton, [Dark patterns at scale](https://webtransparency.cs.princeton.edu/dark-patterns/).

[^44]: W3C, [WCAG 2.2: layers of guidance](https://www.w3.org/TR/WCAG22/#wcag-2-layers-of-guidance).

[^45]: WCAG 2.2, [2.1.1 Keyboard](https://www.w3.org/TR/WCAG22/#keyboard), [2.1.2 No Keyboard Trap](https://www.w3.org/TR/WCAG22/#no-keyboard-trap), and [2.4.3 Focus Order](https://www.w3.org/TR/WCAG22/#focus-order).

[^46]: WCAG 2.2, [2.4.7 Focus Visible](https://www.w3.org/TR/WCAG22/#focus-visible), [2.4.11 Focus Not Obscured (Minimum)](https://www.w3.org/TR/WCAG22/#focus-not-obscured-minimum), and [2.4.13 Focus Appearance](https://www.w3.org/TR/WCAG22/#focus-appearance).

[^47]: WCAG 2.2, [2.5.8 Target Size (Minimum)](https://www.w3.org/TR/WCAG22/#target-size-minimum); W3C WAI, [Understanding Target Size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html#spacing).

[^48]: WCAG 2.2, [2.5.7 Dragging Movements](https://www.w3.org/TR/WCAG22/#dragging-movements).

[^49]: WCAG 2.2, [1.4.3 Contrast (Minimum)](https://www.w3.org/TR/WCAG22/#contrast-minimum); W3C WAI, [Understanding Contrast Minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html#intent).

[^50]: WCAG 2.2, [1.4.11 Non-text Contrast](https://www.w3.org/TR/WCAG22/#non-text-contrast) and [1.4.1 Use of Color](https://www.w3.org/TR/WCAG22/#use-of-color).

[^51]: WCAG 2.2, [1.4.4 Resize Text](https://www.w3.org/TR/WCAG22/#resize-text) and [1.4.10 Reflow](https://www.w3.org/TR/WCAG22/#reflow); W3C WAI, [Understanding Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html#understanding-the-scope-of-exceptions).

[^52]: WCAG 2.2, [1.4.12 Text Spacing](https://www.w3.org/TR/WCAG22/#text-spacing).

[^53]: WCAG 2.2, [1.3.1 Info and Relationships](https://www.w3.org/TR/WCAG22/#info-and-relationships), [4.1.2 Name, Role, Value](https://www.w3.org/TR/WCAG22/#name-role-value), and [2.5.3 Label in Name](https://www.w3.org/TR/WCAG22/#label-in-name); W3C WAI, [H44: labels](https://www.w3.org/WAI/WCAG22/Techniques/html/H44).

[^54]: WCAG 2.2, [4.1.3 Status Messages](https://www.w3.org/TR/WCAG22/#status-messages).

[^55]: WCAG 2.2, [3.3.7 Redundant Entry](https://www.w3.org/TR/WCAG22/#redundant-entry) and [3.3.8 Accessible Authentication (Minimum)](https://www.w3.org/TR/WCAG22/#accessible-authentication-minimum).

[^56]: WCAG 2.2, [2.2.2 Pause, Stop, Hide](https://www.w3.org/TR/WCAG22/#pause-stop-hide), [2.3.1 Three Flashes or Below Threshold](https://www.w3.org/TR/WCAG22/#three-flashes-or-below-threshold), and [2.3.3 Animation from Interactions](https://www.w3.org/TR/WCAG22/#animation-from-interactions); W3C WAI, [C39: reduced motion](https://www.w3.org/WAI/WCAG22/Techniques/css/C39).

[^57]: W3C WAI, [Easy Checks are not a comprehensive evaluation](https://www.w3.org/WAI/test-evaluate/preliminary/#introduction).

[^58]: [kristofersokk/Discfolio](https://github.com/kristofersokk/Discfolio), indexed commit `049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45`, [`package.json`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/package.json#L36-L62).

[^59]: [kristofersokk/Discfolio](https://github.com/kristofersokk/Discfolio), indexed commit `049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45`, [`src/components/ui/button.tsx`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/components/ui/button.tsx#L1-L50) and [`src/app/theme.css`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/app/theme.css#L1-L24).

[^60]: [kristofersokk/Discfolio](https://github.com/kristofersokk/Discfolio), indexed commit `049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45`, [`src/app/navigation.tsx`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/app/navigation.tsx#L12-L21) and [`src/app/layout.tsx`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/app/layout.tsx#L21-L30).

[^61]: [kristofersokk/Discfolio](https://github.com/kristofersokk/Discfolio), indexed commit `049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45`, [`src/app/search/search.tsx`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/app/search/search.tsx#L237-L368) and [`src/app/library.tsx`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/app/library.tsx#L78-L172).

[^62]: [kristofersokk/Discfolio](https://github.com/kristofersokk/Discfolio), indexed commit `049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45`, [`src/app/albums/[id]/named-editions.tsx`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/app/albums/%5Bid%5D/named-editions.tsx#L199-L313).

[^63]: [kristofersokk/Discfolio](https://github.com/kristofersokk/Discfolio), indexed commit `049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45`, [`src/app/library.tsx`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/app/library.tsx#L181-L220).

[^64]: [kristofersokk/Discfolio](https://github.com/kristofersokk/Discfolio), indexed commit `049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45`, [`src/app/globals.css`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/app/globals.css#L8-L20).

[^65]: [kristofersokk/Discfolio](https://github.com/kristofersokk/Discfolio), indexed commit `049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45`, [`tests/edition-selection-browser.test.ts`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/tests/edition-selection-browser.test.ts#L206-L235).

[^66]: Baymard Institute, [Average ecommerce checkout field count](https://baymard.com/research-articles/checkout-flow-average-form-fields), June 2024.
