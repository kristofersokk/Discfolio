# 05: Keep artwork refreshes fresh and artwork legible

**Type:** implementation

**What to build:** Ensure refreshed covers appear promptly and artwork remains fully visible without losing the last good image when a refresh fails.

**Blocked by:** 04: Serve and persist artwork through Discfolio.

**Status:** resolved

- [x] Apply a one-week browser cache policy to successful artwork responses without treating error responses as successful artwork.
- [x] Make a successful explicit refresh display the new artwork immediately, including after navigation and reload, while retaining the existing saved-Album refresh workflow.
- [x] If an upstream refresh fails, retain the last successfully cached artwork and report the failure; keep unsaved artwork cached until its Album is saved and refreshed.
- [x] Display complete Edition artwork within a consistent frame without horizontal cropping, and fix equivalent visible cropping where encountered without changing every artwork presentation.
- [x] Ensure removal warnings accurately describe that cached artwork persists after the final Library or Wishlist entry is removed.

## Answer

Successful artwork responses now receive a one-week browser cache policy,
while explicit refreshes use versioned URLs and retain the prior image on
failure. Edition artwork fits its frame, and removal warnings reflect that
cached artwork persists.
