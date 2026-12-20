# Chord Flow · OpenMusicTools

Private Windows x64 prototype. Development requires Node 24, Python 3, Git, curl and (for the Windows shell) Rust, MSVC build tools and WebView2.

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

Remaining milestones include reference parity and licensing, native Windows tests, audio waveform and loops, precise sync, editing and recovery, project persistence, additional exports, dictionary integration upstream, accessibility, packaging and portable validation. No mobile, transcription or source separation in v1.

See PROGRESS.md and ROADMAP.md for current status. Run python offline_lab.py after replacing the bundled dictionary manually. assets.py runs this step automatically.
