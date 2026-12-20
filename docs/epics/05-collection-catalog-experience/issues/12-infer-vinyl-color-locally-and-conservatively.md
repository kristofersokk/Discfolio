# 12: Do not infer vinyl color from images

**Type:** implementation

**What to build:** The original proposal was to infer vinyl color from catalog images; that approach is abandoned.

**Blocked by:** 04: Make Release browsing scannable and accurate.

**Status:** wontfix

## Answer

Image-based vinyl-color inference is abandoned. Do not download or analyze
Release or Medium images to derive color, and do not show inferred vinyl-color
labels. Preserve catalog-provided descriptions as attributed source text.
