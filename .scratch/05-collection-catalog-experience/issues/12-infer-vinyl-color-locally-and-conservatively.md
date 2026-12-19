# 12: Infer vinyl color locally and conservatively

**Type:** implementation

**What to build:** Help collectors identify potentially colored vinyl from eligible catalog Medium images without turning uncertain image evidence into catalog facts.

**Blocked by:** 04: Make Release browsing scannable and accurate.

**Status:** needs-info

- [ ] Automatically evaluate eligible non-Discogs Medium images for every discovered vinyl Release while its Album page is open, including Releases outside the viewport.
- [ ] Analyze images locally, consider multiple Medium images, bound downloads and processing concurrency, reuse cached results, and keep front artwork and ordinary browsing responsive.
- [ ] Show only confidently supported inferred colors, labeled as inferred; show no color when images are absent, ambiguous, conflicting, or otherwise insufficient, and never assume black.
- [ ] Validate reliability with representative local image fixtures. Do not ship inferred labels if reliability cannot be established; report that limitation instead.
- [ ] Never send images to an external analysis service or use Discogs artwork; add focused tests for eligible images, uncertainty, caching, responsiveness, and the no-external-analysis boundary.

## Comments

The reliability gate is not met. The repository has no representative,
permitted Medium-image fixture corpus or independently verified color labels;
its tracked images are UI screenshots. There is also no existing vinyl-color
detector to validate. No inference, Medium-image downloading, or inferred label
has been enabled. A few synthetic images or successful examples would not
establish reliability on actual catalog photography.

Before resuming, obtain a sufficiently varied, permission-cleared local corpus
with independently verified expected outcomes, including the cases in the
epic spec. Evaluate false positive and omission rates on held-out images,
including misleading sleeves and labels, then implement the local bounded
pipeline and its behavioral tests only if the evidence supports it. The
automatic evaluation, caching, responsiveness, and boundary tests remain
unfulfilled; this ticket is not resolved.
