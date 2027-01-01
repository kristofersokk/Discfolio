# 13: The Docker image has Inter without its license text

**Type:** implementation

**What to build:** decide whether the built app should carry `src/app/fonts/OFL.txt`, and if so copy it into the standalone output and the Docker image. Found while building [12](./12-the-build-needs-google-fonts.md).

The build copies only the `woff2` files into `.next/static/media`. Their name table holds the copyright notice and the license URL, not the license text. This was the same while `next/font/google` downloaded them.

**Blocked by:** None

**Status:** needs-triage
