# Skills and checks in this repo

For Claude Code. It finds a skill in `.claude/skills/<name>/SKILL.md` when a session starts in this repo, from any computer or in the cloud. Type `/site-check` or `/teardown zepto`, or just ask ("is this ready to go live?") and Claude picks the skill from its description. Another AI tool can read the same files as plain instructions: ask it to follow `.claude/skills/site-check/SKILL.md`.

## What does what

```
you change something
   │
   ├─ python3 tools/check.py ........ script, seconds. Changed scripts, slips, teardown wiring, build
   ├─ /site-check ................... Claude runs the full check, looks at pictures of the pages, reads the diff
   ├─ git push ...................... with the hook on: quick check first, and no push straight to main
   ├─ pull request .................. GitHub runs every test by itself (tests.yml)
   └─ merge ......................... you decide. Netlify puts main live by itself

/teardown <app>
   research and writing (Claude, your screenshots) → wiring.md → tools/teardown_check.py → /site-check full
   → pull request → you read it and merge
```

| Runs by itself | Needs someone to ask | Needs the owner's yes |
|---|---|---|
| Tests on a pull request and on main, the site watch, the Netlify build, and the push hook once it is on | `/site-check`, `/teardown`, and the scripts in `tools/` | Merging, pushing to main, publishing database rules, emails, restoring a backup |

A skill doesn't run on a schedule.

## Set up

- Scripts: Python 3 and Node 22. Browser checks also need `npm install --no-save playwright && npx playwright install chromium`.
- Push hook, optional, once per copy of the repo: `git config core.hooksPath .githooks`

## Change, turn off, remove

- A new place a teardown must appear: `check()` in `tools/teardown_check.py`, and `wiring.md`.
- A new slip to catch: `SLIPS` in `tools/check.py`. It looks only at lines a branch adds.
- A new generator, or one that moved: `SOURCES` in the same file.
- After editing a skill: `claude plugin validate .claude/skills`, then try it in a new session.
- Stop Claude from picking a skill by itself: add `disable-model-invocation: true` to the top of its SKILL.md. `/name` still works.
- Push hook off: `git config --unset core.hooksPath`. For one push: `git push --no-verify`.
- Remove a skill: delete its folder. Remove everything: delete `.claude/skills/`, `.githooks/`, `tools/check.py`, `tools/teardown_check.py` and `tools/shots.mjs`. The site, its build and the GitHub tests don't use them.
