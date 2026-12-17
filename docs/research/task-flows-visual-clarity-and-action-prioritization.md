# Task Flows, Visual Clarity, and Action Priority

## Executive summary

Make a page easy to understand by answering three questions quickly: **Where am I? What can I do here? What happens next?** Prioritize the user's main task, use clear information hierarchy and action labels, and make feedback and recovery visible. Analyze actual journeys to remove repeated, confusing, or unnecessary steps—but do not use “fewer clicks” as the sole measure of success. Compare task completion, time, mistakes, comprehension, and accessibility; a well-placed extra choice or confirmation may protect user intent, while a short path with unclear labels can still fail.

## A practical flow-analysis method

Use the following method for one representative user goal and context at a time:

1. **Start with a user need, not a screen.** Review support issues and available analytics, observe likely users, and identify where people struggle. GOV.UK recommends learning and validating user needs throughout service development.[^1]
2. **Choose a concrete journey.** Record the user's goal, starting point, expected outcome, device/context, and any important constraints. Map stages, steps, needs, feelings, and touchpoints using observations from multiple users; split materially different journeys rather than averaging them into one map.[^2]
3. **Map the current path.** For each step, note the page or state, user decision/input, system response, waiting, errors, recovery, and whether the user knows what to do next. Include alternate routes and abandon/backtrack points.
4. **Mark friction and risk.** Look for repeated entry, avoidable decisions, unclear terminology, hidden actions, loss of prior work, unnecessary navigation, unhelpful loading/error states, and actions whose consequences are unclear. Consider both frequency and impact, including accessibility barriers.
5. **Design the smallest clear path.** Remove steps that do not advance the task; reuse valid information; keep the user's context; make the next action explicit; and allow review, correction, or recovery. Keep meaningful choices visible. Do not remove essential information just to make a screen shorter.[^3][^4]
6. **Test the proposed flow.** Give representative users realistic tasks without explaining the interface. Observe whether they can identify the page purpose, find the action, predict the result, and recover from a mistake. Iterate on evidence rather than preference.[^1][^2]

### Prioritize improvements with a balanced scorecard

For each candidate change, compare:

- **Task success:** Did the user reach the intended outcome?
- **Time and effort:** How long did it take, and how much searching or re-reading was needed?
- **Errors and recovery:** Did users make unintended choices, lose work, or need help?
- **Comprehension and confidence:** Could users explain what the page and control do, and what happens next?
- **Accessibility:** Can users complete the task with keyboard, screen reader, zoom/reflow, and appropriate target sizes and contrast?
- **Steps/clicks:** How many actions were required, interpreted in context rather than treated as the primary success measure?

The “three-click rule” is not a universal usability law; a short path can still be confusing, and an additional well-signaled step can be preferable to an ambiguous shortcut. Nielsen Norman Group's article summarizes the lack of support for a fixed three-click cutoff and emphasizes factors such as information scent, errors, and wayfinding. Its underlying study source could not be verified during this research, so treat it as secondary synthesis rather than a primary experiment.[^5]

## Make the page and its actions legible

### Establish orientation and hierarchy

- Give the page a clear title and organize content under headings that describe the topic or purpose. WCAG 2.2 SC 2.4.6 (AA) requires existing headings and labels to describe their topic or purpose; it does **not** by itself require a heading on every page. Programmatic relationships and form labels are addressed by separate criteria.[^6]
- Put the most important task information and action where users can find them before secondary details. Use consistent grouping, spacing, and typography to show which labels, content, and controls belong together.[^7]
- Use plain, consistent names for sections, destinations, and domain concepts. Information scent depends on how users interpret labels and surrounding cues in context, not on short wording alone.[^8]
- Make interactive elements look and behave like their familiar control types. Weak clickability cues can make links and buttons harder to find; do not remove affordances in pursuit of a flatter or quieter visual style.[^9]

### Prioritize action controls

- Identify one main action for the page's main task where that pattern fits; visually subordinate secondary actions without making them invisible. Use action-descriptive wording so users can predict the result.[^10]
- Place an action near the content or object it changes when that relationship is useful. Make destructive actions distinct and explain significant consequences. GOV.UK advises that a final confirmation may be appropriate for severe, hard-to-reverse actions, and cautions against relying on red alone to communicate danger.[^10]
- Use a **button** for an action and a **link** for navigation. Do not depend on an unlabeled icon when users need to infer an unfamiliar action; provide an accessible name and a clear visual cue.[^11]
- Make the action's state and outcome visible: loading, success, failure, and no-results states should not look alike. A status message should be available to assistive technology without unexpectedly moving focus.[^12]

