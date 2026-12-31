# 08: Stop the Albums from moving up when they replace their Skeletons

**Type:** enhancement

**Status:** needs-triage

**Found in:** [03](./03-put-the-artist-and-discography-in-cards.md), while comparing the built page with the [pictures of 01](../screenshots/42-01/page-loading-1280.png).

While the first Albums load, the Album card Skeletons stand 40px below the filter and sort. The Albums that replace them stand 16px below, so they appear 24px higher. The empty Albums list between the two, with margins of its own, makes the difference. It was so before this epic, and the pictures the user approved show it, so 03 kept it.

To decide: may the Skeletons stand at 16px too, as the Albums do? The loading page would then differ from its picture by those 24px.
