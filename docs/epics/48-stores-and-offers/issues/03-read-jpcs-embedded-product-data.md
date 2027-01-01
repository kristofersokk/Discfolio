# 03: Read jpc's embedded product data

**Type:** implementation

**What to build:** The command of 01 also finds jpc's Offers. The engine gains values read from embedded product data, and a search that lands on the product page. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] A barcode search that redirects to the product gives that one Offer, and not the similar products shown on its page.
- [ ] Barcode, price, condition and availability come from the embedded data, JSON-LD or microdata. Items that are not new are left out.
- [ ] Of a text search, "LP", "2 LPs", "CD" and "3 LPs, 5 CDs, Blu-ray Audio" give the right Formats. What "Super Audio CD" counts as is decided and noted.
- [ ] "Artikel am Lager" and "lieferbar ab 22.1.2027" give the right Availability and date, and so does the wording of an item that has to be ordered.
- [ ] Tests use cut-down samples of a text search, a redirected barcode search and no result.
