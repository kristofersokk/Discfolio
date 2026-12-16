# 02: Record Edition selections in Library and Wishlist

**Type:** implementation

**Status:** ready-for-agent

**What to build:** Make the Library and Wishlist add/edit workflows start at
Edition selection. Collectors can use the standard Edition or a named Edition,
create a named Edition manually, and explicitly save their selections. An
unspecified-release Library selection requires Formats and creates one Copy per
selected Format, while a Wishlist selection can request Formats or any Format.

**Blocked by:** 01: Establish the Edition-first collection model

- [ ] Library and Wishlist workflows begin with Edition choices.
- [ ] The standard Edition appears before alphabetically sorted named Editions.
- [ ] Manual named Edition creation works with incomplete catalog data.
- [ ] Selecting a row does not save membership until the user confirms the save.
- [ ] Unspecific-release Library selections require one or more Formats.
- [ ] Unspecific-release Library selections create one Copy per selected Format.
- [ ] Unspecific-release Wishlist selections support selected Formats or any
  Format.
- [ ] Client and server input remain validated and errors are clear.
