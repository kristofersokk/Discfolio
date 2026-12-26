# 04: Pressing Search hides saved results when MusicBrainz fails

Status: needs-triage

Typing a new query and pressing Enter before the one-second typing delay asks only for fresh results. If MusicBrainz is unavailable, the sections show the error and Retry, although the server may still have saved results for that query. Before 20/01, Enter showed them. Waiting for the typing delay still does.

Possible fix: when a submitted search fails and its section shows no results, load the saved page and show it with "Could not refresh" and Retry.

Found while building 20/01; it follows from the spec's "submitting the form always asks for fresh results".
