# Before you change this project

Whatever is merged into `main` is on the site a minute later, and on every phone that opens the app after that.

1. **After any change to the app, run `tools/bump.sh`, and commit what it writes.** Phones keep the files of the app under a mark that is made from what is in them (`?v=` in `index.html` and `sw.js`). Without this step the change does not reach the phones that have the app, and the app may not open without internet. Run `tools/bump.sh --stamp` again right before merging, if some time has passed.
2. **New Arabic words** need a line in `tools/i18n/en.tsv` and in `tools/i18n/am.tsv`, then `node tools/i18n/build.js`. Do this before step 1.
3. **To take an add-on away**, stickers included: `tools/remove-addon.js`. Its files are not deleted by hand. What an add-on keeps on a phone goes in `ctx.set`, or in an IndexedDB store named `ourchat_ax_<its id>`: only these are emptied when it is taken away, and when someone signs out.
4. **A change to the database** goes in `supabase/migrations/`, and is applied before the app that needs it is merged. Phones with the version before it go on working for a while, so it must suit them too.

This project is public. Keys, passwords and the details of a security hole do not belong here.
