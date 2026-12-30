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

## Commands of Antigravity

Claude writes the prompts for it, and the owner pastes them. Its commands stand first, one or more, and then the task: `/goal /a11y-debugging ...`

- `/plan`: before it builds a game or an add-on. The owner reads the plan before a file changes.
- `/goal`: for a task with an end that can be checked. Write that end in the prompt: without one it can use up the quota.
- `/a11y-debugging`: for words that are too pale, buttons that are too small, and buttons without a name.
- `/debug-optimize-lcp`: for how soon the first screen is there on a slow phone.
- `/ourchat-design`: for what people see and touch. Not `/web-app-development`, which does not know this app.
- `/swarm`: for wide work in parts that do not need each other, with two workers at most. They all draw on the same quota.
- `/schedule in 5 hours and 15 minutes, continue the unfinished work`: sent when a long task has begun, so that it goes on after the quota is back. The computer and the conversation have to stay open. Not tried yet.
- `/learn`: after a mistake in its work was corrected. The owner shows Claude what it wants to save before agreeing to it. It does not go in this file.

Not for this project: `/teamwork`, which is for projects that take days, and `/cookie-debugging`, because the app has no cookies.

This project is public. Keys, passwords and the details of a security hole do not belong here.
