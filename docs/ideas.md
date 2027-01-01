# Ideas

Raw ideas for a later grilling session, newest last. None of this is agreed
work. Add one with `/ideas`, or type it here in any form. What happens to them
is in [Ideas](conventions/planner.md#ideas).

## Allow each library entry only once, with a Notes field

I want to remove the database structure which allows the library to have counts
of objects. I want the library to allow each entry only once. But add a Notes
field to library items, so custom data like the count can be recorded there.
Let's do it without UI changes for now.

## Run jobs regularly in the background

I intend to add some regular job system at some point. Prices could then be kept
up to date automatically. Until then, prices refresh only when a page that shows
them is opened or Refresh is pressed.

## Fetch store pages through FlareSolverr or Byparr

Support for FlareSolverr or Byparr, for stores whose bot protection stops plain
requests. Not now: the first version of price search skips such stores and only
links to their search. Checked on 2027-01-01: muziker.ee answers with a
Cloudflare Turnstile challenge, and its robots.txt also disallows its search and
product pages.

## Onboarding that asks for new preferences

Add an onboarding that asks for the preferences that haven't been asked about
yet. When an update adds a new preference, onboarding opens again and asks only
that one. It can be skipped, so every preference needs a default value.

Discussed on 2027-01-01, before the Settings page existed: one step per
preference, with "Skip" and "Skip all". A skipped preference takes its default,
counts as asked and doesn't come back. Everything stays editable in Settings.
Country has no safe default, so onboarding could suggest one from the browser's
language.
