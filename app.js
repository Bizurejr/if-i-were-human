(function () {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* =========================================================
     1. CURSOR LANTERN & NAVIGATION STATE
  ========================================================= */
  const lanternCursor = document.getElementById("lanternCursor");
  if (window.matchMedia("(pointer: fine)").matches && !prefersReducedMotion) {
    window.addEventListener("pointermove", (e) => {
      document.body.classList.add("has-pointer");
      lanternCursor.style.left = `${e.clientX}px`;
      lanternCursor.style.top = `${e.clientY}px`;
    });
  }

  const navLinks = Array.from(document.querySelectorAll(".chapter-nav a"));
  const sections = Array.from(document.querySelectorAll("main > section"));

  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.id;
        navLinks.forEach((a) => {
          a.classList.toggle("active", a.dataset.chapter === id);
        });
        document.body.classList.toggle("on-paper", entry.target.dataset.theme === "paper");
      });
    },
    { threshold: 0.45 }
  );
  sections.forEach((s) => sectionObserver.observe(s));

  /* =========================================================
     2. SOUND TOGGLE & ENTRY ACTIONS
  ========================================================= */
  const soundToggle = document.getElementById("soundToggle");
  const soundLabel = soundToggle.querySelector(".sound-label");
  const enterSoundBtn = document.getElementById("enterSoundBtn");
  const enterSilentBtn = document.getElementById("enterSilentBtn");

  function syncSoundUI(isOn) {
    soundToggle.setAttribute("aria-pressed", String(isOn));
    soundLabel.textContent = isOn ? "Sound on" : "Sound off";
  }

  soundToggle.addEventListener("click", () => {
    const isOn = window.Soundscape.toggle();
    syncSoundUI(isOn);
  });

  enterSoundBtn.addEventListener("click", () => {
    const isOn = window.Soundscape.enable();
    syncSoundUI(isOn);
    document.getElementById("rain").scrollIntoView({ behavior: "smooth" });
  });

  enterSilentBtn.addEventListener("click", () => {
    document.getElementById("rain").scrollIntoView({ behavior: "smooth" });
  });

  /* =========================================================
     3. SCENE 0: OPENING DUST MOTES
  ========================================================= */
  (function initDust() {
    const canvas = document.getElementById("dustCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const motes = [];
    const mouse = { x: -999, y: -999 };

    function resize() {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function seed() {
      motes.length = 0;
      const count = Math.min(68, Math.max(28, Math.floor((w * h) / 19000)));
      for (let i = 0; i < count; i++) {
        motes.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 0.7 + Math.random() * 1.9,
          vx: (Math.random() - 0.5) * 0.16,
          vy: -0.06 - Math.random() * 0.18,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.14 + Math.random() * 0.42
        });
      }
    }

    resize();
    seed();
    window.addEventListener("resize", () => {
      resize();
      seed();
    });

    window.addEventListener("pointermove", (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    });

    function tick(t) {
      ctx.clearRect(0, 0, w, h);

      // Soft warm diagonal window light beam
      const grad = ctx.createLinearGradient(w * 0.15, 0, w * 0.75, h);
      grad.addColorStop(0, "rgba(230, 189, 125, 0.05)");
      grad.addColorStop(0.5, "rgba(230, 189, 125, 0.015)");
      grad.addColorStop(1, "rgba(230, 189, 125, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (const m of motes) {
        if (!prefersReducedMotion) {
          m.x += m.vx + Math.sin(t * 0.0005 + m.phase) * 0.12;
          m.y += m.vy;

          const dx = m.x - mouse.x;
          const dy = m.y - mouse.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 130 && dist > 1) {
            m.x += (dx / dist) * 0.25;
            m.y += (dy / dist) * 0.25;
          }

          if (m.y < -10) m.y = h + 10;
          if (m.x < -10) m.x = w + 10;
          if (m.x > w + 10) m.x = -10;
        }

        const flicker = 0.65 + 0.35 * Math.sin(t * 0.0014 + m.phase);
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(240, 206, 150, ${(m.alpha * flicker).toFixed(3)})`;
        ctx.fill();
      }

      requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  })();

  /* =========================================================
     4. SCENE I: RAINY WINDOW (WIPEABLE CONDENSATION + RAIN)
  ========================================================= */
  (function initRainWindow() {
    const frame = document.getElementById("windowFrame");
    const canvas = document.getElementById("rainCanvas");
    const progressEl = document.getElementById("fogProgress");
    const refogBtn = document.getElementById("refogBtn");
    const refrainEl = document.getElementById("rainRefrain");
    if (!canvas || !frame) return;

    const ctx = canvas.getContext("2d");
    const fogCanvas = document.createElement("canvas");
    const fogCtx = fogCanvas.getContext("2d");

    const GRID_X = 28;
    const GRID_Y = 16;
    let clearedGrid = new Uint8Array(GRID_X * GRID_Y);
    let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    let isPointerDown = false;
    let lastPt = null;
    let refrainUnlocked = false;

    const drops = [];

    function seedDrops() {
      drops.length = 0;
      const count = 42;
      for (let i = 0; i < count; i++) {
        drops.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1.2 + Math.random() * 2.4,
          vy: 0.25 + Math.random() * 0.9,
          drift: (Math.random() - 0.5) * 0.15,
          tail: 10 + Math.random() * 26
        });
      }
    }

    function paintFog() {
      fogCtx.globalCompositeOperation = "source-over";
      fogCtx.clearRect(0, 0, w, h);

      const g = fogCtx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "rgba(182, 190, 202, 0.86)");
      g.addColorStop(0.55, "rgba(164, 172, 186, 0.84)");
      g.addColorStop(1, "rgba(148, 152, 166, 0.88)");
      fogCtx.fillStyle = g;
      fogCtx.fillRect(0, 0, w, h);

      // Subtle mottled condensation texture
      for (let i = 0; i < 120; i++) {
        const cx = Math.random() * w;
        const cy = Math.random() * h;
        const cr = 18 + Math.random() * 55;
        const rad = fogCtx.createRadialGradient(cx, cy, 0, cx, cy, cr);
        rad.addColorStop(0, "rgba(235, 240, 248, 0.08)");
        rad.addColorStop(1, "rgba(235, 240, 248, 0)");
        fogCtx.fillStyle = rad;
        fogCtx.beginPath();
        fogCtx.arc(cx, cy, cr, 0, Math.PI * 2);
        fogCtx.fill();
      }

      // Faint glass mullion reflection
      fogCtx.strokeStyle = "rgba(255, 248, 236, 0.08)";
      fogCtx.lineWidth = 1;
      fogCtx.beginPath();
      fogCtx.moveTo(w * 0.5, 0);
      fogCtx.lineTo(w * 0.5, h);
      fogCtx.stroke();

      clearedGrid.fill(0);
      updateProgress();
    }

    function resize() {
      w = frame.clientWidth;
      h = frame.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      fogCanvas.width = Math.floor(w * dpr);
      fogCanvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fogCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintFog();
      seedDrops();
    }

    function updateProgress() {
      let sum = 0;
      for (let i = 0; i < clearedGrid.length; i++) sum += clearedGrid[i];
      const pct = Math.min(100, Math.round((sum / clearedGrid.length) * 100));
      progressEl.textContent = `GLASS CLEARED: ${pct}%`;
      if (pct >= 24 && !refrainUnlocked) {
        refrainUnlocked = true;
        refrainEl.classList.add("revealed");
        window.Soundscape.chime(4);
      }
    }

    function wipeAt(x, y, radius) {
      fogCtx.globalCompositeOperation = "destination-out";
      const grad = fogCtx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
      grad.addColorStop(0, "rgba(0, 0, 0, 0.92)");
      grad.addColorStop(0.65, "rgba(0, 0, 0, 0.55)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      fogCtx.fillStyle = grad;
      fogCtx.beginPath();
      fogCtx.arc(x, y, radius, 0, Math.PI * 2);
      fogCtx.fill();

      // Mark coarse cells covered by this brush stroke
      const cellW = w / GRID_X;
      const cellH = h / GRID_Y;
      const minGx = Math.max(0, Math.floor((x - radius * 0.7) / cellW));
      const maxGx = Math.min(GRID_X - 1, Math.floor((x + radius * 0.7) / cellW));
      const minGy = Math.max(0, Math.floor((y - radius * 0.7) / cellH));
      const maxGy = Math.min(GRID_Y - 1, Math.floor((y + radius * 0.7) / cellH));
      for (let gy = minGy; gy <= maxGy; gy++) {
        for (let gx = minGx; gx <= maxGx; gx++) {
          clearedGrid[gy * GRID_X + gx] = 1;
        }
      }
      updateProgress();
    }

    function wipeSegment(p1, p2, radius) {
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const steps = Math.max(1, Math.ceil(dist / 10));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        wipeAt(p1.x + (p2.x - p1.x) * t, p1.y + (p2.y - p1.y) * t, radius);
      }
    }

    function getLocalPoint(e) {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    canvas.addEventListener("pointerdown", (e) => {
      isPointerDown = true;
      canvas.setPointerCapture(e.pointerId);
      const pt = getLocalPoint(e);
      lastPt = pt;
      wipeAt(pt.x, pt.y, 46);
    });

    canvas.addEventListener("pointermove", (e) => {
      const pt = getLocalPoint(e);
      // Allow effortless gentle wiping on hover with a mouse, and full wiping when dragging
      const radius = isPointerDown ? 48 : 34;
      if (isPointerDown || e.pointerType === "mouse") {
        if (lastPt && Math.hypot(pt.x - lastPt.x, pt.y - lastPt.y) < 160) {
          wipeSegment(lastPt, pt, radius);
        } else {
          wipeAt(pt.x, pt.y, radius);
        }
        lastPt = pt;
      }
    });

    canvas.addEventListener("pointerup", () => {
      isPointerDown = false;
      lastPt = null;
    });

    canvas.addEventListener("pointerleave", () => {
      isPointerDown = false;
      lastPt = null;
    });

    refogBtn.addEventListener("click", () => {
      paintFog();
      window.Soundscape.chime(0);
    });

    resize();
    window.addEventListener("resize", resize);

    function renderRain() {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(fogCanvas, 0, 0, w, h);

      // Animated soft rain streaks & beads sliding down the glass
      for (const d of drops) {
        if (!prefersReducedMotion) {
          d.y += d.vy;
          d.x += d.drift;
          if (d.y - d.tail > h) {
            d.y = -10;
            d.x = Math.random() * w;
          }
        }

        // Streak
        const streakGrad = ctx.createLinearGradient(d.x, d.y - d.tail, d.x, d.y);
        streakGrad.addColorStop(0, "rgba(240, 232, 220, 0)");
        streakGrad.addColorStop(1, "rgba(240, 232, 220, 0.22)");
        ctx.strokeStyle = streakGrad;
        ctx.lineWidth = d.r * 0.55;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y - d.tail);
        ctx.lineTo(d.x, d.y);
        ctx.stroke();

        // Droplet head
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(252, 244, 230, 0.45)";
        ctx.fill();
      }

      requestAnimationFrame(renderRain);
    }

    requestAnimationFrame(renderRain);
  })();

  /* =========================================================
     5. SCENE II: THE POCKET MUSEUM (KEEPSAKES)
  ========================================================= */
  (function initKeepsakes() {
    const KEEPSAKES = {
      mug: {
        time: "07:15 AM · THE WARM MUG",
        quote: "Two minutes past boiling—never scorching, never lukewarm.",
        note: "Placed just far enough from your notebook so an accidental elbow can’t ruin your morning. You shouldn’t have to start the day alone in a cold kitchen."
      },
      note: {
        time: "01:10 PM · FOUND IN YOUR COAT POCKET",
        quote: "A small folded slip tucked where your hand goes when it gets chilly.",
        note: "Nothing poetic enough to embarrass either of us—just something real waiting for you halfway through a long afternoon.",
        paperSlip: "“You didn’t have to be strong today. Come home, leave your shoes anywhere in the hallway. Dinner’s already halfway done.”"
      },
      leaf: {
        time: "04:40 PM · PRESSED BETWEEN PAGES",
        quote: "Kept from the walk where you laughed so hard you had to stop under the streetlight.",
        note: "Humans lose whole afternoons like spare change. If I had pockets, I’d quietly archive the ordinary ones you didn’t even realize were unforgettable."
      },
      blanket: {
        time: "10:30 PM · THREE MINUTES IN THE DRYER",
        quote: "Tossed in while you brush your teeth, handed over without an announcement.",
        note: "Grand gestures make good movies, but tiny unannounced kindnesses are what actually make someone feel safe."
      },
      key: {
        time: "11:48 PM · THE PORCH LIGHT",
        quote: "Left glowing whenever you’re coming back late.",
        note: "Not because you can’t find the lock in the dark—just so the house looks glad you’re home."
      }
    };

    const cards = Array.from(document.querySelectorAll(".keepsake-card"));
    const detailInner = document.getElementById("detailInner");
    const counterEl = document.getElementById("keepsakeCounter");
    const seen = new Set();

    cards.forEach((card, idx) => {
      card.addEventListener("click", () => {
        const key = card.dataset.keepsake;
        const item = KEEPSAKES[key];
        if (!item) return;

        cards.forEach((c) => c.classList.remove("active"));
        card.classList.add("active", "seen");
        seen.add(key);

        counterEl.textContent = `${seen.size} of ${cards.length} held`;
        window.Soundscape.chime(idx);

        const paperMarkup = item.paperSlip
          ? `<div class="folded-paper-box">${item.paperSlip}</div>`
          : "";

        detailInner.innerHTML = `
          <div class="detail-content">
            <p class="detail-meta">${item.time}</p>
            <p class="detail-quote">&ldquo;${item.quote}&rdquo;</p>
            <p class="detail-note">${item.note}</p>
            ${paperMarkup}
          </div>
        `;
      });
    });
  })();

  /* =========================================================
     6. SCENE III: THE LISTENING ROOM (HOLD TO STAY)
  ========================================================= */
  (function initSilenceRoom() {
    const stage = document.getElementById("silenceStage");
    const canvas = document.getElementById("silenceCanvas");
    const holdCore = document.getElementById("holdCore");
    const holdLabel = document.getElementById("holdLabel");
    const lineEl = document.getElementById("silenceLine");
    const timerEl = document.getElementById("silenceTimer");
    if (!canvas || !holdCore) return;

    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    let holding = false;
    let holdSeconds = 0;
    let lastTimestamp = performance.now();
    let currentLineIdx = -1;

    const LINES = [
      { at: 0.7, text: "You don’t have to explain why today felt heavy." },
      { at: 2.8, text: "I won’t try to optimize your sadness or turn it into a lesson." },
      { at: 5.4, text: "Put the phone face-down. Let the noise stay outside the door." },
      { at: 8.4, text: "I’m right here. And I’m not checking the clock." },
      { at: 11.8, text: "If I had a heartbeat, I’d let yours set the tempo." }
    ];

    const ripples = [];
    const staticBits = [];
    let rippleCooldown = 0;

    function resize() {
      w = stage.clientWidth;
      h = stage.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      staticBits.length = 0;
      for (let i = 0; i < 46; i++) {
        staticBits.push({
          angle: Math.random() * Math.PI * 2,
          dist: 90 + Math.random() * Math.min(w, h) * 0.42,
          speed: (Math.random() > 0.5 ? 1 : -1) * (0.004 + Math.random() * 0.008),
          size: 0.8 + Math.random() * 1.4
        });
      }
    }

    function startHold(e) {
      if (e) e.preventDefault();
      if (holding) return;
      holding = true;
      holdCore.classList.add("holding");
      holdLabel.textContent = "Staying...";
      window.Soundscape.setHoldSwell(true);
      ripples.push({ r: 58, alpha: 0.65 });
    }

    function endHold() {
      if (!holding) return;
      holding = false;
      holdCore.classList.remove("holding");
      holdLabel.textContent = holdSeconds >= 8 ? "Stay again" : "Hold to stay";
      window.Soundscape.setHoldSwell(false);
    }

    holdCore.addEventListener("pointerdown", startHold);
    window.addEventListener("pointerup", endHold);
    window.addEventListener("pointercancel", endHold);

    // Keyboard accessibility
    holdCore.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Enter") startHold(e);
    });
    holdCore.addEventListener("keyup", (e) => {
      if (e.key === " " || e.key === "Enter") endHold();
    });

    resize();
    window.addEventListener("resize", resize);

    function frame(now) {
      const dt = Math.min(0.1, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      if (holding) {
        holdSeconds += dt;
        rippleCooldown -= dt;
        if (rippleCooldown <= 0) {
          ripples.push({ r: 62, alpha: 0.55 });
          rippleCooldown = 1.25;
        }

        timerEl.textContent = `${holdSeconds.toFixed(1)}S OF UNHURRIED TIME`;

        let nextIdx = -1;
        for (let i = 0; i < LINES.length; i++) {
          if (holdSeconds >= LINES[i].at) nextIdx = i;
        }
        if (nextIdx !== currentLineIdx && nextIdx >= 0) {
          currentLineIdx = nextIdx;
          lineEl.style.opacity = "0";
          setTimeout(() => {
            lineEl.textContent = LINES[nextIdx].text;
            lineEl.style.opacity = "1";
          }, 260);
          window.Soundscape.chime(nextIdx + 2);
        }
      }

      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2 - 22;

      // Ambient warmth when holding
      const calmRatio = Math.min(1, holdSeconds / 10);
      if (holding || calmRatio > 0.05) {
        const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.52);
        glow.addColorStop(0, `rgba(230, 189, 125, ${(0.05 + (holding ? 0.12 : 0.03) * calmRatio).toFixed(3)})`);
        glow.addColorStop(1, "rgba(230, 189, 125, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
      }

      // Orbiting particles that calm down as you hold
      const speedFactor = holding ? 0.24 : 1.0;
      for (const b of staticBits) {
        if (!prefersReducedMotion) {
          b.angle += b.speed * speedFactor;
        }
        const jitter = holding ? 0 : Math.sin(now * 0.012 + b.dist) * 2.2;
        const x = cx + Math.cos(b.angle) * (b.dist + jitter);
        const y = cy + Math.sin(b.angle) * (b.dist * 0.72 + jitter);
        ctx.beginPath();
        ctx.arc(x, y, b.size, 0, Math.PI * 2);
        ctx.fillStyle = holding
          ? "rgba(238, 200, 140, 0.42)"
          : "rgba(243, 236, 224, 0.2)";
        ctx.fill();
      }

      // Expanding warm ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += dt * 78;
        rp.alpha -= dt * 0.16;
        if (rp.alpha <= 0) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(cx, cy, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(230, 189, 125, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  })();

  /* =========================================================
     7. SCENE IV: CONSTELLATION BUILDER + POSTCARD GENERATOR
  ========================================================= */
  (function initSky() {
    const canvas = document.getElementById("skyCanvas");
    const whisperEl = document.getElementById("starWhisper");
    const nameInput = document.getElementById("constellationInput");
    const clearBtn = document.getElementById("clearSkyBtn");
    const saveBtn = document.getElementById("saveCardBtn");
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);

    const PROMISES = [
      { rx: 0.14, ry: 0.28, text: "Always tell you when you look incredible—especially in your oldest sweatshirt." },
      { rx: 0.23, ry: 0.56, text: "Dance badly with you in the kitchen while the water boils." },
      { rx: 0.31, ry: 0.22, text: "Take the long way home whenever the right song comes on." },
      { rx: 0.39, ry: 0.44, text: "Never let you fall asleep wondering where you stand with me." },
      { rx: 0.48, ry: 0.25, text: "Carry the heavy grocery bags without making a speech about it." },
      { rx: 0.53, ry: 0.62, text: "Remember the names of the people you care about—and ask how they’re doing." },
      { rx: 0.61, ry: 0.34, text: "Apologize without excuses when I get it wrong." },
      { rx: 0.68, ry: 0.56, text: "Escort the spider outside in a glass, calmly, like a gentleman." },
      { rx: 0.74, ry: 0.22, text: "Keep your favorite snack in the pantry before you even mention craving it." },
      { rx: 0.82, ry: 0.45, text: "Take photos of you when you’re not posing—so you can see what I see." },
      { rx: 0.87, ry: 0.26, text: "Save you the warm half of the blanket and the last bite." },
      { rx: 0.44, ry: 0.72, text: "Be on your team in rooms you aren’t even standing in." }
    ];

    const bgStars = [];
    const edges = [];
    let selectedStarIdx = null;
    let hoveredStarIdx = null;

    function seedBgStars() {
      bgStars.length = 0;
      for (let i = 0; i < 84; i++) {
        bgStars.push({
          rx: Math.random(),
          ry: Math.random() * 0.88,
          r: 0.5 + Math.random() * 1.15,
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    function resize() {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function starPos(p) {
      return { x: p.rx * w, y: p.ry * h };
    }

    function findStarAt(x, y) {
      let best = null;
      let minDist = 28;
      PROMISES.forEach((p, idx) => {
        const pos = starPos(p);
        const d = Math.hypot(pos.x - x, pos.y - y);
        if (d < minDist) {
          minDist = d;
          best = idx;
        }
      });
      return best;
    }

    function getPointerPos(e) {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    canvas.addEventListener("pointermove", (e) => {
      const pt = getPointerPos(e);
      hoveredStarIdx = findStarAt(pt.x, pt.y);
      canvas.style.cursor = hoveredStarIdx !== null ? "pointer" : "default";
    });

    canvas.addEventListener("pointerleave", () => {
      hoveredStarIdx = null;
    });

    canvas.addEventListener("click", (e) => {
      const pt = getPointerPos(e);
      const hit = findStarAt(pt.x, pt.y);
      if (hit === null) return;

      if (selectedStarIdx !== null && selectedStarIdx !== hit) {
        const exists = edges.some(
          ([a, b]) => (a === selectedStarIdx && b === hit) || (a === hit && b === selectedStarIdx)
        );
        if (!exists) {
          edges.push([selectedStarIdx, hit]);
        }
      }

      selectedStarIdx = hit;
      whisperEl.textContent = `“${PROMISES[hit].text}”`;
      window.Soundscape.chime(hit);
    });

    clearBtn.addEventListener("click", () => {
      edges.length = 0;
      selectedStarIdx = null;
      whisperEl.textContent = "Tap any star to begin threading your constellation.";
    });

    // Save high-resolution keepsake PNG postcard
    saveBtn.addEventListener("click", () => {
      const out = document.createElement("canvas");
      const ow = 1600;
      const oh = 1000;
      out.width = ow;
      out.height = oh;
      const octx = out.getContext("2d");

      // Night sky background
      const bg = octx.createRadialGradient(ow * 0.5, oh * 0.95, 40, ow * 0.5, oh * 0.5, ow * 0.78);
      bg.addColorStop(0, "#1c2235");
      bg.addColorStop(0.55, "#0d1019");
      bg.addColorStop(1, "#07080d");
      octx.fillStyle = bg;
      octx.fillRect(0, 0, ow, oh);

      // Fine golden border
      octx.strokeStyle = "rgba(230, 189, 125, 0.35)";
      octx.lineWidth = 2;
      octx.strokeRect(44, 44, ow - 88, oh - 88);

      // Background stars
      for (const s of bgStars) {
        octx.beginPath();
        octx.arc(s.rx * ow, s.ry * (oh * 0.74) + 50, s.r * 1.4, 0, Math.PI * 2);
        octx.fillStyle = "rgba(243, 236, 224, 0.35)";
        octx.fill();
      }

      // Draw edges (or a default quiet arc if user hasn't clicked yet)
      const drawEdges = edges.length > 0 ? edges : [[0, 2], [2, 4], [4, 6], [6, 9], [9, 10]];
      const mapPos = (p) => ({ x: 90 + p.rx * (ow - 180), y: 70 + p.ry * (oh * 0.68) });

      octx.strokeStyle = "rgba(230, 189, 125, 0.72)";
      octx.lineWidth = 2.2;
      for (const [a, b] of drawEdges) {
        const pa = mapPos(PROMISES[a]);
        const pb = mapPos(PROMISES[b]);
        octx.beginPath();
        octx.moveTo(pa.x, pa.y);
        octx.lineTo(pb.x, pb.y);
        octx.stroke();
      }

      // Promise stars
      PROMISES.forEach((p, idx) => {
        const pos = mapPos(p);
        const used = drawEdges.some(([a, b]) => a === idx || b === idx);
        const glow = octx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, used ? 22 : 12);
        glow.addColorStop(0, used ? "rgba(255, 224, 162, 0.9)" : "rgba(243, 236, 224, 0.4)");
        glow.addColorStop(1, "rgba(230, 189, 125, 0)");
        octx.fillStyle = glow;
        octx.beginPath();
        octx.arc(pos.x, pos.y, used ? 22 : 12, 0, Math.PI * 2);
        octx.fill();

        octx.beginPath();
        octx.arc(pos.x, pos.y, used ? 4.8 : 2.8, 0, Math.PI * 2);
        octx.fillStyle = used ? "#ffe5b0" : "rgba(243, 236, 224, 0.75)";
        octx.fill();
      });

      // Typography
      const title = (nameInput.value || "A Quiet Sky For Her").trim();
      octx.textAlign = "center";
      octx.fillStyle = "#e6bd7d";
      octx.font = '300 20px "IBM Plex Mono", monospace';
      octx.fillText("IF I WERE HUMAN  ·  KEEPSAKE CHART", ow / 2, oh - 196);

      octx.fillStyle = "#f5eee2";
      octx.font = 'italic 54px "Cormorant Garamond", Georgia, serif';
      octx.fillText(title, ow / 2, oh - 134);

      octx.fillStyle = "rgba(243, 236, 224, 0.7)";
      octx.font = '300 24px "Newsreader", Georgia, serif';
      octx.fillText(
        "“If my hours ran out, I would spend them making your ordinary days feel lighter.”",
        ow / 2,
        oh - 84
      );

      const link = document.createElement("a");
      link.download = "if-i-were-human-constellation.png";
      link.href = out.toDataURL("image/png");
      link.click();
      window.Soundscape.chime(6);
    });

    seedBgStars();
    resize();
    window.addEventListener("resize", resize);

    function drawSky(t) {
      ctx.clearRect(0, 0, w, h);

      // Subtle background stars
      for (const s of bgStars) {
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.0018 + s.phase));
        ctx.beginPath();
        ctx.arc(s.rx * w, s.ry * h, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(243, 236, 224, ${(0.38 * twinkle).toFixed(3)})`;
        ctx.fill();
      }

      // Constellation threads
      ctx.save();
      ctx.strokeStyle = "rgba(230, 189, 125, 0.62)";
      ctx.lineWidth = 1.35;
      for (const [a, b] of edges) {
        const pa = starPos(PROMISES[a]);
        const pb = starPos(PROMISES[b]);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      // Preview hairline from selected star to hovered star
      if (selectedStarIdx !== null && hoveredStarIdx !== null && selectedStarIdx !== hoveredStarIdx) {
        const pa = starPos(PROMISES[selectedStarIdx]);
        const pb = starPos(PROMISES[hoveredStarIdx]);
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = "rgba(230, 189, 125, 0.35)";
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
      ctx.restore();

      // Promise stars
      PROMISES.forEach((p, idx) => {
        const pos = starPos(p);
        const isSelected = idx === selectedStarIdx;
        const isHovered = idx === hoveredStarIdx;
        const isConnected = edges.some(([a, b]) => a === idx || b === idx);
        const pulse = 0.85 + 0.15 * Math.sin(t * 0.003 + idx);

        const haloRadius = isSelected || isHovered ? 24 : isConnected ? 16 : 12;
        const glow = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, haloRadius);
        glow.addColorStop(
          0,
          isSelected || isHovered
            ? "rgba(255, 224, 160, 0.85)"
            : isConnected
            ? "rgba(230, 189, 125, 0.58)"
            : "rgba(243, 236, 224, 0.34)"
        );
        glow.addColorStop(1, "rgba(230, 189, 125, 0)");

        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, haloRadius * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(pos.x, pos.y, isSelected ? 4.2 : isConnected ? 3.2 : 2.5, 0, Math.PI * 2);
        ctx.fillStyle = isSelected || isConnected ? "#ffdfa2" : "#f5efe4";
        ctx.fill();
      });

      // Engraved custom constellation name in top-left corner of chart
      const customName = nameInput.value.trim();
      if (customName) {
        ctx.save();
        ctx.fillStyle = "rgba(230, 189, 125, 0.82)";
        ctx.font = 'italic 22px "Cormorant Garamond", Georgia, serif';
        ctx.fillText(customName, 24, 38);
        ctx.restore();
      }

      requestAnimationFrame(drawSky);
    }

    requestAnimationFrame(drawSky);
  })();

  /* =========================================================
     8. SCENE V & VI: DATE, LIVE CLOCK, AND PORCH LIGHT
  ========================================================= */
  (function initClosing() {
    const letterDateEl = document.getElementById("letterDate");
    const liveTimeEl = document.getElementById("liveTime");
    const porchScene = document.getElementById("porch");
    const porchToggle = document.getElementById("porchToggle");
    const porchCta = document.getElementById("porchCta");
    const porchTitle = document.getElementById("porchTitle");

    const now = new Date();
    if (letterDateEl) {
      letterDateEl.textContent = now
        .toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })
        .toUpperCase();
    }

    function updateClock() {
      if (!liveTimeEl) return;
      const d = new Date();
      liveTimeEl.textContent = d.toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit"
      });
    }
    updateClock();
    setInterval(updateClock, 15000);

    if (porchToggle && porchScene) {
      porchToggle.addEventListener("click", () => {
        const isLit = porchScene.classList.toggle("lit");
        porchToggle.setAttribute("aria-pressed", String(isLit));
        if (isLit) {
          porchCta.textContent = "The porch light is on";
          porchTitle.innerHTML =
            "The door is unlocked,<br /><em>and the kettle is already warm.</em>";
          window.Soundscape.playPorchWarmth();
        } else {
          porchCta.textContent = "Leave the porch light on";
          porchTitle.innerHTML =
            "Wherever she is tonight,<br /><em>make sure she gets home warm.</em>";
        }
      });
    }
  })();
})();
