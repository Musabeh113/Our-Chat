---
name: ourchat-design
description: Designs and redesigns what people see and touch in Our-Chat (دردشتنا) - screens, sheets, games, add-ons, looks, icons, motion. Shows three ideas that work differently as pictures first, waits for the owner to choose, then builds the chosen one from the app's own colours and parts. Use when a request is about how something looks, feels or is used - design, redesign, UI, UX, layout, theme, animation, nicer, easier, modern - or says صمم, تصميم, واجهة, شاشة, شكل, ثيم, ألوان, حركة, أجمل, أسهل, مبتكر. Don't use for a bug that changes nothing people see, for the database, or for translations alone.
---

# Design for Our-Chat

People open Our-Chat to talk with their family and friends. There are children among them, young people and grandparents, on phones that are often small or slow, in Arabic, English or Amharic. The owner wants two things: anybody can use it without being taught, and people like it enough to show it to a friend. A design is good here when it does both.

`AGENTS.md` still holds: who changes which file, draft pull requests, translations, versions.

## How to work

1. **See it first.** Open the screen as it is now, with the stand-in server (`tests/e2e.js` shows how to start it and sign in), at 360×640 in Arabic. Note what takes the most room, and what people came there to do.
2. **Say the job in one sentence:** who opens this, to do what, and the one thing that has to be the easiest. If the request does not tell you, ask the owner one question.
3. **Make three ideas that work differently.** Not one screen in three colours: they differ in what comes first, in the number of steps, or in what the hand does. One is safe, one is bold, one takes something away.
4. **Draw them.** Each idea is a piece of HTML outside the repository, with real words and names, one of them long. `scripts/ideas.js` puts them in the app's own styles (`--help` says how):
   - `--as ar` stands the three side by side. This is the picture that the owner chooses from.
   - `--as ar-dark,en,ar-xl,ar-candy`, for one idea at a time, shows you what breaks: dark, a longer language, the largest text, another look. Repair that before the owner sees it.
5. **Show them and wait.** The owner reads Arabic, on a phone. For each idea write its name, what is new in it, what gets easier, and what it costs. Say which one you would take and why, and ask for a number. Nothing in the app changes before the answer.
6. **Build the chosen one** from the parts below, then go over the list at the end.

For something small (a button, a gap, one sheet that is too tall) leave out the three ideas: show it before and after.

## The look

The app calls its look "Majlis", the room where guests sit together: calm surfaces, cobalt, saffron, and one motif, the eight-point star (khatam), which is two squares with one of them turned.

- **Calm.** One filled button in a view, the others `tonal` or `ghost`. Space separates things first, then a line, and only then a box.
- **Each colour says one thing.** Cobalt (`--accent`): press here, or you are here. Saffron: stars, rewards, a gentle notice. Green (`--ok`): calls, who is online, done. Red (`--err`): end, delete, something went wrong.
- **The star is rare.** The mark, waiting, an empty page, a moment of joy, and very faint behind the messages. Once on a screen. Make it from `.star-mark`, so that it takes the colours of the look.
- **The words are a friend's.** Short, warm, said to one person. A button says what will happen («أنشئ مجموعة»), not «موافق».

## New, and still easy

What makes a design here original is how it works, not what is painted on it. Look for the idea in:

- **The life of these people.** A majlis has a greeting, places to sit, turns to speak, something that goes from hand to hand, and somebody who hosts. A family has a grandmother who would sooner talk than type, a child who cannot read yet, Friday, Ramadan and Eid.
- **The hand.** What is used most is near the thumb, at the bottom.
- **A step that goes away.** Show the thing itself in place of a button that leads to it. Guess, and let people correct the guess.
- **One bold thing.** One idea carries the screen, and everything around it is quiet.

Two tests, before you show an idea:

- Cover the name of the app. If this could be any other app, it is not finished.
- Somebody who only knows WhatsApp sees it for five seconds. If they cannot say what to press, it is too clever.

Leave out:

- What belongs to others: the screens, icons, colours and sounds of WhatsApp, Telegram, Snapchat and the rest. A habit that everybody has is fine (tabs at the bottom, a swipe to answer). A copy is not.
- What every generated design has: purple and blue gradients, glass, a card in a card, a shadow under everything, a big centred title over two buttons.
- Emoji as the icon of something new. They look different on every phone, and do not take the colours of the look.
- What pushes people: a streak that punishes, a false hurry, a way out that is hard to find. Children use this app.

## What to build with

Plain HTML, CSS and JavaScript. No library, no build step, nothing from another site: the app opens without internet.

### Colours

Only the names below, never a colour by hand. Dark mode and about twenty looks (`data-look`) give them other values, so a colour by hand is wrong in most of them. A drawing, a sticker or the board of a game may have its own colours, and is looked at in the dark too.

