(function () {
  "use strict";

  const ROOMS = [
    {
      kicker: "ROOM 01 / IV · MIND GOES BLANK",
      title: "Ganzfeld Aperture",
      desc: "Raymarched James Turrell–inspired light chamber. Press and hold anywhere until the walls dissolve and depth disappears."
    },
    {
      kicker: "ROOM 02 / IV · LIVING MATTER",
      title: "Morphogenesis (Gray-Scott PDE)",
      desc: "Real-time 256×256 chemical reaction-diffusion solved in Rust WebAssembly. Drag to seed life, or etch your photographs into living coral and gold."
    },
    {
      kicker: "ROOM 03 / IV · ART THAT MAKES YOU THINK",
      title: "The 23rd Paradox",
      desc: "4D raymarched optical hyper-sculpture with 23-fold interference. Drag to rotate through the fourth dimension as inside becomes outside."
    },
    {
      kicker: "ROOM 04 / IV · MEMORY DISSOLUTION",
      title: "18,400 Particles of You",
      desc: "Curl-noise fluid dynamics simulated in Rust WASM. Slide between blank-mind turbulence and photographic recognition, or drop your own photos anywhere."
    }
  ];

  const TWENTY_THREE = [
    "Stare at a single color without borders for thirty seconds and your brain begins inventing light that is not there.",
    "Twenty-three is the smallest prime with consecutive digits—indivisible, and already moving forward.",
    "A photograph does not freeze time; it proves that a moment actually happened once and can never be stolen back.",
    "Most noise disappears the second you stop trying to narrate what you are looking at.",
    "A four-dimensional object casts a three-dimensional shadow the same way a person casts a memory.",
    "Hold your breath for four counts and notice how the room changes temperature.",
    "Two chemicals obeying two simple equations can grow coral, fingerprints, and coastlines without a blueprint.",
    "The eye cannot look directly at its own retina; we only know how we look through someone else’s attention.",
    "Color has no existence outside a nervous system. Every sunset is a private collaboration.",
    "An empty gallery wall is not unfinished—it is giving the mind somewhere to rest.",
    "You have traveled roughly twenty-two billion kilometers around the sun to stand in this exact year.",
    "Chaos and recognition are separated by a single dial.",
    "If you turn a sphere inside out in four dimensions, it never once has to crease or tear.",
    "The quietest art leaves the loudest echo an hour after you leave the room.",
    "Light leaving a star twenty-three years ago is arriving on your skin tonight.",
    "Beauty is often just math that forgot to look mechanical.",
    "When two people sit in silence without reaching for their phones, time slows by half.",
    "Every edge is just a place where two shades of light negotiated a truce.",
    "We remember feelings in higher resolution than facts.",
    "Art that makes you think opens a door. Art that makes your mind go blank lets you sit inside the doorway.",
    "Between zero and one there are more numbers than atoms in the visible universe—and somehow we still find each other.",
    "Nothing worth keeping asks to be rushed.",
    "Happy twenty-third. Keep looking closely at strange, luminous things."
  ];

  /* ---------------- DOM References ---------------- */
  const canvas = document.getElementById("stage");
  const dropVeil = document.getElementById("dropVeil");
  const photoInput = document.getElementById("photoInput");
  const loadPhotosBtn = document.getElementById("loadPhotosBtn");
  const soundBtn = document.getElementById("soundBtn");
  const hideHudBtn = document.getElementById("hideHudBtn");
  const restoreHudBtn = document.getElementById("restoreHudBtn");
  const openFolioBtn = document.getElementById("openFolioBtn");
  const closeFolioBtn = document.getElementById("closeFolioBtn");
  const folioBackdrop = document.getElementById("folioBackdrop");
  const folio = document.getElementById("folio");
  const twentyThreeList = document.getElementById("twentyThreeList");

  const roomBtns = Array.from(document.querySelectorAll(".room-btn"));
  const ctrlGroups = Array.from(document.querySelectorAll(".ctrl-group"));
  const gsModeBtns = Array.from(document.querySelectorAll("[data-gs-mode]"));
  const photoMixSlider = document.getElementById("photoMixSlider");
  const coherenceSlider = document.getElementById("coherenceSlider");
  const prevPhotoBtn = document.getElementById("prevPhotoBtn");
  const nextPhotoBtn = document.getElementById("nextPhotoBtn");
  const photoCounter = document.getElementById("photoCounter");
  const nextKoanBtn = document.getElementById("nextKoanBtn");
  const centerWhisper = document.getElementById("centerWhisper");

  const placardKicker = document.getElementById("placardKicker");
  const placardTitle = document.getElementById("placardTitle");
  const placardDesc = document.getElementById("placardDesc");
  const fpsReadout = document.getElementById("fpsReadout");

  /* ---------------- Runtime State ---------------- */
  let gl = null;
  let wasm = null;
  let programs = {};
  let textures = {};
  let particleVao = null;
  let particleVbo = null;
  let emptyVao = null;

  let currentRoom = 0;
  let photoMix = 0.55;
  let coherence = 0.82;
  let koans = [];
  let koanIdx = 0;
  let whisperTimer = null;

  let pointer = { x: 0.5, y: 0.5, down: false, active: 0, lastX: 0.5, lastY: 0.5 };
  let plates = []; // Array of { name, canvas, isUserPhoto }
  let activePlateIdx = 0;

  let width = 1;
  let height = 1;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  /* ---------------- WebGL2 Helpers ---------------- */
  function compileShader(type, source, label) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const err = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(`GLSL compile error (${label}): ${err}`);
    }
    return sh;
  }

  function createProgram(vertSrc, fragSrc, label) {
    const vs = compileShader(gl.VERTEX_SHADER, vertSrc, `${label}.vert`);
    const fs = compileShader(gl.FRAGMENT_SHADER, fragSrc, `${label}.frag`);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const err = gl.getProgramInfoLog(prog);
      throw new Error(`GLSL link error (${label}): ${err}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return prog;
  }

  function createTexture(w, h, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return tex;
  }

  /* ---------------- Procedural Fine-Art Plates (Default before User Photos) ---------------- */
  function buildProceduralPlates() {
    const out = [];

    // Plate 1: Two Intersecting Solar Orbits (Eclipse)
    {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#080910";
      ctx.fillRect(0, 0, 512, 512);

      const g1 = ctx.createRadialGradient(210, 240, 24, 210, 240, 210);
      g1.addColorStop(0, "#fff2d4");
      g1.addColorStop(0.28, "#e6b46c");
      g1.addColorStop(0.65, "rgba(180, 92, 82, 0.45)");
      g1.addColorStop(1, "rgba(8, 9, 16, 0)");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, 512, 512);

      const g2 = ctx.createRadialGradient(318, 278, 18, 318, 278, 195);
      g2.addColorStop(0, "#d8e6ff");
      g2.addColorStop(0.32, "#6f8fd6");
      g2.addColorStop(0.7, "rgba(68, 52, 126, 0.38)");
      g2.addColorStop(1, "rgba(8, 9, 16, 0)");
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, 512, 512);

      // Luminous intersecting eclipse rings
      ctx.strokeStyle = "#fce7bd";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(216, 256, 124, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "#b9d1ff";
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(296, 256, 124, 0, Math.PI * 2);
      ctx.stroke();

      // 23 tiny golden orbital stars along the rim
      for (let i = 0; i < 23; i++) {
        const a = (i / 23) * Math.PI * 2;
        const sx = 256 + Math.cos(a) * 188;
        const sy = 256 + Math.sin(a) * 188;
        ctx.fillStyle = "#ffe9c0";
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      out.push({ name: "Two Orbits", canvas: c, isUserPhoto: false });
    }

    // Plate 2: XXIII Architectural Light Study
    {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#07070b";
      ctx.fillRect(0, 0, 512, 512);

      const halo = ctx.createRadialGradient(256, 256, 15, 256, 256, 230);
      halo.addColorStop(0, "rgba(240, 198, 132, 0.52)");
      halo.addColorStop(0.55, "rgba(182, 114, 108, 0.24)");
      halo.addColorStop(1, "rgba(7, 7, 11, 0)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, 512, 512);

      ctx.strokeStyle = "#e8c488";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(72, 112, 368, 288);

      ctx.fillStyle = "#fbf2e2";
      ctx.font = '300 132px "Cormorant Garamond", Georgia, serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("XXIII", 256, 258);

      ctx.fillStyle = "#e6bd7d";
      ctx.font = '300 20px "IBM Plex Mono", monospace';
      ctx.fillText("TWENTY-THREE ORBITS", 256, 354);
      out.push({ name: "XXIII Light Plate", canvas: c, isUserPhoto: false });
    }

    // Plate 3: Rothko-Inspired Luminous Horizon
    {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#0b0910";
      ctx.fillRect(0, 0, 512, 512);

      const drawBand = (y, h, c1, c2) => {
        const g = ctx.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, c1);
        g.addColorStop(0.5, c2);
        g.addColorStop(1, c1);
        ctx.fillStyle = g;
        ctx.fillRect(64, y, 384, h);
      };
      drawBand(58, 140, "rgba(196, 112, 92, 0.25)", "#e6a674");
      drawBand(214, 96, "rgba(248, 224, 174, 0.3)", "#fae3b4");
      drawBand(326, 128, "rgba(78, 98, 168, 0.28)", "#6882cf");
      out.push({ name: "Chromatic Horizon", canvas: c, isUserPhoto: false });
    }

    return out;
  }

  /* ---------------- Image → Rust WASM Target + Gray-Scott Field ---------------- */
  function imageToSquareCanvas(img) {
    const size = 512;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");

    // Preserve aspect ratio with tasteful centered cover/contain balance
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const scale = Math.min(size / iw, size / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (size - dw) * 0.5;
    const dy = (size - dh) * 0.5;

    ctx.fillStyle = "#060609";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, dx, dy, dw, dh);
    return c;
  }

  function applyPlateToEngine(plate) {
    if (!wasm || !plate) return;
    const srcCanvas = plate.canvas;

    // 1. Upload full-color photo to WebGL2 texture for Room II (Morphogenesis)
    gl.bindTexture(gl.TEXTURE_2D, textures.photo);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);

    // 2. Write 256×256 grayscale luminance straight into Rust Gray-Scott WASM linear memory
    const gsW = wasm.gs_width();
    const gsH = wasm.gs_height();
    const small = document.createElement("canvas");
    small.width = gsW;
    small.height = gsH;
    const sctx = small.getContext("2d", { willReadFrequently: true });
    sctx.drawImage(srcCanvas, 0, 0, gsW, gsH);
    const sData = sctx.getImageData(0, 0, gsW, gsH).data;

    const gsPhotoPtr = wasm.gs_photo_ptr();
    const gsPhotoMem = new Uint8Array(wasm.memory.buffer, gsPhotoPtr, gsW * gsH);
    for (let y = 0; y < gsH; y++) {
      // Flip Y so GL texture coordinates align cleanly with upright photo
      const srcY = gsH - 1 - y;
      for (let x = 0; x < gsW; x++) {
        const si = (srcY * gsW + x) * 4;
        const luma = Math.round(0.299 * sData[si] + 0.587 * sData[si + 1] + 0.114 * sData[si + 2]);
        gsPhotoMem[y * gsW + x] = luma;
      }
    }

    // 3. Importance-sample 18,400 luminous pixels into Rust ParticleField target buffer
    const ptCount = wasm.pt_count();
    const stride = wasm.pt_target_stride();
    const ptPtr = wasm.pt_target_ptr();
    const ptTargets = new Float32Array(wasm.memory.buffer, ptPtr, ptCount * stride);

    const pCanvas = document.createElement("canvas");
    pCanvas.width = 256;
    pCanvas.height = 256;
    const pctx = pCanvas.getContext("2d", { willReadFrequently: true });
    pctx.drawImage(srcCanvas, 0, 0, 256, 256);
    const px = pctx.getImageData(0, 0, 256, 256).data;

    // Collect non-black pixels with luminance weighting so faces & highlights get rich density
    const candidates = [];
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const i = (y * 256 + x) * 4;
        const r = px[i] / 255;
        const g = px[i + 1] / 255;
        const b = px[i + 2] / 255;
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luma > 0.045) {
          candidates.push({ x, y, r, g, b, w: 0.25 + luma * 1.4 });
        }
      }
    }

    const total = candidates.length;
    if (total > 0) {
      for (let k = 0; k < ptCount; k++) {
        // Golden-ratio quasi-random traversal for smooth uniform coverage
        const idx = Math.floor(((k * 0.61803398875) % 1) * total);
        const c = candidates[idx];
        const jitterX = (Math.random() - 0.5) * (1.2 / 256);
        const jitterY = (Math.random() - 0.5) * (1.2 / 256);
        const nx = (c.x / 255) * 2 - 1 + jitterX;
        const ny = (1 - c.y / 255) * 2 - 1 + jitterY;

        const o = k * stride;
        ptTargets[o] = nx;
        ptTargets[o + 1] = ny;
        ptTargets[o + 2] = Math.min(1, c.r * 1.08 + 0.03);
        ptTargets[o + 3] = Math.min(1, c.g * 1.06 + 0.025);
        ptTargets[o + 4] = Math.min(1, c.b * 1.06 + 0.025);
      }
      wasm.pt_commit_targets();
    }

    updatePhotoCounter();
  }

  function updatePhotoCounter() {
    if (!photoCounter || plates.length === 0) return;
    const p = plates[activePlateIdx];
    const tag = p.isUserPhoto ? "MEMORY" : "PLATE";
    photoCounter.textContent = `${tag} ${activePlateIdx + 1} / ${plates.length}`;
  }

  function switchPlate(delta) {
    if (plates.length === 0) return;
    activePlateIdx = (activePlateIdx + delta + plates.length) % plates.length;
    applyPlateToEngine(plates[activePlateIdx]);
    wasm.pt_pulse(0, 0, 0.35);
    window.AcousticSpace.bell(activePlateIdx);
  }

  async function ingestUserFiles(fileList) {
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) return;

    const loaded = [];
    for (const file of files) {
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = url;
        });
        loaded.push({
          name: file.name,
          canvas: imageToSquareCanvas(img),
          isUserPhoto: true
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    if (loaded.length > 0) {
      // Put user's real photos first (replace procedural placeholders if this is the first drop)
      const hadUserPhotos = plates.some((p) => p.isUserPhoto);
      plates = hadUserPhotos ? [...plates, ...loaded] : loaded;
      activePlateIdx = hadUserPhotos ? plates.length - loaded.length : 0;
      applyPlateToEngine(plates[activePlateIdx]);

      // Gently guide into Memory Field (or re-etch Morphogenesis if already in Room II)
      if (currentRoom === 1) {
        wasm.gs_reset(3);
      } else {
        setRoom(3);
      }
      showWhisper(`Loaded ${loaded.length} ${loaded.length === 1 ? "photograph" : "photographs"} into the exhibition.`, 3200);
    }
  }

  async function loadManifestPhotos() {
    try {
      const res = await fetch("photos/manifest.json", { cache: "no-store" });
      if (!res.ok) return;
      const list = await res.json();
      if (!Array.isArray(list) || list.length === 0) return;

      const loaded = [];
      for (const entry of list) {
        const src = typeof entry === "string" ? entry : entry.src;
        if (!src) continue;
        try {
          const img = await new Promise((resolve, reject) => {
            const im = new Image();
            im.crossOrigin = "anonymous";
            im.onload = () => resolve(im);
            im.onerror = reject;
            im.src = src.startsWith("photos/") ? src : `photos/${src}`;
          });
          loaded.push({
            name: (typeof entry === "object" && entry.caption) || src,
            canvas: imageToSquareCanvas(img),
            isUserPhoto: true
          });
        } catch (_) {
          // Skip broken entry silently
        }
      }

      if (loaded.length > 0) {
        plates = loaded;
        activePlateIdx = 0;
        applyPlateToEngine(plates[0]);
      }
    } catch (_) {
      // No manifest photos yet; procedural art plates stay active
    }
  }

  /* ---------------- UI & Curatorial Helpers ---------------- */
  function showWhisper(text, durationMs = 0) {
    clearTimeout(whisperTimer);
    centerWhisper.textContent = text;
    centerWhisper.classList.add("visible");
    if (durationMs > 0) {
      whisperTimer = setTimeout(() => {
        centerWhisper.classList.remove("visible");
      }, durationMs);
    }
  }

  function hideWhisper() {
    clearTimeout(whisperTimer);
    centerWhisper.classList.remove("visible");
  }

  function setRoom(idx) {
    currentRoom = ((idx % ROOMS.length) + ROOMS.length) % ROOMS.length;
    const meta = ROOMS[currentRoom];
    placardKicker.textContent = meta.kicker;
    placardTitle.textContent = meta.title;
    placardDesc.textContent = meta.desc;

    roomBtns.forEach((b) => b.classList.toggle("active", Number(b.dataset.room) === currentRoom));
    ctrlGroups.forEach((g) => {
      g.hidden = Number(g.dataset.forRoom) !== currentRoom;
    });

    window.AcousticSpace.setRoom(currentRoom);
    window.AcousticSpace.bell(currentRoom * 2);

    if (currentRoom === 2 && koans.length > 0) {
      showWhisper(`“${koans[koanIdx % koans.length]}”`, 0);
    } else {
      hideWhisper();
    }
  }

  function toggleHud(forceHidden) {
    const hidden =
      typeof forceHidden === "boolean"
        ? forceHidden
        : !document.body.classList.contains("hud-hidden");
    document.body.classList.toggle("hud-hidden", hidden);
    restoreHudBtn.hidden = !hidden;
  }

  function setFolioOpen(open) {
    folio.classList.toggle("open", open);
    folio.setAttribute("aria-hidden", String(!open));
  }

  async function loadConfig() {
    try {
      const res = await fetch("config.json");
      if (!res.ok) return;
      const cfg = await res.json();
      if (cfg.exhibitionTitle) {
        document.getElementById("exhibitionTitle").textContent = cfg.exhibitionTitle;
      }
      if (cfg.dedication) {
        document.getElementById("folioDedication").textContent = cfg.dedication;
      }
      if (cfg.signature) {
        document.getElementById("folioSignature").textContent = cfg.signature;
      }
      if (Array.isArray(cfg.paradoxKoans) && cfg.paradoxKoans.length > 0) {
        koans = cfg.paradoxKoans;
      }
    } catch (_) {
      // Fallback defaults already in HTML
    }
    if (koans.length === 0) {
      koans = [
        "A shadow is a three-dimensional object confessing to a two-dimensional wall. What are we confessing to time?",
        "Twenty-three orbits around a star, and somehow two trajectories met on the same millimeter of earth."
      ];
    }
  }

  function populateTwentyThree() {
    twentyThreeList.innerHTML = TWENTY_THREE.map((line) => `<li>${line}</li>`).join("");
  }

  /* ---------------- Resize & Pointer Events ---------------- */
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    if (gl) {
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
  }

  function bindEvents() {
    window.addEventListener("resize", resize);

    roomBtns.forEach((btn) => {
      btn.addEventListener("click", () => setRoom(Number(btn.dataset.room)));
    });

    gsModeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!wasm) return;
        const mode = Number(btn.dataset.gsMode);
        gsModeBtns.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        wasm.gs_reset(mode);
        window.AcousticSpace.bell(mode + 1);
      });
    });

    photoMixSlider.addEventListener("input", () => {
      photoMix = parseFloat(photoMixSlider.value);
      if (wasm) wasm.gs_set_photo_influence(photoMix * 0.75);
    });

    coherenceSlider.addEventListener("input", () => {
      coherence = parseFloat(coherenceSlider.value);
      window.AcousticSpace.modulate(coherence);
    });

    prevPhotoBtn.addEventListener("click", () => switchPlate(-1));
    nextPhotoBtn.addEventListener("click", () => switchPlate(1));

    nextKoanBtn.addEventListener("click", () => {
      koanIdx = (koanIdx + 1) % koans.length;
      showWhisper(`“${koans[koanIdx]}”`, 0);
      if (wasm) wasm.paradox_impulse(0.95, -0.55);
      window.AcousticSpace.bell(koanIdx);
    });

    soundBtn.addEventListener("click", () => {
      const on = window.AcousticSpace.toggle();
      soundBtn.setAttribute("aria-pressed", String(on));
      soundBtn.textContent = on ? "AUDIO: ON" : "AUDIO: OFF";
    });

    hideHudBtn.addEventListener("click", () => toggleHud(true));
    restoreHudBtn.addEventListener("click", () => toggleHud(false));

    openFolioBtn.addEventListener("click", () => setFolioOpen(true));
    closeFolioBtn.addEventListener("click", () => setFolioOpen(false));
    folioBackdrop.addEventListener("click", () => setFolioOpen(false));

    loadPhotosBtn.addEventListener("click", () => photoInput.click());
    photoInput.addEventListener("change", (e) => {
      ingestUserFiles(e.target.files);
      photoInput.value = "";
    });

    // Drag & drop photos anywhere onto the gallery
    let dragDepth = 0;
    window.addEventListener("dragenter", (e) => {
      e.preventDefault();
      dragDepth++;
      dropVeil.classList.add("active");
    });
    window.addEventListener("dragover", (e) => e.preventDefault());
    window.addEventListener("dragleave", () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) dropVeil.classList.remove("active");
    });
    window.addEventListener("drop", (e) => {
      e.preventDefault();
      dragDepth = 0;
      dropVeil.classList.remove("active");
      if (e.dataTransfer && e.dataTransfer.files) {
        ingestUserFiles(e.dataTransfer.files);
      }
    });

    // Canvas pointer interactions per room
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      const nx = e.clientX / width;
      const ny = 1.0 - e.clientY / height;
      pointer.down = true;
      pointer.active = 1.0;
      pointer.x = nx;
      pointer.y = ny;
      pointer.lastX = nx;
      pointer.lastY = ny;

      if (!wasm) return;
      if (currentRoom === 1) {
        seedGrayScottAt(nx, ny, 0.036);
      } else if (currentRoom === 3) {
        const clip = toParticleCoords(nx, ny);
        wasm.pt_pulse(clip.x, clip.y, 0.55);
        window.AcousticSpace.bell(Math.floor(nx * 7));
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      const nx = e.clientX / width;
      const ny = 1.0 - e.clientY / height;
      const dx = nx - pointer.lastX;
      const dy = ny - pointer.lastY;
      pointer.x = nx;
      pointer.y = ny;
      pointer.active = 1.0;

      if (wasm && pointer.down) {
        if (currentRoom === 1) {
          seedGrayScottAt(nx, ny, 0.032);
        } else if (currentRoom === 2) {
          wasm.paradox_impulse(dx * 16.0, dy * 16.0);
        }
      }
      pointer.lastX = nx;
      pointer.lastY = ny;
    });

    const releasePointer = () => {
      pointer.down = false;
    };
    window.addEventListener("pointerup", releasePointer);
    window.addEventListener("pointercancel", releasePointer);

    // Keyboard shortcuts
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && folio.classList.contains("open")) {
        setFolioOpen(false);
        return;
      }
      if (folio.classList.contains("open")) return;

      if (e.key === "1") setRoom(0);
      else if (e.key === "2") setRoom(1);
      else if (e.key === "3") setRoom(2);
      else if (e.key === "4") setRoom(3);
      else if (e.key.toLowerCase() === "h") toggleHud();
      else if (e.key === "ArrowRight") switchPlate(1);
      else if (e.key === "ArrowLeft") switchPlate(-1);
      else if (e.key === " ") {
        e.preventDefault();
        if (currentRoom === 2) {
          nextKoanBtn.click();
        } else if (currentRoom === 3 && wasm) {
          wasm.pt_pulse(0, 0, 0.65);
        } else if (currentRoom === 1 && wasm) {
          wasm.gs_seed_brush(0.5, 0.5, 0.045);
        }
      }
    });
  }

  function seedGrayScottAt(nx, ny, radius) {
    const aspect = width / Math.max(height, 1);
    const sx = (nx - 0.5) * (aspect > 1 ? 1 : aspect) + 0.5;
    const sy = (ny - 0.5) * (aspect > 1 ? 1 / aspect : 1) + 0.5;
    const fx = ((sx % 1) + 1) % 1;
    const fy = ((sy % 1) + 1) % 1;
    wasm.gs_seed_brush(fx, fy, radius);
  }

  function toParticleCoords(nx, ny) {
    const aspect = width / Math.max(height, 1);
    let x = (nx * 2 - 1) / 0.9;
    let y = (ny * 2 - 1) / 0.9;
    if (aspect > 1) x *= aspect;
    else y /= aspect;
    return { x, y };
  }

  /* ---------------- Boot Rust WASM + WebGL2 ---------------- */
  async function boot() {
    populateTwentyThree();
    await loadConfig();
    bindEvents();
    resize();

    gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      powerPreference: "high-performance"
    });

    if (!gl) {
      fpsReadout.textContent = "WEBGL2 REQUIRED";
      showWhisper("This exhibition requires WebGL2.", 0);
      return;
    }

    // Load Rust WebAssembly module + all 6 standalone GLSL shaders in parallel
    const [
      wasmResult,
      fullscreenVert,
      ganzfeldFrag,
      morphoFrag,
      paradoxFrag,
      ptVert,
      ptFrag
    ] = await Promise.all([
      WebAssembly.instantiateStreaming(fetch("art_engine.wasm"), {}).catch(async () => {
        const bytes = await (await fetch("art_engine.wasm")).arrayBuffer();
        return WebAssembly.instantiate(bytes, {});
      }),
      fetch("shaders/fullscreen.vert.glsl").then((r) => r.text()),
      fetch("shaders/ganzfeld.frag.glsl").then((r) => r.text()),
      fetch("shaders/morphogenesis.frag.glsl").then((r) => r.text()),
      fetch("shaders/paradox.frag.glsl").then((r) => r.text()),
      fetch("shaders/particles.vert.glsl").then((r) => r.text()),
      fetch("shaders/particles.frag.glsl").then((r) => r.text())
    ]);

    wasm = wasmResult.instance.exports;
    wasm.init_engine(23_2026_12);

    // Compile GLSL ES 3.00 programs
    programs.ganzfeld = createProgram(fullscreenVert, ganzfeldFrag, "ganzfeld");
    programs.morpho = createProgram(fullscreenVert, morphoFrag, "morphogenesis");
    programs.paradox = createProgram(fullscreenVert, paradoxFrag, "paradox");
    programs.particles = createProgram(ptVert, ptFrag, "particles");

    // Empty VAO for fullscreen triangles
    emptyVao = gl.createVertexArray();

    // Textures for Gray-Scott PDE field (256×256) & active photograph (512×512)
    textures.gsField = createTexture(wasm.gs_width(), wasm.gs_height(), gl.LINEAR, gl.REPEAT);
    textures.photo = createTexture(512, 512, gl.LINEAR, gl.CLAMP_TO_EDGE);

    // Particle VAO / VBO bound directly to Rust WASM interleaved float stream
    const ptCount = wasm.pt_count();
    const ptStride = wasm.pt_stride();
    particleVao = gl.createVertexArray();
    gl.bindVertexArray(particleVao);

    particleVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, particleVbo);
    gl.bufferData(gl.ARRAY_BUFFER, ptCount * ptStride * 4, gl.DYNAMIC_DRAW);

    const byteStride = ptStride * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, byteStride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, byteStride, 2 * 4);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, byteStride, 5 * 4);
    gl.bindVertexArray(null);

    // Prepare procedural fine-art plates, then check photos/manifest.json for real photos
    plates = buildProceduralPlates();
    applyPlateToEngine(plates[0]);
    wasm.gs_set_photo_influence(photoMix * 0.75);
    // Warm up Gray-Scott slightly so Room II is already alive when entered
    wasm.gs_step(90);

    loadManifestPhotos();
    setRoom(0);

    /* ---------------- 60 FPS Rust + GLSL Render Loop ---------------- */
    let lastTime = performance.now();
    let elapsed = 0;
    let frameCount = 0;
    let fpsTimer = 0;

    function loop(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;
      frameCount++;
      fpsTimer += dt;

      if (fpsTimer >= 0.5) {
        const fps = Math.round(frameCount / fpsTimer);
        const detail =
          currentRoom === 1
            ? `${fps} FPS · 256² PDE`
            : currentRoom === 3
            ? `${fps} FPS · 18,400 PARTICLES`
            : currentRoom === 2
            ? `${fps} FPS · 4D RAYMARCH`
            : `${fps} FPS · GANZFELD`;
        fpsReadout.textContent = detail;
        frameCount = 0;
        fpsTimer = 0;
      }

      pointer.active = Math.max(0, pointer.active - dt * 0.45);

      // Advance Rust 4D / Ganzfeld harmonic state
      const holdingGanzfeld = currentRoom === 0 && pointer.down ? 1.0 : 0.0;
      wasm.paradox_step(dt, holdingGanzfeld);
      const statePtr = wasm.paradox_state_ptr();
      const st = new Float32Array(wasm.memory.buffer, statePtr, 16);

      if (currentRoom === 0) {
        renderGanzfeld(st);
      } else if (currentRoom === 1) {
        renderMorphogenesis(elapsed);
      } else if (currentRoom === 2) {
        renderParadox(st);
      } else {
        renderParticles(dt, elapsed);
      }

      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  }

  function renderGanzfeld(st) {
    gl.disable(gl.BLEND);
    gl.useProgram(programs.ganzfeld);
    gl.uniform2f(gl.getUniformLocation(programs.ganzfeld, "uResolution"), canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(programs.ganzfeld, "uPointer"), pointer.x, pointer.y);
    gl.uniform4f(gl.getUniformLocation(programs.ganzfeld, "uState0"), st[0], st[1], st[2], st[3]);
    gl.uniform4f(gl.getUniformLocation(programs.ganzfeld, "uState1"), st[4], st[5], st[6], st[7]);
    gl.uniform4f(gl.getUniformLocation(programs.ganzfeld, "uState2"), st[8], st[9], st[10], st[11]);

    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function renderMorphogenesis(time) {
    // Run 6 PDE integration steps per frame in compiled Rust WASM
    wasm.gs_step(6);

    const gsW = wasm.gs_width();
    const gsH = wasm.gs_height();
    const outPtr = wasm.gs_output_ptr();
    const pixels = new Uint8Array(wasm.memory.buffer, outPtr, gsW * gsH * 4);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures.gsField);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gsW, gsH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures.photo);

    gl.disable(gl.BLEND);
    gl.useProgram(programs.morpho);
    gl.uniform1i(gl.getUniformLocation(programs.morpho, "uField"), 0);
    gl.uniform1i(gl.getUniformLocation(programs.morpho, "uPhoto"), 1);
    gl.uniform2f(gl.getUniformLocation(programs.morpho, "uResolution"), canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(programs.morpho, "uPointer"), pointer.x, pointer.y);
    gl.uniform1f(gl.getUniformLocation(programs.morpho, "uTime"), time);
    gl.uniform1f(gl.getUniformLocation(programs.morpho, "uPhotoMix"), photoMix);

    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function renderParadox(st) {
    gl.disable(gl.BLEND);
    gl.useProgram(programs.paradox);
    gl.uniform2f(gl.getUniformLocation(programs.paradox, "uResolution"), canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(programs.paradox, "uPointer"), pointer.x, pointer.y);
    gl.uniform4f(gl.getUniformLocation(programs.paradox, "uState0"), st[0], st[1], st[2], st[3]);
    gl.uniform4f(gl.getUniformLocation(programs.paradox, "uState1"), st[4], st[5], st[6], st[7]);
    gl.uniform4f(gl.getUniformLocation(programs.paradox, "uState2"), st[8], st[9], st[10], st[11]);
    gl.uniform4f(gl.getUniformLocation(programs.paradox, "uState3"), st[12], st[13], st[14], st[15]);

    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function renderParticles(dt, time) {
    const clip = toParticleCoords(pointer.x, pointer.y);
    wasm.pt_step(
      dt,
      time,
      coherence,
      clip.x,
      clip.y,
      pointer.active,
      pointer.down ? 1 : 0
    );

    const ptCount = wasm.pt_count();
    const ptStride = wasm.pt_stride();
    const ptr = wasm.pt_buffer_ptr();
    const buf = new Float32Array(wasm.memory.buffer, ptr, ptCount * ptStride);

    gl.clearColor(0.022, 0.022, 0.032, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

    gl.useProgram(programs.particles);
    gl.uniform2f(gl.getUniformLocation(programs.particles, "uResolution"), canvas.width, canvas.height);
    gl.uniform1f(gl.getUniformLocation(programs.particles, "uDpr"), dpr);
    gl.uniform1f(gl.getUniformLocation(programs.particles, "uCoherence"), coherence);

    gl.bindVertexArray(particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, particleVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf);
    gl.drawArrays(gl.POINTS, 0, ptCount);
    gl.bindVertexArray(null);
  }

  boot().catch((err) => {
    console.error(err);
    fpsReadout.textContent = "ENGINE ERROR";
    showWhisper("Could not initialize the Rust WebAssembly / WebGL2 engine.", 0);
  });
})();
