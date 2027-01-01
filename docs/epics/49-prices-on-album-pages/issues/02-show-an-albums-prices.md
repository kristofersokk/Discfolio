# 02: Show an Album's prices

**Type:** implementation

**What to build:** An Album page shows its Offers from all Stores, at once from what is stored, and fills in newer ones as each Store answers. Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] It works for an Album that is not saved, and for one whose Releases are still loading.
- [ ] Opening the page looks up only what is not fresh. Refresh looks up everything. Leaving the page takes unsent lookups out of the queue.
- [ ] Stored Offers stay readable and in place while newer ones load, and each Store's answer appears when it comes.
- [ ] Each row links to the Offer at its Store, and shows price, Format, Availability with any date, and the age of the price.
- [ ] A Store with no Offer, a broken, a refusing and an unreachable one are told apart in words, with a retry where it can help.
- [ ] Only Formats in My formats are shown, and the section is absent when those have neither vinyl nor CD.
- [ ] Muziker and hhv are links to their search for the Album.
- [ ] Results that arrive are announced to a screen reader without repeating the whole list.
- [ ] The demo has Albums for the states of 01, from the local stand-in, linked from `/demo`. The user guide describes the section.
- [ ] One app test goes from the page through the stand-in and back.