| For | Use |
|---|---|
| the page, a card or a bar or a sheet, a quiet fill | `--bg`, `--surface`, `--surface-2` |
| words, quieter words, a line | `--ink`, `--sub`, `--line` |
| what is pressed | `--accent`, with `--accent-ink` on it |
| the same, softer | `--accent-soft`, with `--accent` on it |
| a gentle notice, stars | `--saffron-soft`, with `--saffron-ink` on it |
| calls and done, danger | `--ok` with `--ok-ink`, `--err` with `--err-ink`, and `-soft` of both |

- On `--accent` goes `--accent-ink`, never white: in the dark the accent is light.
- `--saffron` is for shapes, not for words. On white its contrast is 2.4.
- Small words are `--ink` or `--sub`. In some looks (sunset, candy) `--accent` on white has a contrast of 3.5, which is enough for a button and too little for small words.

### Text, room and corners

- Every text size is `calc(15px*var(--fs))`, because people can make the text 16% or 32% larger. The steps: 20 the title of a page, 19 of a sheet, 16 what is read, 15 and 14 buttons and rows, 13 what helps, 12 a time or a number and nothing smaller. Weights 400, 600 and 700.
- What holds words has `min-height`, never `height`.
- What is touched is at least `--tap` (44px), and 8px from the next one. Where a button has to look smaller, put its name in the two lists of «Easy to hit» in `css/app.css`: they give it an unseen place around it.
- Gaps of 6, 8, 10 and 12. The side of a page is 14 to 16.
- Corners: 999px a button, a chip, a search field. 14 to 18 a card, a row. 26 a sheet.
- The bottom edge of the phone: `env(safe-area-inset-bottom)`.
- A round button that floats over a list hides its last row: give the list room under it.

### Parts that are there

| For | Use |
|---|---|
| a button | `.m-btn` with `tonal`, `outlined`, `ghost`, `danger`, `sm`, `lg`, `full` |
| a button that is only an icon | `.m-icon-btn` with an `aria-label` |
| an icon | `ic('phone')` in JavaScript, `<i data-ic="phone"></i>` in `index.html`. The names are in `ICONS` in `js/core.js`. A new one is one filled path on 24×24 |
| a sheet | `.modal-backdrop` > `.modal-card` > `.modal-hdr`, with `showModal(id)` and `hideModal(id)`: the back button of the phone closes it too. It is never taller than the screen, and its main button is in sight without scrolling |
| a question | `uiConfirm(title, text, okText, danger)` |
| a short notice, and undo | `toast(text, 'ok')`, and `{action, onAction}` |
| one of a few | `.seg` for a setting, `.chip` for a filter |
| nothing here yet | `.empty-state`: what will be here, and one button |
| a hint under a field | `.field-hint` |

### Motion

- 120 to 260 ms, only `transform` and `opacity`, `cubic-bezier(.2,.9,.3,1)`.
- It shows where a thing came from or where it went. Only waiting moves by itself.
- The fast mode (`html.rocket`) and phones that ask for less motion switch it off. The screen has to be whole without it: nothing stays hidden until an animation ends.

### Three languages

- Arabic goes from right to left. Sides are `inline-start` and `inline-end`, and text is `text-align:start`. Never `left` and `right`.
- An icon that points turns around with the language: `ic('back')`, or the class `flip-x`. A phone, a clock and "play" do not.
- English is a third longer, Amharic is taller. The app's own words wrap and are never cut with "…". Names and messages may be.
- No letter-spacing, and no capitals for effect. Both break Arabic.
- Numbers that people read go through `arDigits()`. Codes and phone numbers do not.
- What people wrote goes through `esc()`, into `<span class="noi18n" dir="auto">`, so that it is not translated.

### Weight

The app is about 540 KB when it opens, and slow phones feel each addition. A new screen that is not needed at once has a file of its own, asked for when it opens: its name in `APP_FILES`, and `loadScript([fileUrl('js/name.js')], ok, fail)`. Drawings are SVG inside the page. A photo only when a drawing cannot do it.

### Games and add-ons

The styles of the games are in `games.js`, and an add-on keeps everything in its own folder. The rules here hold for both. In a game the board takes the room that is left, so that the pieces and the buttons are always in sight.

## Before you say that it is done

Look at the real app, not at the drawing:

- 360×640 and 390×844, and a wide screen (1024×768) if it is there on a computer. What is needed is in sight without scrolling.
- Arabic, English and Amharic.
- Light, dark, and the looks `neon`, `candy` and `blackgold`.
- The three shapes: the original, `majlis` and `barq` (`data-shape`).
- The largest text (`data-fs="xl"`).
- A long name, an empty list, a number over 99, no internet, an answer that is slow.
- With the keyboard open, if there is something to type.
- Every button has words or an `aria-label`, and colour is never the only sign.
- `bash tests/run.sh` passes. When a test looks for words that you changed on purpose, change the test in the same pull request.

Show the owner a picture before and a picture after. Pictures do not go in the repository. Say plainly what you did not look at.
