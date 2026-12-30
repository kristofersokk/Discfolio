# 08: Check claims about outside services

**Type:** implementation

**What to build:** A ticket does not present a guess about an outside service, such as MusicBrainz or Commons, as a fact. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] [Specs and tickets](../../../conventions/planner.md#specs-and-tickets) asks that a claim about what an outside service sends or accepts is checked against a real answer from it, with the request named in the ticket. A claim that was not checked is marked as unverified.
- [x] [Building a ticket](../../../conventions/implementer.md#building-a-ticket) asks the implementer to check an unverified claim before building on it.
- [x] The rule respects the limits on MusicBrainz calls in [Code](../../../conventions/code.md) by linking to them.

## Answer

The rule for writing a claim is in [Specs and tickets](../../../conventions/planner.md#specs-and-tickets), with a link to the [MusicBrainz limits](../../../conventions/code.md#musicbrainz). Step 3 of [Building a ticket](../../../conventions/implementer.md#building-a-ticket) has the implementer check an unverified claim first and links to that rule.
