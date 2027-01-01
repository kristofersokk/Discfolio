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
