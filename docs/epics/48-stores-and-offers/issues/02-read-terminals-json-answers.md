# 02: Read Terminal's JSON answers

**Type:** implementation

**What to build:** The command of 01 also finds Terminal's Offers, read from its GraphQL API. The engine gains requests with a JSON body and values read by JSON path. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] A query is escaped as JSON in the body, so that quotes in a title neither break nor change the request.
- [ ] `IN_STOCK` and `ORDER` give In stock and Order-in. What the Store sends for pre-orders and sold out items is checked against real answers, and named in the ticket's Answer.
- [ ] The unit of `delivery_time_label` is found out from the Store's own pages. Until it is confirmed, the estimate is left unknown.
- [ ] A SKU counts as a barcode only when its check digit is right.
- [ ] "(Vinyl)", "(2x Vinyl)", "(2CD)" and "(Vinyl + CD + Merch)" give the right Formats, and DVD, Blu-ray and other goods are left out.
- [ ] An answer with GraphQL errors is a failure, not an empty result.
- [ ] Tests use cut-down samples of a text search, a barcode search, no result and an error.
