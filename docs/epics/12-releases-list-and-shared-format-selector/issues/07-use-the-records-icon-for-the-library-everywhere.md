# 07: Use the records icon for the Library everywhere

**Type:** implementation

**What to build:** Ticket 04 gives the Release rows' Library button a records icon: three upright bars, like records on a shelf. The user wants this icon to stand for the Library everywhere in the app, in place of the disc icon used for it today. Find every place where the disc icon means the Library (navigation, the Library page heading, counts, collection buttons and dialogs, empty states and so on) and use the records icon from ticket 04 there instead, through one shared icon component. Where the disc icon means a physical disc, such as the disc-count chip, keep it.

**Blocked by:** 04: Act on Releases from their rows.

**Status:** ready-for-agent

- [ ] One shared Library icon component, the records icon from ticket 04, used wherever the Library is meant.
- [ ] Every use of the disc icon for the Library is replaced; uses that mean a physical disc are kept and listed in the Answer.
- [ ] Accessible names and labels are unchanged.
- [ ] Demo-mode screenshots of each changed place, at desktop and mobile widths, recorded in the Answer.
