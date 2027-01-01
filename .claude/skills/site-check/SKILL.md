---
name: site-check
description: Checks themetriclens.com before a push, a pull request or a merge, and writes one report. Use after changing index.html, js, courses, tools, tests or netlify, for "is this ready", "run the checks", "release check" or "check the site", and as the last step of any bug fix or new feature.
argument-hint: "[quick|full]"
---

# Site check

Decides whether a change is ready for a pull request or a merge. The script does the checks that never change. You do the looking.

**Request:** $ARGUMENTS (empty means `full`)

**Needs:** the repo with `origin/main` fetched, Python 3, Node 22. `full` and the pictures also need Playwright.

## Steps

1. Run the script. Use `quick` while you work and `full` once, after the last edit. A level named in the request wins.

   ```
   python3 tools/check.py full
   ```

   Exit 0: all good. 1: a check failed. 2: a check could not run. The report and logs are in the folder it prints.
2. On exit 1, read the failing check's log and fix the cause in the code. Then run only what failed (`node tests/pages.mjs`, `python3 tools/teardown_check.py <name>`), and `full` once more at the end.
3. Act on every line under "To know". When it names a source outside this repo, change that source too. If you can't reach it, say so in the report.
4. If anything people see changed, take pictures of those pages and look at each one:

   ```
   node tools/shots.mjs /blinkit/ /courses/ [--full] [--night]
   ```

   Look for text over a picture, things that touch or sit crooked, cut-off words, a lone word on a line, and night mode colours that don't read. The tests can't see these.
5. Read your own diff once as a reviewer: `git diff origin/main...`. Look for old behaviour that changed by accident, and for a bug fix without a test that fails without it.

## Rules

- Never skip, loosen or delete a test to get a pass.
- Main goes live at once. Don't push to main or merge unless the owner asked for this change to go live.
- Don't publish database rules, send emails or run `tools/restore.mjs --write` as part of a check.
- `could not run` is not a pass. Say which check didn't run and why.
- Accounts, emails and backup are tested on GitHub with the Firebase emulators. Wait for that run before calling such a change ready.

## What to report

One line with the verdict (ready, not ready, or ready except for what didn't run). Then the failed checks with their cause, the pages you looked at, and anything left for the owner. Leave out checks that passed.
