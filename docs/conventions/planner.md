# Conventions: planner

Read before writing or triaging epics and tickets: a spec, a map, a follow-up,
or the findings of a retro. The hard rules for every session are in
[Always](always.md), including who may write an epic. Where the files go, their
numbers, maps, statuses and [triage](../agents/issue-tracker.md#triaging-follow-ups)
are in the [issue tracker](../agents/issue-tracker.md).

## Which skill

- Use `/mattpocock-skills:grill-with-docs` for discussion and convention
  updates only, not for writing a spec or implementing it. When any grilling
  session ends, hand over as [Always](always.md) says. Triage and retro
  sessions do not hand over: they write the agreed work themselves, and a
  triage session writes a follow-up's ticket and
  [resolves the follow-up](../agents/issue-tracker.md#triaging-follow-ups) in
  one go.
- The user invokes `/mattpocock-skills:to-spec`,
  `/mattpocock-skills:to-tickets`, and `/mattpocock-skills:implement-spec` when
  wanted, or the project skills that chain them: `/plan-epic` (spec, then
  tickets), `/implement-epic` (implementation of planned epics) and
  `/deliver-epic` (all three).

## Specs and tickets

- Use `/mattpocock-skills:to-spec` to create a new spec in a new epic
  directory unless the user explicitly requests otherwise. Do not update an
  existing spec by default. When the agreed work covers unrelated concerns
  that do not belong in a single spec, `/mattpocock-skills:to-spec` may create
  several specs, each in its own epic directory, without asking first.
- `/mattpocock-skills:to-tickets` decides how to split or merge tickets and
  their blocking edges on its own judgement, and publishes them without asking
  for approval of the breakdown first. It still asks when a spec leaves a
  product decision open.
- A spec that changes how something looks, which includes a change of layout at
  any width, has a design ticket, `Type: design`, which blocks the
  tickets that build it, so that the user chooses in
  [design rounds](ui.md#user-flows-and-visual-clarity) before anything is
  built. Related visual changes of one epic share one design ticket and its
  sheets. A change with one sensible answer needs none.
- Check a claim about what an outside service, such as MusicBrainz or Commons,
  sends or accepts against a real answer from it, and name the request in the
  ticket. Keep to the [limits on MusicBrainz calls](code.md#musicbrainz). Mark a
  claim that was not checked as unverified.
- When developing a new spec, identify lasting, reusable decisions and
  propose updates to the conventions. Record agreed working rules in the
  conventions file of the agent that follows them (see the
  [index](../conventions.md)), record hard-to-reverse decisions and their
  reasons as [ADRs](../adr/), and use the glossary or relevant documentation
  as appropriate. When a rule follows from an ADR, keep the rule and link the
  ADR for the reason. Do not turn conventions into a history of one-off
  feature details.

## From findings to tickets

Approved retro findings become tickets in the
[issue tracker](../agents/issue-tracker.md): one ticket per finding, or an
epic when there are several, so every developer sees and tracks them. The retro
session writes them itself once the user approves them, without `/plan-epic`.
They are not kept in notes or agent memory.
