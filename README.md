# Chord Flow · OpenMusicTools

[הורדות](https://openmusictools.github.io/chord-flow/) · [פתיחת האפליקציה](https://openmusictools.github.io/chord-flow/app/)

[הורדת גרסת הבדיקה ל־Windows, ל־Android ולדפדפן](https://github.com/openmusictools/chord-flow/releases/tag/v0.2.1-preview.1)

GitHub Pages serves the root of main. Run npm run build:site after provisioning assets, then commit the refreshed app directory alongside the source. The root index.html serves downloads. Vite uses src/index.html for the application.


Browser, Windows x64 and Android ARM64 prototype. Development requires Node 24, Python 3, Git, curl and (for the Windows shell) Rust, MSVC build tools and WebView2.

    npm ci
    git clone https://github.com/openmirlab/lv-chordia ../lv
    git -C ../lv checkout 91f77c5f829cf5839b7a28af84728153eebd7a53
    git clone https://github.com/openmusictools/chord-lab ../lab
    git -C ../lab checkout e98b511f3b0acf6d4104b7f0b0d143cf0967f4db
    python assets.py ../lv ../lab
    npm test
    npm run build
    npx tauri dev

Only provisioning downloads models. The worker resolves model and DSP URLs locally. Keep generated files private pending redistribution review. Run npm run dev -- --host 127.0.0.1 and python tests/smoke.py on Linux with Chromium, Python Playwright and NumPy.

## Approved scope and progress

Hebrew RTL desktop app for offline playback and analysis. File selection, drag/drop, CPU inference, content cache, transport, timeline, key estimate, display transposition, embedded Chord Lab and JSON export are in prototype testing. IndexedDB stores immutable raw intervals by SHA-256 of file bytes and analyzer version. A metadata rewrite changes the digest. Storage is per WebView profile and may be cleared by the OS or user. No app version in the key.

Remaining milestones include reference parity and licensing, native Windows tests, audio waveform, precise sync, editing and recovery, project persistence, additional exports, dictionary integration upstream, accessibility, packaging and portable validation. No transcription or source separation in v1.

See PROGRESS.md and ROADMAP.md for current status. Run python offline_lab.py after replacing the bundled dictionary manually. assets.py runs this step automatically.

## static browser edition

Run npm run build:web after installing dependencies and provisioning the same local assets as the desktop build. Serve the contents of web-dist at the root or in a subdirectory with a trailing slash. For local testing use python -m http.server 5173 --bind 127.0.0.1 -d web-dist and visit http://127.0.0.1:5173/. Run python tests/smoke.py against that server or set FLOW_URL to another local test directory URL.

Use HTTPS outside localhost. Opening index.html via file:// is unsupported. Serve .mjs as JavaScript and .wasm as application/wasm. Keep relative URLs intact, allow same-origin module workers and WebAssembly, and deploy runtime assets together with cache revalidation. No backend or cross-origin isolation is required for the single-threaded runtime. Supply access control through the hosting provider. Keep private pending license review.

Songs are decoded locally. The browser downloads model assets on first analysis. IndexedDB is specific to the origin and browser profile and can be evicted. The optional offline button installs a scoped service worker and saves the runtime assets (about 48 MiB). Browser storage eviction can remove them. Set FLOW_OFFLINE=1 when running the smoke test to reload and analyze with networking disabled. Browser codec support and memory limits vary. Only desktop Chromium on Linux was tested.

## Platform builds

Run the Platform builds workflow manually on main. The preparation job fetches pinned source snapshots, verifies model files and builds the browser artifact. Native jobs reuse the same local runtime assets. Artifacts expire after seven days.

* Windows x64 requires MSVC, Rust stable and WebView2 for development. Run npm run build:windows to produce NSIS with the offline WebView2 installer. The separate standalone binary requires an installed WebView2 runtime.
* Android ARM64 requires Rust stable, a JDK, Android SDK, NDK_HOME, ANDROID_HOME and JAVA_HOME. Run npm run android:init once per clean checkout, then npm run build:android. The debug APK is for testing. Each clean build can use a new debug key. Back up data before replacing an incompatible installation. Production signing is pending.
* The web edition can run from an HTTPS origin. Run the smoke test on localhost before hosting. Do not deploy publicly while redistribution review is pending.

Test each native app on a clean device with airplane mode, a Hebrew filename, a renamed copy, dictionary playback, file export and an app restart. Verify a second load uses saved analysis. Browser and native apps have independent data stores.

## Rhythm
The web player runs Beat This! small0 locally after chord analysis. Separate keys in IndexedDB allow either engine to reuse a result independently. The tracker assumes a single three- or four-beat grouping. The displayed quarter-note denominator is a convention. The BPM summary uses the median period over four-beat windows. The live cursor follows individual event timestamps. Manual regrouping and bar alignment apply to the open track and its JSON export. Reopening shows the original estimate.

Run python tests/rhythm.py with FLOW_URL pointing to the served application directory to exercise the actual ONNX model on synthetic accents and silence.
