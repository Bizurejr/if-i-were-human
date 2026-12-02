# Adding Your Pictures Together

To weave your real photos into **Room II (Morphogenesis)** and **Room IV (Memory Field)**:

1. Drop any `.jpg`, `.jpeg`, `.png`, `.webp`, or `.avif` photos into this `photos/` folder (you can even upload them directly on GitHub via **Add file → Upload files**).
2. Commit and push to `main`.
3. The GitHub Actions workflow automatically compiles the Rust WebAssembly engine, scans `photos/`, generates `manifest.json`, and deploys your updated gallery to `https://bizurejr.github.io/if-i-were-human/`.

You can also drag-and-drop photos directly onto the live site at any time to preview them immediately in real time.
