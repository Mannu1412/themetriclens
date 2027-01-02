# Course accounts and project answers (Firebase)

The Break into PM course uses Firebase Auth (email + Google sign-in) and Firestore (progress sync and project answers).

## Files
- `tml-auth.src.js`: source. Bundled to `dist/tml-auth.js`, which gen.py copies to `js/tml-auth.js` in the repo.
- `review.html`: reviewer page. gen.py writes it to `review.html` in the repo with the config filled in. Robots disallow it; it is noindex.
- `firestore.rules`: paste into Firebase console > Firestore Database > Rules, then Publish.
- `firebase-config.json` (add it): the web app config from Firebase console > Project settings > Your apps. These keys are public by design. While this file is missing, the course stays open with no sign-in.

## Build the bundle
```
mkdir -p /tmp/fbbuild && cd /tmp/fbbuild && npm i firebase@13.5.0 esbuild
cp <this folder>/tml-auth.src.js . && npx esbuild tml-auth.src.js --bundle --format=esm --minify --target=es2019 --outfile=tml-auth.js
cp tml-auth.js <this folder>/dist/
```
(The source must sit next to node_modules, or esbuild can't resolve `firebase/*`.)
Then run gen.py on index.html as usual.

## Test locally with emulators
```
cd /tmp/emu   # firebase.json: auth 9099, firestore 8080, rules firestore.rules
npx firebase emulators:start --only auth,firestore --project demo-tml
TML_FB_CONFIG=/tmp/emu-config.json python3 -I gen.py <copy of repo>/index.html   # {"apiKey":"fake-api-key","authDomain":"localhost","projectId":"demo-tml"}
python3 tools/build_pages.py /tmp/emudist && python3 -m http.server -d /tmp/emudist 8000
```
In the browser set `localStorage.tml-emu = "1"` on localhost to use the emulators.

## Data
- `users/{uid}`: name, email, progress (localStorage keys tml-fpj-*).
- `submissions/{uid}_m{N}`: answer, link, status submitted/reviewed, feedback, timestamps.
- `admins/{uid}`: reviewers. To add one: Firestore > `admins` > new document whose ID is the person's UID (Firebase console > Authentication > Users). The page no longer explains this to learners.

## Site-wide account (added 2026-12-13)
- `acct.js` (concatenated before fpj.js into the FPJ-JS block, with the config filled in) puts **Log in** or the avatar menu in the header of every page. On phones it sits inside the menu panel. Its styles are `acct.css`, written unlayered as `<style id="acct-css">` before `</head>`.
- tml-auth.js loads only when needed: on course and profile pages, when the browser is idle for someone signed in on this device (`tml-acct` hint in localStorage), or on a Log in click.
- Progress for both courses syncs: `tml-fpj-*`, `tml-aip-*` and `tml-courses` (when each course was started and last opened). A course counts as started once a lesson is opened or ticked.
- Pushes replace the whole `progress` map (mergeFields), so a course reset also clears it in the account.
- Log out and delete clear this device's progress keys (the account keeps them), for shared computers.
- /profile/ is built from `<script id="tml-cat">` (lesson ids and titles for both courses; the AI PM path's are read from its sidebar in index.html). Course cards: `course_card()` in gen.py, `COURSE_INFO`, covers in `visuals.COURSE`.
- Firestore rules did not change.

## Sign-in domain (added 2026-12-14)
`authDomain` is `themetriclens.com`, not the firebaseapp.com address, so Google's sign-in screen names our site.
netlify.toml proxies `/__/auth/*` and `/__/firebase/*` to `themetriclens-2b20d.firebaseapp.com`.
For this to work, the Google OAuth client (Google Cloud console > APIs & Services > Credentials > "Web client (auto created by Google Service)")
must list `https://themetriclens.com/__/auth/handler` under Authorized redirect URIs, and
themetriclens.com must be in Firebase console > Authentication > Settings > Authorized domains.

## Speed (added 2026-12-14)
- Auth starts with `initializeAuth` and no popup helper. `getAuth()` made phones and Safari load Google's sign-in iframe before reporting who is signed in, so course pages sat on "Checking your sign-in". `signInWithPopup` gets `browserPopupRedirectResolver` directly, and signed-out visitors warm it up in the background (`getRedirectResult`), which Safari needs to allow the popup.
- The page no longer waits for Firebase: the boot script in gen.py shows lessons at once when the `tml-acct` hint says someone is signed in on this device, otherwise the sign-up card, and adds a modulepreload for the bundle. tml-auth.js corrects it when it knows.
- tools/build_pages.py moves the big shared style/script blocks to content-hashed files in /assets/ (cached for a year by _headers) and copies tml-auth.js to /assets/tml-auth.<hash>.js, rewriting every '/js/tml-auth.js' reference. It also adds hover/touch prefetch for links to other pages.

## Admin page and learning activity (added 2026-12-22)
- Class names here start with `lr-`, never `ad-`: ad blockers hide `.ad-card`, `.ad-tabs`, `.ad-grid` and more, which blanked half of this page on Mayank's laptop (2026-12-28). tests/pages.mjs checks this.
- `tml-admin.js`: the whole "Learners and answers" page (Overview, Learners, Project answers). gen.py copies it to `js/tml-admin.js`; tml-auth.js imports it only for admins and passes Firestore calls in, so it has no imports of its own.
- `users/{uid}.stats`: `days[YYYY-MM-DD]` {v: visits, l: lessons done, m: minutes}, `at[course_lesson]` when it was done, `min` and `miss` per lesson, `dev` device type, `src` first source (from `tml-src`, set by acct.js). Sent as increments; unsent counts wait in `tml-stats` on the device. Minutes count only while a lesson is on screen and the person touched the page in the last 2 minutes. The learner can write their own stats, so treat them as a guide, not proof.
- `learnerNotes/{uid}`: private label, note, follow-up date and last email date. Needs the rules in `firestore.rules` published; until then the page works without notes.
- Nudges (`QUIET`, `NUDGES`, `GAP` at the top of tml-admin.js): first at 3 days away, one more a week later, then none. Opened in the admin's own email app, never sent by the site. `learnerNotes.nudges` counts them.
- Submissions have a third status, `again` (another try). Sending a new version sets it back to `submitted`.
- GA4 events: sign_up, login, lesson_done, project_sent.
- Local test: emulators need firebase-tools@14 with Java 21.

## Learner tools (added 2026-12-23)
Source: `plus/`. gen.py writes `plus.css` and `plus.js` into index.html as their own blocks, `extra_views()` adds /practise/ and /done/, and `plus/netlify/` goes to `netlify/functions` and `netlify/lib`.
- **Under every lesson** (`tmlTools`): Save lesson, Ask a question, Study it with AI. The technical skills player calls `tmlTools` itself (tsk.js).
- **Local keys** (synced in `users/{uid}.progress`): `tml-saved`, `tml-week`, `tml-prac` (newest `t` wins), `tml-plan` (newest `u` wins).
- **Firestore:** `questions/{auto}`, `reviews/{uid_course}`, `certs/{12 characters}` (completion pages, readable by anyone with the link), `reviewed/{uid}` (which projects have feedback, written by the admin page), `public/{qa-fpj, qa-aip, qa-tsk, reviews, mail}` (`j` is a JSON string the site reads without signing in). `mail/*` is a log of sent emails that only the server uses. **The new rules must be published before this goes live.**
- The admin page rebuilds `public/*` and `reviewed/*` every time it loads, so deleted or changed questions and reviews come off the site then.
- **Search and practice:** tools/build_pages.py writes `search.json` and `practice.json`. `PRACTICE_SKIP` lists technical skills questions that make no sense away from their film or chart. Check it when those lessons change.
- **Home screen:** `manifest.webmanifest`, `sw.js`, `icon-*.png`. The service worker takes pages from the network first. To test it on localhost, set `localStorage['tml-sw'] = '1'`.

## Emails that send themselves
`netlify/functions/mail.mjs` runs hourly from 9:30 am to 7:30 pm in India and does nothing until these Netlify environment variables exist: `RESEND_API_KEY`, `FIREBASE_KEY`, `MAIL_FROM`. Optional: `MAIL_REPLY_TO`, and `MAIL_ONLY_TO` (test mode: only this address gets emails).
- Feedback and answers: once each. Nudges: after 3 days away, once more a week later, then never. Same numbers as tml-admin.js, and it respects the "Do not email" label and the learner's own choices.
- Addresses come from Firebase Auth and must be confirmed. What a learner's document says is never used.
- `netlify/functions/emails.mjs` is the page behind the stop link.
- While it runs, the admin page hides "due a nudge" (it reads `public/mail`).

## Google login on iPhone and iPad (2026-12-23)
- Firebase's popup opens as a new tab there, and that tab can lose its sessionStorage. The learner then sees "Unable to process request due to missing initial state". So iPhones and iPads don't use the popup.
- Instead: `goToGoogle()` in tml-auth.src.js sends the same tab to Google, `signin-return.html` gets the answer and goes back to the page they were on, and `finishGoogle()` logs them in. It keeps what it needs in localStorage (`tml-gs` on the way out, `tml-gr` on the way back), which every tab can read.
- `/__/auth/handler` is now our `signin-return.html` (netlify.toml). It loads Firebase's own helper for every login that didn't start with `goToGoogle()`, so other phones and computers work as before. No new address is needed in Google Cloud.
- If Google never answers, the next try uses the popup. Deploy previews always use the popup, because Google sends people back to themetriclens.com.
- Inside apps such as LinkedIn or Instagram, Google refuses to log anyone in. The form says so and offers email.
- Test: /mnt/project-files/learner-tools/tests/ios.js (with a stand-in for Google).

## Profile page (redone 2026-12-23)
- Four tabs, one panel each (`data-pf-panel` in gen.py `profile_page`): Courses, Projects, Notes, Account. The address keeps the tab (/profile/#pf-notes). Older links such as #pf-questions open the right tab.
- Progress is always one module at a time: `tmlStep` / `tmlStepPaint` at the top of AIP-JS (source: ai-pm-path-build/aip.js), used by all three courses and the profile. Don't bring back "x of 99 lessons".
- Projects come from `projects` in the lesson list (`cat[...]['projects']` in gen.py) and are grouped by course. A new course with projects needs only its own list there, plus its keys in the database rules.
- "New for you" and the number on the Projects tab: replies not opened yet (`tml-read`, synced). Replies older than 14 days never count as new.
- A project or question opens on its own (`paintRead` in plus.js) with a Back button. The open one is kept in the history entry (`history.state.tmlRead`), and tabs add history entries too, so the phone's Back button goes back one step instead of leaving the page.
- Learner screens say "Mayank", not "me" or "my". A reply is labelled just "Feedback" or "Answer".
- The CSS of the older course styles sits in a layer, and an `!important` there beats one in plus.css. Remove the old rule instead of overriding it.
- `tml-acct.a` remembers that someone is an admin, only so the menu link shows at once (phones too). The admin page checks again.
- Search: `COURSE_TOPICS` in tools/build_pages.py lists what people type when they mean a course. Course first, then its module, then lessons.

## Passwords (2026-12-23)
Sign-up asks for the password twice (`pw`, `pw2`); one Show/Hide switch opens both boxes, and log-in has it too. `node pwtest.js` checks it against a faked account service with the site on :8141.

## What's new note (2026-12-23)
- `NEWS` near the end of plus.js. To announce something, change the items and set `at` to when it goes live. Logged-in learners who joined before `at` see it once, never inside a lesson or the game, with a dot on the account button until they read it. It can be opened again from the account menu.
- Read notes are kept in `tml-read.site` (synced), so closing it on one device closes it on the others.

## Weekly backup (added 2026-12-26)
- `netlify/functions/backup.mjs` (source in `plus/netlify/`) runs on Sundays at 3 am in India. It saves every collection and the account list, without passwords, to Netlify's private storage: Data & Storage > Blobs > `backups`. Copies older than 30 days are deleted; the privacy page says so too.
- It uses `FIREBASE_KEY`. An empty database makes it fail instead of saving an empty copy. New top-level collections are picked up on their own; collections inside documents are not (there are none).
- Each good run writes `public/backup`. The admin page shows the date and warns after 9 days.
- Put data back: `tools/restore.mjs` in the repo. It only looks until you add `--write`, and it leaves newer data alone unless you add `--overwrite`.
- `package.json` exists only for `@netlify/blobs`, which the backup needs.
- Test: `tests/backup.mjs` in the repo.

## Question limit (added 2026-12-26)
- One account can send 10 questions in 24 hours. `limits/{uid}` counts them: `from` (start of the 24 hours), `n`, `q` (the question being counted), `at`. The rules refuse a question that isn't counted in the same write.
- The number is in two places: `ASKS` in tml-auth.src.js and `n <= 10` in firestore.rules.
- Until the new rules are published, questions are sent the old way, without a limit.
- The weekly backup deletes counts older than a day.

## Tests and alerts (added 2026-12-26)
- `tests/` in the repo: `pages.mjs` (every page in a browser), `rules.mjs`, `mail.mjs`, `backup.mjs` (Firebase emulators). `.github/workflows/tests.yml` runs them on every pull request and push to main.
- `.github/workflows/watch.yml` checks the live site, the email job and the weekly backup every half hour. It opens only a few pages, because Netlify answers 403 when a browser on GitHub opens all of them. When something is wrong it opens a GitHub issue assigned to the owner, which GitHub emails, and closes it when things work again.
- A script error in a visitor's browser is counted in Google Analytics as `js_error`.

## The invite-only course (/invite.html)

- **What it is:** a course page that only invited people can open. It isn't in the menu, the sitemap or search.
- **This repo is public, so no lesson, name or email belongs in it.** The lessons and the guest list are in the database, in `invites/*`, which the rules close to every browser. Only `netlify/functions/invite.mjs` reads them, with the same `FIREBASE_KEY` as the emails and the backup.
- **Who gets in:** the function checks the login token on the server, asks Firebase for that account's confirmed email, and compares it with the guest list. Admins always get in. Everyone else gets the same "by invitation" answer.
- **Where it shows:** an invited person sees its card first on /courses/ and in their profile. The title comes from the server after the login check (`?part=card`); everyone else gets nothing, and the page holds no trace of it. The card is remembered in that tab only, for that account.
- **To use it:** open /invite.html as an admin. At the bottom, type the emails (one on each line) and choose the course file. A new file replaces the lessons and progress stays. Take an email off the list and the course closes for that person.
- **Course file:** JSON with `title`, `dek`, `weights`, `domains`, `modules` (ids `m0`, `m1`, ...), `bank` (questions) and `cards`. Lessons use the blocks of the technical skills course, so `js/tsk/tsk.css` and `js/tsk/film.js` are shared: after a change there, look at this page too.
- **The plan:** if the course file has a `plan` (weeks with seven days each, and what to do on each day), the page asks for a first day, shows today's work with ticks, what's left from earlier days, and the whole plan at `#plan`. Practice counts when it's finished; missed flashcards never count as late.
- **Progress** is in `inviteProgress/{uid}`, one document per person, written by the function only. Deleting an account deletes it. The weekly backup copies both collections.
- **Tests:** `tests/invite.mjs` tries to get in without an invitation, with fake and expired logins, and straight from the database.
- `invite.html`, `js/invite.js`, `netlify/functions/invite.mjs` and `tests/invite.mjs` are written in the repo by hand; the generators don't touch them.

## The private page (/shelf.html)

- **What it is:** one page for one login. Its owner uploads a packed file, and that is what opens. An admin sees its card first on /courses/ and in the profile if it is theirs; it isn't in the menu, the sitemap or search, and it is never saved for offline use.
- **This repo is public, so nothing about its contents belongs in it**, in a pull request or in a commit.
- **Who gets in:** the first admin who uploads a file owns it. Every other login, admins included, gets nothing.
- **Where things are:** the files are in this project's private storage (Netlify Blobs, store `shelf`) and aren't in the weekly backup; `shelf/main` in the database holds the title and the version. What the reader writes is in `shelfState`, `shelfDone` and `shelfMisc`, one document for each piece, which the rules close to every browser and the backup copies.
- **The pack:** gzipped JSON with `title`, `dek`, `ids` and `files` (`index.html` and JSON files). The page in it reads its files with `TML_GET(name)` and saves with `TML_LS.open(stateKey, doneKey)`; see the top of `js/shelf.js`. To replace it, open /shelf.html#upload.
- **js/py/** holds pandas and what it needs, as built by Pyodide, and a worker that runs them.
- **Tests:** `tests/shelf.mjs` (who gets in, saving) and `tests/shelf-page.mjs` (the page). Both use made-up data.

## The private board (/board.html)

- **What it is:** a page for one login only: lists of links that come in from feeds, gone through one at a time, and short notes. Only admins see its link ("My board" in the account menu); it isn't in the site menu, the sitemap or search, and it is never saved for offline use.
- **This repo is public, so nothing about its contents belongs in it**, in a pull request or in a commit: not the feeds, the words on the page, or what it is for. All of that is in one settings file, which the owner uploads on the page. Everything is in `board/*` in the database, which the rules close to every browser.
- **Who gets in:** the first admin who uploads settings owns it. Every other login, admins included, gets nothing.
- **Today:** the page opens on a short list for the day, saved with the marks so that it is the same on every device. `rank` in the settings gives items points, and each list says how many it adds a day. Everything else is on one page with search. A hidden name stays out of both until it is shown again in Settings.
- **Files:** PDF and Word files the owner keeps there, up to 4 MB each and 12 in all. They are in this project's private storage (Netlify Blobs, store `board`), come back only through `/api/board` after the same login check, and are not in the weekly backup.
- **Logos:** `logos` in the settings holds a colour and a drawing for a name. Without one, a name shows its first letters. Nothing is loaded from other sites.
- **Fit:** `netlify/lib/fit.mjs` compares each item with what the owner typed in Settings: years (counted from a start month, so they grow), a lowest amount (turned into other countries' money by purchasing power, World Bank 2025), and words that don't suit them. It moves items up or down and says why. It never hides one.
- **Feeds:** `netlify/functions/board-check.mjs` reads them every hour from 7 am to 11 pm in India. `netlify/lib/feeds.mjs` explains what a feed looks like in the settings. New items in a list with `tell: true` are emailed to the owner; the first time a feed is read, nothing is sent. Feeds with `cost: true` share a monthly budget that the owner types in on the page, and stop when it is used up. Settings on the page shows what each feed brought and which one failed.
- **Emails (optional):** `netlify/functions/board-mail.mjs` reads emails that Resend receives. Add a webhook in Resend for `email.received` to `/api/board-mail`, and put its signing secret in Netlify as `BOARD_MAIL_SECRET`. Only senders named in the settings are read.
- **Tests:** `tests/board.mjs` (who gets in, feeds, emails) and `tests/board-page.mjs` (the page). Both use made-up data.
