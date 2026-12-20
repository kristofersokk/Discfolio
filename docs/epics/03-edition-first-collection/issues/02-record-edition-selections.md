# 02: Record Edition selections in Library and Wishlist

**Type:** implementation

**Status:** resolved

**What to build:** Make the Library and Wishlist add/edit workflows start at
Edition selection. Collectors can use the standard Edition or a named Edition,
create a named Edition manually, and explicitly save their selections. An
unspecified-release Library selection requires Formats and creates one Copy per
selected Format, while a Wishlist selection can request Formats or any Format.

**Blocked by:** 01: Establish the Edition-first collection model

- [x] Library and Wishlist workflows begin with Edition choices.
- [x] The standard Edition appears before alphabetically sorted named Editions.
- [x] Manual named Edition creation works with incomplete catalog data.
- [x] Selecting a row does not save membership until the user confirms the save.
- [x] Unspecific-release Library selections require one or more Formats.
- [x] Unspecific-release Library selections create one Copy per selected Format.
- [x] Unspecific-release Wishlist selections support selected Formats or any
      Format.
- [x] Client and server input remain validated and errors are clear.

## Answer

Edition-first Library and Wishlist workflows now save named Edition selections
explicitly, create one Copy per selected Format, and preserve independent
Wishlist desires. Focused persistence and browser coverage verify the flows.
