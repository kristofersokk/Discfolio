# 01: Share one client image cache

**Type:** implementation

**What to build:** The Album cover in-memory cache becomes one shared client image cache that any image component can use. Album covers use it with no visible change.

**Blocked by:** None

**Status:** resolved

- [ ] The cache is tested as a module.
- [ ] Album covers behave as before.

## Answer

The Album cover cache moved to `src/lib/image-cache.ts`: `createImageCache(limit, revokeUrl?)` returns a least recently used cache (`get`, `set`, `forget`, `retain`, `release`, `discard`) that releases `blob:` object URLs once an entry is neither cached nor on screen, and `imageCache` is the shared 64-entry instance. `AlbumArtwork` uses it with unchanged behaviour. Tested as a module in `tests/image-cache.test.ts`. Release covers (02) and Artist portraits (03) use `imageCache` with their own key (source + revision).