### Reduce steps without reducing control

- Remove duplicated questions and required actions that do not serve the user's goal. Reuse information already supplied when it remains valid and safe to reuse.[^13]
- Keep common actions easy to reach and preserve context when users go back to revise an answer or selection.
- Use sensible defaults only when the default is genuinely likely to match user intent. Avoid preselecting consequential choices that can be missed; GOV.UK's radio guidance warns that preselected options may lead users to overlook the question or submit an unintended answer.[^14]
- Keep secondary or specialized controls available through clearly labeled disclosure when they are not needed by most users. Do not hide information most users need, and avoid using disclosure just to reduce visible content.[^4]
- Do not add a confirmation dialog to every save or edit. WCAG 2.2 SC 3.3.4 (AA) applies to legal commitments, financial transactions, user-controllable data, and test responses; it permits reversal, checking/correction, or review/confirmation/correction. It is not a blanket requirement to confirm every routine action.[^15]

## Accessibility essentials for clear flows

Accessibility standards define testable requirements; they are not, by themselves, a complete usability method.

- **Headings and labels:** Existing headings and labels describe topic/purpose (2.4.6 AA). Use semantic structure and provide labels/instructions for input as required by the relevant criteria (1.3.1 A, 3.3.2 A, 4.1.2 A). An accessible name is not always a replacement for visible instructions.[^6][^16]
- **Keyboard:** Functionality must be keyboard-operable, with visible focus and no keyboard trap (2.1.1 A, 2.1.2 A, 2.4.7 AA).[^17]
- **Contrast and targets:** Text generally needs 4.5:1 contrast, or 3:1 for large text (1.4.3 AA); visual information needed to identify controls and states generally needs 3:1 (1.4.11 AA). Pointer targets generally meet 24 × 24 CSS pixels under 2.5.8 AA, subject to defined exceptions.[^18]
- **Status:** Qualifying status messages, such as a search result count or a completion/error announcement, must be programmatically determinable without moving focus (4.1.3 AA). The results list itself is not necessarily a status message.[^12]
- **Reversible/high-impact actions:** For legal/financial commitments and user-controllable data, apply the alternatives in 3.3.4 AA where the criterion applies. Separately, WAI-ARIA APG's modal-dialog pattern advises moving focus into a modal, keeping keyboard focus within it, supporting Escape, providing a visible close control, and normally returning focus to the invoker. APG is implementation guidance, not itself a WCAG success criterion.[^15][^19]

## Discfolio context: flows to evaluate

The repository's vision describes a single-user, self-hosted music-collection prototype. The user guide describes a key path: search for an album, open a result, choose Editions, select Library/Wishlist membership and formats, then press **Save selections**. Exact Release selection and named Editions introduce additional concepts and decisions.[^20]

At indexed commit `049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45`, search offers simple and advanced modes, loading/empty/error/retry states, and result links. Edition selection exposes Library and Wishlist controls, format guidance, exact-Release choices, and an explicit save action.[^21][^22]

Useful research questions for these paths—not findings from a usability test—include:

- Can users distinguish an Album, Edition, and exact Release, and explain which choice they are making?
- Do users understand whether they are editing the Library, Wishlist, or both, and which formats are required versus optional?
- Is it clear that changes are not persisted until **Save selections** is pressed? Can users find and trust the save feedback?
- When selecting exact Releases or creating a named Edition, do users understand the relationship to existing selections and the consequences of removal?
- In search, can users choose simple versus advanced search without misunderstanding the mode, interpret empty/error/loading states, and recover without losing their query?

These are hypotheses suggested by the documented flow and inspected source, not evidence that users currently struggle. The indexed code inspection is not a usability or accessibility audit; validate with observed tasks and current application behavior.[^20][^21][^22]

## Confidence and limitations

WCAG 2.2 criteria and their conformance levels are high-confidence normative references. GOV.UK and WAI-ARIA APG recommendations are authoritative practitioner guidance, not universal laws. NN/g's click-rule and information-scent articles are secondary research explanations; avoid presenting the click-rule article as a controlled study or claiming a magic number of clicks. Discfolio observations refer to an indexed commit that differs from working HEAD, and should be treated as a starting point for research rather than a current-state evaluation.

## Sources

