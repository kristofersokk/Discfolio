# 02: Show verified Artist identities and permitted images

**Type:** implementation

**What to build:** Give Artist pages recognizable, trustworthy images while preventing wrong-Artist or unlicensed artwork. Artists with no verified permitted image get a neutral placeholder.

**Blocked by:** 01: Show metadata provenance and conflicts.

**Status:** resolved

## Answer

- Implemented in commit `851e9ff`.
- Verified with the targeted Artist image and browser test suite.

- [ ] Select an Artist image only through a verified relationship to the correct Artist and image rights; never by Artist name alone.
- [ ] Display required image credit near the image and cache permitted images for offline use.
- [ ] Show a neutral placeholder when an image is unavailable, unverified, or rights are not established.
- [ ] Keep Artist browsing and collection workflows usable when image retrieval or provider calls fail.
- [ ] Add controlled browser and integration tests for verified, missing, credited, cached, and failed image cases.

