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
- `admins/{uid}`: reviewers. /review.html shows a signed-in user their UID and how to add it.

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
- `tml-admin.js`: the whole "Learners and answers" page (Overview, Learners, Project answers). gen.py copies it to `js/tml-admin.js`; tml-auth.js imports it only for admins and passes Firestore calls in, so it has no imports of its own.
- `users/{uid}.stats`: `days[YYYY-MM-DD]` {v: visits, l: lessons done, m: minutes}, `at[course_lesson]` when it was done, `min` and `miss` per lesson, `dev` device type, `src` first source (from `tml-src`, set by acct.js). Sent as increments; unsent counts wait in `tml-stats` on the device. Minutes count only while a lesson is on screen and the person touched the page in the last 2 minutes. The learner can write their own stats, so treat them as a guide, not proof.
- `learnerNotes/{uid}`: private label, note, follow-up date and last email date. Needs the rules in `firestore.rules` published; until then the page works without notes.
- Nudges (`QUIET`, `NUDGES`, `GAP` at the top of tml-admin.js): first at 3 days away, one more a week later, then none. Opened in the admin's own email app, never sent by the site. `learnerNotes.nudges` counts them.
- Submissions have a third status, `again` (another try). Sending a new version sets it back to `submitted`.
- GA4 events: sign_up, login, lesson_done, project_sent.
- Local test: emulators need firebase-tools@14 with Java 21.