[^1]: GOV.UK Service Manual, [Start by learning user needs](https://www.gov.uk/service-manual/user-research/start-by-learning-user-needs), published April 4, 2016, updated March 23, 2017.

[^2]: GOV.UK Service Manual, [Creating an experience map](https://www.gov.uk/service-manual/user-research/creating-an-experience-map), published February 21, 2017.

[^3]: Nielsen Norman Group, [10 Usability Heuristics for User Interface Design](https://www.nngroup.com/articles/ten-usability-heuristics/), originally published April 24, 1994, reviewed January 30, 2024.

[^4]: GOV.UK Design System, [Details: when to use and when not to use](https://design-system.service.gov.uk/components/details/); [Accordion: when not to use](https://design-system.service.gov.uk/components/accordion/#when-not-to-use-this-component).

[^5]: Nielsen Norman Group, [The 3-Click Rule for Navigation Is False](https://www.nngroup.com/articles/3-click-rule/), August 11, 2019. The original source referenced by the article was not accessible for independent methods review: [UIE, The 3 Click Rule](https://articles.uie.com/three_click_rule/).

[^6]: W3C WAI, [Understanding WCAG 2.2: Headings and Labels (2.4.6)](https://www.w3.org/WAI/WCAG22/Understanding/headings-and-labels.html).

[^7]: IBM Carbon Design System, [Designing with space](https://www.carbondesignsystem.com/building-blocks/foundations/spacing/overview#designing-with-space).

[^8]: Nielsen Norman Group, [Information Scent: How Users Decide Where to Go Next](https://www.nngroup.com/articles/information-scent/), February 2, 2020.

[^9]: Nielsen Norman Group, [Flat UI Elements Attract Less Attention and Cause Uncertainty](https://www.nngroup.com/articles/flat-ui-less-attention-cause-uncertainty/), September 2017.

[^10]: GOV.UK Design System, [Button](https://design-system.service.gov.uk/components/button/).

[^11]: WAI-ARIA APG, [Button Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/button/) and [Link Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/link/).

[^12]: W3C WAI, [Understanding WCAG 2.2: Status Messages (4.1.3)](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html).

[^13]: WCAG 2.2, [3.3.7 Redundant Entry](https://www.w3.org/TR/WCAG22/#redundant-entry).

[^14]: GOV.UK Design System, [Radios: how it works](https://design-system.service.gov.uk/components/radios/#how-it-works).

[^15]: W3C WAI, [Understanding WCAG 2.2: Error Prevention (Legal, Financial, Data) (3.3.4)](https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html).

[^16]: WCAG 2.2, [1.3.1 Info and Relationships](https://www.w3.org/TR/WCAG22/#info-and-relationships), [3.3.2 Labels or Instructions](https://www.w3.org/TR/WCAG22/#labels-or-instructions), and [4.1.2 Name, Role, Value](https://www.w3.org/TR/WCAG22/#name-role-value).

[^17]: WCAG 2.2, [2.1.1 Keyboard](https://www.w3.org/TR/WCAG22/#keyboard), [2.1.2 No Keyboard Trap](https://www.w3.org/TR/WCAG22/#no-keyboard-trap), and [2.4.7 Focus Visible](https://www.w3.org/TR/WCAG22/#focus-visible).

[^18]: WCAG 2.2, [1.4.3 Contrast (Minimum)](https://www.w3.org/TR/WCAG22/#contrast-minimum), [1.4.11 Non-text Contrast](https://www.w3.org/TR/WCAG22/#non-text-contrast), and [2.5.8 Target Size (Minimum)](https://www.w3.org/TR/WCAG22/#target-size-minimum).

[^19]: WAI-ARIA APG, [Modal Dialog Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).

[^20]: Discfolio, [`docs/vision.md`](../vision.md) and [`docs/user-guide.md`](../user-guide.md), repository documentation.

[^21]: [kristofersokk/Discfolio](https://github.com/kristofersokk/Discfolio), indexed commit `049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45`, [`src/app/search/search.tsx`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/app/search/search.tsx#L274-L390).

[^22]: [kristofersokk/Discfolio](https://github.com/kristofersokk/Discfolio), indexed commit `049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45`, [`src/app/albums/[id]/edition-selections.tsx`](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/app/albums/%5Bid%5D/edition-selections.tsx#L790-L835), [same file: format guidance and exact Release choices](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/app/albums/%5Bid%5D/edition-selections.tsx#L1118-L1173), and [same file: Save selections](https://github.com/kristofersokk/Discfolio/blob/049bcf33ace7c0861bd4a3c69f4ee528360af1bb9b330973c9911f89c1a5ea45/src/app/albums/%5Bid%5D/edition-selections.tsx#L1628).
