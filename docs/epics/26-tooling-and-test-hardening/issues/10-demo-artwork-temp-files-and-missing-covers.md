# 10: Unique demo artwork temp files and weekly retries of missing covers

**Type:** implementation

**What to build:** The decision for [17/05](../../17-demo-cover-art-and-demo-page/issues/05-demo-artwork-temp-files-and-missing-covers.md). `scripts/demo-artwork.mjs` writes each download to a unique temp file (`${path}.${process.pid}.${random}.part`) and deletes stale `.part` files when a run starts. A dated `missing.json` beside the artwork remembers 404s, and each one is retried 7 days after it was last tried, not on every start.

**Blocked by:** None

**Status:** resolved

- [x] Two runs downloading the same item at once both end with a complete file.
- [x] A 404 is not fetched again within 7 days, and is fetched again after that.
- [x] Stale `.part` files are removed when a run starts.

## Answer

- **Temp files.** Each download, and `missing.json` itself, is written to `<file>.<pid>.<random>.part` and renamed. A failed write or rename deletes its own temp file.
- **Stale means an hour without a write.** A temp file exists only while bytes already in memory are written, so a run that is downloading never has one that old. The process id does not decide: the system reuses ids, and WSL has its own. A run started soon after one was stopped therefore leaves the newest temp file for a later run, which is harmless because no name is shared.
- **Only its own files.** The cleanup looks in the artwork folder and its three kind folders, not deeper, and deletes only regular files named like its own temp files, including the older `<file>.part`.
- **Missing covers.** `missing.json` keeps `kind/id` with the time of the last 404. An entry that is 7 days old, unreadable or dated in the future does not count. Each 404 is written at once, after reading the file again, so stopping a run or running two loses at most an entry, which costs one extra request.
- **Counting.** Missing covers have their own count, `missing`, in the result and the log line. An Artist without a verified portrait is not a 404 and is still tried on every start.

Seen failing first in `tests/demo-artwork.test.ts`: runs downloading the same covers at once (1 failed instead of 0), a download that cannot be stored (its `.part` file stayed), stale temp files (not removed), the 7-day retry, two runs remembering their missing covers and the unreadable list (each counted as failed or fetched again).
