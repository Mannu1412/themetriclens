---
name: teardown
description: Writes, updates or finishes a product teardown on themetriclens.com and wires it into every page that needs it. Use for a new app teardown, for changing numbers or screens in an old one, or when a teardown is missing from the home page, the Teardowns page, search or link previews.
argument-hint: "[app name]"
---

# Teardown

A teardown takes one app, names the number its screens are built to move, shows where that leaks, and offers one fix.

**Request:** $ARGUMENTS

**Needs:** the app and the question worth asking about it. If the request is only to check or fix the wiring, go straight to Wiring. For a new one, ask the owner early for real screenshots: list the exact screens, and carry on with the research while you wait.

## Research and writing (judgement)

1. Look at what exists: `python3 tools/teardown_check.py --all` lists them. Read the newest `TD-GEN` block in `index.html` for the structure.
2. Start from primary sources: filings, shareholder letters, the app itself. Work the numbers out for one order, payment or user. Keep the source and the period for each number.
3. Take the fix everyone suggests and test it against the numbers. If it holds, say so. If it doesn't, that is the story.
4. Open with the user, not with the filing. Plain first person, short sentences. Put each picture or chart next to the point it proves.
5. On cards and captions, say what the number is and its period. Nothing about how it was made. If a number is an estimate, write "about" or "~" there and explain it once in the article.
6. Blur names, addresses, phone numbers, card and order numbers in every screenshot. Use only screens the owner took or drawings you made. Never invent a number or a screen.

If project notes or memory are available, read what they say about teardowns first. They win over this list.

## Wiring (the script checks it)

Follow [wiring.md](wiring.md), then run:

```
python3 tools/teardown_check.py <name>
```

It prints each missing place. Fix them until it exits 0.

## Finish

1. Run the `site-check` skill at `full`. Take pictures of the teardown with `--full`, of `/` and of `/teardowns/`.
2. Open a pull request titled `Teardown: <App>, <angle>`, with the sources in the body. Never merge it: the owner reads it first, and a merge goes live at once.

When you only update an old one, change `updated` in `TEARDOWNS` if the article really changed, and change the same number everywhere it appears: search `index.html`, `tools/build_pages.py` and `js/lab/lab.js` for the old value.

## If something blocks you

- A source won't open: say which, and leave the number out rather than guess.
- No screenshots yet: open the pull request as a draft and list the screens you still need.
- The script exits 2: the name is wrong or `index.html` is broken. Read its message before changing anything.

## What to report

The pull request link, the one-line finding, the numbers you are least sure of with their sources, and the screens still needed.
