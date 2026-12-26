# 05: Safari may forget the sidebar state after 7 days

**Type:** follow-up

**Found in:** the review of epic 21.

**Status:** needs-triage

## Problem

The browser writes the cookie that remembers the sidebar's form
(`src/components/organisms/sidebar-cookie.ts`), asking for a year. Safari is
believed to cap cookies written by script at 7 days, so a collapsed sidebar may
open expanded again after a week. This is untested.

## Suggestion

Have the server set the cookie.
