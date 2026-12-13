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
