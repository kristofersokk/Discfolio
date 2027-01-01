# Stores as declarative definitions

Discfolio looks up prices on the websites of Stores, which mostly have no
public API and change without notice. Each Store is one data file in the
repository, checked by a schema and without code: how to search, how to read
Offers from the answer, and the Store's shipping rules. The engine has a small
set of ways to read an answer, such as CSS selectors, JSON paths and embedded
product data. A Store that needs another way gets it as a new engine feature,
not as a script of its own.

We did not write a script per Store. Scripts are more flexible, but each would
have its own handling of pacing, errors and barcodes, and repairing one would
mean understanding its code. With data files, adding or repairing a Store is the
same short procedure every time, and saved sample pages show whether the file or
the website is at fault.

A Store that forbids automated access in its `robots.txt`, or answers with bot
protection, is not read. Discfolio only links to its search. Working around a
block breaks often and can get the collector's own address banned.

## Consequences

Some Stores cannot be supported, including large ones: when this was decided,
muziker.ee and hhv.de refused plain requests. A new kind of website can need
engine work before its Store can be added. Definitions ship with the app, so a
repaired Store reaches a collector only with an update. Fetching pages through a
service such as FlareSolverr may be added later. It would need this decision
looked at again, and would not change what a `robots.txt` forbids.
