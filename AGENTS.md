# Before you change this project

Whatever is merged into `main` is on the site a minute later, and on every phone that opens the app after that.

Several agents work here at the same time: Claude, often in more than one session, and Antigravity. They do not see each other. All that they know of each other is what is on GitHub.

## Before you start

1. Get the newest `main` and run `node tools/busy.js`. It shows who is changing which files now. Those files are taken until that pull request is merged, closed, or left alone for three days: choose other work, or ask the owner.
2. One task is one new branch from `main`. The branches of Antigravity start with `ag/`. Nobody pushes to `main`.
3. Open a draft pull request with your first commit, and say in it which files you are going to change. This is how the others know that they are taken.

## While you work

4. Change what the task needs, and nothing around it. Tidying, renaming and formatting code that works is what makes two branches collide.
5. **Do not run `tools/bump.sh`.** Every update writes the same lines, the version and the `?v=` marks in `index.html`, `js/core.js` and `sw.js`, so that is done once, at the end (step 12).
6. **New Arabic words** need a line in `tools/i18n/en.tsv` and in `tools/i18n/am.tsv`, then `node tools/i18n/build.js`.
7. **To take an add-on away**, stickers included: `tools/remove-addon.js`. Its files are not deleted by hand. What an add-on keeps on a phone goes in `ctx.set`, or in an IndexedDB store named `ourchat_ax_<its id>`: only these are emptied when it is taken away, and when someone signs out.
8. **A change to the database** goes in `supabase/migrations/`, and is applied before the app that needs it is merged. Phones with the version before it go on working for a while, so it must suit them too.
9. Try your change with a stand-in for the server, or with a test account that the owner gave you. The other accounts, and what is written in them, belong to people.
10. **A new screen, or a change to how something looks or is used**: read `.agents/skills/ourchat-design/SKILL.md` first.

## When it is done

11. Write in the pull request, in Arabic: what changed for the people who use the app, how you tried it, and what you did not try.
12. The owner says when it is merged. Right before that, run `tools/ready.sh`. It takes in what was merged since, gives the update its version, and checks it. Phones keep the files of the app under a mark that is made from what is in them: without this step the change does not reach the phones that have the app, and the app may not open without internet.
13. One merge at a time. If something else went in first, run `tools/ready.sh` again.

## Who does what

- **Antigravity**: the games (`games.js`), the tests that open the app and try it (`tests/`), new add-ons, going over the screens to find what is wrong, and a second look at the pull requests of others. It does not merge, and leaves its pull requests as drafts when they are done. It keeps out of the database, sign-in and encryption, the tools that publish, and this file (`NOT_FOR_AG` in `tools/check.js` is the list). What it needs there, it asks for in its pull request.
- **Claude**: the database, sign-in and encryption, publishing, and the merge when the owner asks for it.
- **All the rest**, such as `js/chat.js`, `css/app.css`, `js/app.js`, `js/calls.js` and `theme.js`, is for whoever has a draft open on it.

This project is public. Keys, passwords and the details of a security hole do not belong here.
