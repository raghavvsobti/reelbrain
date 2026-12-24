# Reelbrain: rules for changes

## Website download links

The website must always offer the newest app. `site/download.js` is the only place that holds download addresses.

- Every download button has `data-download="<name>"`, with a matching entry in `site/download.js`. Never write an address with a version or build number into a page.
- The Android workflow replaces `reelbrain.apk` in the `latest` release on each build. A new build needs no website change.
- If you change a release tag, a file name or where a workflow publishes builds, change `site/download.js` in the same commit.
- To pin a build or move to a store, set `url` for that entry.
- After a release, open the site and check that the button downloads the new build.
- The QR code in `site/index.html` holds the same address. If the address changes, draw the QR code again.
