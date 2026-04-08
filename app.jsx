const { useState, useEffect, useRef, useCallback } = React;

// District number → name mapping (from the SVG labels 1-30)
const DISTRICTS = {
  1: "Chiaia",
  2: "San Ferdinando",
  3: "San Giuseppe",
  4: "Montecalvario",
  5: "Avvocata",
  6: "Stella",
  7: "San Carlo all'Arena",
  8: "Vicaria",
  9: "San Lorenzo",
  10: "Pendino",
  11: "Mercato",
  12: "Porto",
  13: "Vomero",
  14: "Arenella",
  15: "Posillipo",
  16: "Poggioreale",
  17: "Zona Industriale",
  18: "Bagnoli",
  19: "Fuorigrotta",
  20: "Soccavo",
  21: "Pianura",
  22: "Chiaiano",
  23: "Piscinola",
  24: "Marianella",
  25: "Scampia",
  26: "Miano",
  27: "Secondigliano",
  28: "San Pietro a Patierno",
  29: "Ponticelli",
  30: "Barra",
};

// Approximate center positions for each numbered district (from SVG text positions)
const LABEL_POS = {
  1: [485, 458], 2: [405, 457], 3: [501, 403], 4: [476, 407],
  5: [469, 364], 6: [469, 313], 7: [524, 261], 8: [590, 322],
  9: [545, 352], 10: [579, 391], 11: [543, 389], 12: [516, 415],
  13: [398, 412], 14: [371, 341], 15: [273, 613], 16: [653, 297],
  17: [625, 381], 18: [155, 520], 19: [262, 509], 20: [282, 393],
  21: [159, 326], 22: [326, 228], 23: [427, 175], 24: [505, 178],
  25: [549, 142], 26: [457, 104], 27: [653, 198], 28: [808, 307],
  29: [755, 400], 30: [709, 450],
};

const SVG_URL = "https://upload.wikimedia.org/wikipedia/commons/6/62/Quartieri_di_Napoli.svg";

const RETRO_COLORS = {
  bg: "#1a1a2e",
  panel: "#16213e",
  accent: "#0f3460",
  highlight: "#e94560",
  gold: "#f5c518",
  green: "#00ff41",
  cyan: "#00e5ff",
  dimText: "#7a7a9a",
  white: "#eee",
};


// ─── Pixel border helper ───
const pixelBorder = {
  border: `3px solid ${RETRO_COLORS.cyan}`,
  boxShadow: `0 0 8px ${RETRO_COLORS.cyan}44, inset 0 0 8px ${RETRO_COLORS.accent}`,
};

// ─── Chiptune Audio Engine (Web Audio API) ───
const AudioEngine = (() => {
  let ctx = null;
  let muted = false;
  let bgGain = null;
  let bgPlaying = false;
  let bgTimeout = null;

  function getCtx() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  // Play a note (freq 0 = rest/silence)
  function playNote(freq, start, dur, vol = 0.08, type = "square") {
    if (freq === 0) return;
    const c = getCtx();
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(vol, c.currentTime + start);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + start + dur);
    osc.connect(g);
    g.connect(bgGain || c.destination);
    osc.start(c.currentTime + start);
    osc.stop(c.currentTime + start + dur + 0.05);
  }

  // SFX — direct to destination
  function playSfx(freq, dur, vol = 0.12, type = "square") {
    if (muted) return;
    const c = getCtx();
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(c.currentTime);
    osc.stop(c.currentTime + dur + 0.05);
  }

  // Classic arcade chiptune loop
  const s = 0.12;  // sixteenth
  const e = 0.18;  // eighth
  const q = 0.36;  // quarter
  const h = 0.72;  // half

  // Catchy arcade melody (C minor pentatonic, upbeat)
  const melody = [
    // Phrase A — bouncy ascending
    [523, e], [587, e], [622, e], [784, e], [622, e], [587, e], [523, q],
    [466, e], [523, e], [587, e], [622, e], [587, e], [523, e], [466, q],
    // Phrase B — high energy
    [784, e], [784, s], [784, s], [622, e], [523, e], [622, q], [587, q],
    [523, e], [587, e], [622, e], [784, e], [932, q], [784, q],
    // Phrase C — descending resolve
    [622, e], [587, e], [523, e], [466, e], [523, q], [0, q],
    [466, e], [523, e], [587, e], [622, e], [784, e], [622, e], [523, q],
    // Phrase D — staccato ending
    [784, s], [0, s], [784, s], [0, s], [622, s], [0, s], [622, s], [0, s],
    [523, e], [587, e], [622, q], [523, h],
    [0, q],
  ];

  // Driving bass line
  const bass = [
    [131, q], [131, e], [131, e], [156, q], [156, e], [156, e],
    [117, q], [117, e], [117, e], [131, q], [131, e], [131, e],
    [156, q], [156, e], [156, e], [175, q], [175, e], [175, e],
    [131, q], [131, e], [131, e], [156, q], [156, e], [156, e],
    [117, q], [117, e], [117, e], [131, q], [131, e], [131, e],
    [156, q], [156, e], [156, e], [131, q], [131, q],
    [131, s], [0, s], [131, s], [0, s], [131, s], [0, s], [131, s], [0, s],
    [131, q], [131, q], [131, q], [131, q],
    [0, q],
  ];
  function scheduleLoop() {
    if (muted || !bgPlaying) return;
    const c = getCtx();
    if (!bgGain) {
      bgGain = c.createGain();
      bgGain.gain.value = 0.5;
      bgGain.connect(c.destination);
    }

    let t = 0;
    melody.forEach(([freq, dur]) => {
      playNote(freq, t, dur * 0.9, 0.07, "square");
      t += dur;
    });

    let tb = 0;
    bass.forEach(([freq, dur]) => {
      playNote(freq, tb, dur * 0.85, 0.04, "triangle");
      tb += dur;
    });

    const loopLen = t * 1000 + 50;
    bgTimeout = setTimeout(scheduleLoop, loopLen);
  }

  return {
    startBg() {
      if (bgPlaying || muted) return;
      bgPlaying = true;
      scheduleLoop();
    },
    stopBg() {
      bgPlaying = false;
      if (bgTimeout) { clearTimeout(bgTimeout); bgTimeout = null; }
    },
    setMuted(m) {
      muted = m;
      if (m) {
        this.stopBg();
      }
    },
    // Call this to ensure music is on (idempotent — safe to call repeatedly)
    ensurePlaying() {
      if (!muted && !bgPlaying) {
        bgPlaying = true;
        scheduleLoop();
      }
    },
    isMuted() { return muted; },
    sfxCorrect() {
      if (muted) return;
      const c = getCtx();

      // Helper: rising whistle (launch)
      function whistle(delay, dur) {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(300, c.currentTime + delay);
        osc.frequency.exponentialRampToValueAtTime(1800, c.currentTime + delay + dur);
        g.gain.setValueAtTime(0.06, c.currentTime + delay);
        g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + delay + dur);
        osc.connect(g);
        g.connect(c.destination);
        osc.start(c.currentTime + delay);
        osc.stop(c.currentTime + delay + dur + 0.05);
      }

      // Helper: crackle pop (explosion)
      function pop(delay) {
        const bufSize = c.sampleRate * 0.08;
        const buf = c.createBuffer(1, bufSize, c.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 3);
        const src = c.createBufferSource();
        src.buffer = buf;
        const g = c.createGain();
        const filt = c.createBiquadFilter();
        filt.type = "bandpass";
        filt.frequency.value = 2000 + Math.random() * 4000;
        filt.Q.value = 0.5;
        g.gain.setValueAtTime(0.15, c.currentTime + delay);
        g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + delay + 0.12);
        src.connect(filt);
        filt.connect(g);
        g.connect(c.destination);
        src.start(c.currentTime + delay);
      }

      // Launch whistle + first explosion
      whistle(0, 0.3);
      for (let i = 0; i < 6; i++) pop(0.3 + Math.random() * 0.15);

      // Second burst
      whistle(0.5, 0.25);
      for (let i = 0; i < 5; i++) pop(0.75 + Math.random() * 0.15);

      // Crackle tail — scattered pops over 2 seconds
      for (let i = 0; i < 15; i++) {
        const t = 1.0 + Math.random() * 2.5;
        pop(t);
      }

      // Third burst (delayed)
      whistle(1.5, 0.3);
      for (let i = 0; i < 6; i++) pop(1.8 + Math.random() * 0.2);
    },
    sfxWrong() {
      playSfx(200, 0.15, 0.1, "sawtooth");
      setTimeout(() => playSfx(150, 0.25, 0.1, "sawtooth"), 120);
    },
    sfxClick() {
      playSfx(440, 0.05, 0.06);
    },
    sfxFinish() {
      [523, 587, 659, 784, 880].forEach((f, i) => {
        setTimeout(() => playSfx(f, 0.2, 0.1), i * 120);
      });
    },
  };
})();

// ─── Normalize for fuzzy matching ───
function normalize(s) {
  return s.toLowerCase().replace(/[''`]/g, "'").replace(/[^a-z0-9àèéìòù' ]/g, "").trim();
}

function isMatch(guess, answer) {
  const g = normalize(guess);
  const a = normalize(answer);
  if (g === a) return true;
  // allow dropping "san " prefix or common abbreviations
  if (a.startsWith("san ") && g === a.replace("san ", "s. ")) return true;
  if (a.startsWith("san ") && g === a.replace("san ", "")) return true;
  // Levenshtein distance ≤ 2 for longer names
  if (a.length > 5 && levenshtein(g, a) <= 2) return true;
  return false;
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0)
      );
  return dp[m][n];
}


// ─── SVG Map Component ───
function MapView({ svgText, guessed, current, onClickDistrict }) {
  const containerRef = useRef(null);
  const onClickRef = useRef(onClickDistrict);
  onClickRef.current = onClickDistrict;

  // Build a map of district number → text element (persisted across renders)
  const textMapRef = useRef({});
  const shapeMapRef = useRef({});

  useEffect(() => {
    if (!svgText || !containerRef.current) return;
    const div = containerRef.current;
    // Strip DOCTYPE/entity declarations that render as "]>" text
    const cleanSvg = svgText.replace(/<!DOCTYPE[^>]*\[[\s\S]*?\]>/gi, "");
    div.innerHTML = cleanSvg;
    const svg = div.querySelector("svg");
    if (!svg) return;

    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    svg.style.display = "block";
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");

    // Style all district shapes (paths and polygons with #FEFEE9)
    const districtShapes = svg.querySelectorAll('path[fill="#FEFEE9"], polygon[fill="#FEFEE9"]');
    districtShapes.forEach((p) => {
      p.style.cursor = "pointer";
      p.style.transition = "fill 0.3s, stroke 0.3s";
      p.setAttribute("stroke", "#333");
      p.setAttribute("stroke-width", "1.2");
      p.setAttribute("fill", "#2a2a4a");
    });

    // Style text labels and make them clickable
    const tMap = {};
    const texts = svg.querySelectorAll("text");
    const labelPositions = {}; // num → {x, y}
    texts.forEach((t) => {
      const num = parseInt(t.textContent.trim());
      if (!isNaN(num) && num >= 1 && num <= 30) {
        tMap[num] = t;
        t.setAttribute("fill", RETRO_COLORS.dimText);
        t.setAttribute("font-family", "'Press Start 2P', monospace");
        t.setAttribute("font-size", "11");
        t.style.cursor = "pointer";
        t.style.pointerEvents = "auto";

        // Store label center position for point-in-shape matching
        const bbox = t.getBBox ? t.getBBox() : null;
        if (bbox) {
          labelPositions[num] = { x: bbox.x + bbox.width / 2, y: bbox.y + bbox.height / 2 };

          const pad = 8;
          const hit = document.createElementNS("http://www.w3.org/2000/svg", "rect");
          hit.setAttribute("x", bbox.x - pad);
          hit.setAttribute("y", bbox.y - pad);
          hit.setAttribute("width", bbox.width + pad * 2);
          hit.setAttribute("height", bbox.height + pad * 2);
          hit.setAttribute("fill", "transparent");
          hit.style.cursor = "pointer";
          hit.addEventListener("click", () => onClickRef.current?.(num));
          t.parentNode.insertBefore(hit, t);
        }

        t.addEventListener("click", () => onClickRef.current?.(num));
      } else {
        t.setAttribute("fill", RETRO_COLORS.dimText);
        t.setAttribute("font-size", "10");
      }
    });
    textMapRef.current = tMap;

    // Map each district shape to its district number using point-in-fill
    const shapeMapLocal = {};
    districtShapes.forEach((shape) => {
      for (const [numStr, pos] of Object.entries(labelPositions)) {
        const pt = svg.createSVGPoint();
        pt.x = pos.x;
        pt.y = pos.y;
        try {
          if (shape.isPointInFill && shape.isPointInFill(pt)) {
            const num = parseInt(numStr);
            shape.setAttribute("data-district", num);
            if (!shapeMapLocal[num]) shapeMapLocal[num] = [];
            shapeMapLocal[num].push(shape);
            break;
          }
        } catch (e) { /* ignore */ }
      }
      // Add click handler
      shape.addEventListener("click", () => {
        const d = parseInt(shape.getAttribute("data-district"));
        if (d) onClickRef.current?.(d);
      });
    });
    shapeMapRef.current = shapeMapLocal;

    // Background
    const rect = svg.querySelector("rect");
    if (rect) rect.setAttribute("fill", RETRO_COLORS.bg);

    // The big coastline polyline
    svg.querySelectorAll("polyline").forEach((pl) => {
      if (pl.getAttribute("fill") === "#E0E0E0") {
        pl.setAttribute("fill", "#0d1b2a");
        pl.setAttribute("stroke", "#1a3a5c");
      }
      // Remove the lightblue outline polylines
      if (pl.getAttribute("stroke") === "#0978AB") {
        pl.setAttribute("stroke", "none");
      }
    });

    svg.querySelectorAll("line").forEach((l) => {
      l.setAttribute("stroke", RETRO_COLORS.dimText);
    });
    svg.querySelectorAll("polygon").forEach((pg) => {
      if (pg.getAttribute("fill") === "#FEFEE9") return; // handled above as district shape
      pg.setAttribute("fill", "#0d1b2a");
      pg.setAttribute("stroke", "#1a3a5c");
    });
  }, [svgText]);

  // Update label colors and shape highlights based on game state
  useEffect(() => {
    const tMap = textMapRef.current;
    const sMap = shapeMapRef.current;

    // Reset all district shapes to default
    Object.values(sMap).forEach((shapes) => {
      shapes.forEach((s) => {
        s.setAttribute("fill", "#2a2a4a");
        s.setAttribute("stroke", "#333");
      });
    });

    Object.keys(tMap).forEach((numStr) => {
      const num = parseInt(numStr);
      const t = tMap[num];
      if (!t) return;
      if (guessed.has(num)) {
        t.setAttribute("fill", RETRO_COLORS.green);
        t.textContent = DISTRICTS[num];
        t.setAttribute("font-size", "7");
        t.style.cursor = "default";
        // Tint guessed shapes
        if (sMap[num]) sMap[num].forEach((s) => {
          s.setAttribute("fill", "#1a3a2a");
          s.setAttribute("stroke", RETRO_COLORS.green);
          s.style.cursor = "default";
        });
      } else if (num === current) {
        t.setAttribute("fill", RETRO_COLORS.gold);
        t.textContent = String(num);
        t.setAttribute("font-size", "14");
        // Highlight selected shape
        if (sMap[num]) sMap[num].forEach((s) => {
          s.setAttribute("fill", "#3a2a1a");
          s.setAttribute("stroke", RETRO_COLORS.gold);
        });
      } else {
        t.setAttribute("fill", RETRO_COLORS.dimText);
        t.textContent = String(num);
        t.setAttribute("font-size", "11");
        t.style.cursor = "pointer";
      }
    });
  }, [guessed, current]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: "100%",
        overflow: "hidden",
        background: RETRO_COLORS.bg,
      }}
    />
  );
}


// ─── Retro Button ───
function RetroBtn({ children, onClick, color = RETRO_COLORS.cyan, disabled = false, style = {} }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        fontFamily: "'Press Start 2P', monospace",
        fontSize: 10,
        padding: "8px 16px",
        background: disabled ? "#333" : RETRO_COLORS.accent,
        color: disabled ? "#666" : color,
        border: `2px solid ${disabled ? "#555" : color}`,
        cursor: disabled ? "default" : "pointer",
        textTransform: "uppercase",
        letterSpacing: 1,
        transition: "all 0.2s",
        ...style,
      }}
      onMouseEnter={(e) => {
        if (!disabled) {
          e.target.style.background = color;
          e.target.style.color = RETRO_COLORS.bg;
        }
      }}
      onMouseLeave={(e) => {
        if (!disabled) {
          e.target.style.background = RETRO_COLORS.accent;
          e.target.style.color = color;
        }
      }}
    >
      {children}
    </button>
  );
}

// ─── Scanline overlay ───
function Scanlines() {
  return (
    <div
      style={{
        position: "fixed",
        top: 0, left: 0, right: 0, bottom: 0,
        pointerEvents: "none",
        zIndex: 9999,
        background:
          "repeating-linear-gradient(0deg, rgba(0,0,0,0.15) 0px, rgba(0,0,0,0.15) 1px, transparent 1px, transparent 3px)",
      }}
    />
  );
}

// ─── Blinking cursor ───
function Blink({ children }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const id = setInterval(() => setOn((v) => !v), 530);
    return () => clearInterval(id);
  }, []);
  return <span style={{ opacity: on ? 1 : 0 }}>{children}</span>;
}


// ─── Fireworks Effect ───
function Fireworks({ info }) {
  const canvasRef = useRef(null);
  const particlesRef = useRef([]);
  const rafRef = useRef(null);
  const wavesRef = useRef(null);

  useEffect(() => {
    if (!info) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width = window.innerWidth;
    const H = canvas.height = window.innerHeight;

    const colors = ["#e94560", "#f5c518", "#00ff41", "#00e5ff", "#fff", "#ff6b35", "#ff00ff", "#ffaa00"];

    // Convert SVG district position to screen coordinates
    // Uses SVG's own CTM (current transform matrix) for accurate mapping
    const mapEl = document.querySelector("svg");
    let originX = W / 2, originY = H / 3;
    if (info.district && LABEL_POS[info.district] && mapEl) {
      try {
        const [sx, sy] = LABEL_POS[info.district];
        const pt = mapEl.createSVGPoint();
        pt.x = sx;
        pt.y = sy;
        const ctm = mapEl.getScreenCTM();
        if (ctm) {
          const screenPt = pt.matrixTransform(ctm);
          originX = screenPt.x;
          originY = screenPt.y;
        }
      } catch (e) { /* fallback to center */ }
    }

    function spawnBurst(cx, cy, count) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
        const speed = 2 + Math.random() * 8;
        particlesRef.current.push({
          x: cx, y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - Math.random() * 3,
          life: 1,
          decay: 0.003 + Math.random() * 0.005,
          color: colors[Math.floor(Math.random() * colors.length)],
          size: 2 + Math.random() * 5,
        });
      }
    }

    // Initial big burst from the district
    spawnBurst(originX, originY, 100);

    // Schedule 12 waves over 4 seconds — spreading across the whole screen
    const waveTimers = [];
    for (let w = 1; w <= 12; w++) {
      const t = setTimeout(() => {
        // First few waves near the district, later ones all over the screen
        let cx, cy;
        if (w <= 4) {
          const spread = 60 + w * 30;
          cx = originX + (Math.random() - 0.5) * spread;
          cy = originY + (Math.random() - 0.5) * spread;
        } else {
          cx = Math.random() * W;
          cy = Math.random() * H * 0.7;
        }
        spawnBurst(cx, cy, 50 + Math.floor(Math.random() * 40));
      }, w * 330);
      waveTimers.push(t);
    }
    wavesRef.current = waveTimers;

    let running = true;
    function frame() {
      if (!running) return;
      ctx.clearRect(0, 0, W, H);
      particlesRef.current = particlesRef.current.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.04;
        p.vx *= 0.995;
        p.life -= p.decay;
        if (p.life <= 0) return false;
        ctx.globalAlpha = Math.min(1, p.life * 1.5);
        ctx.fillStyle = p.color;
        const s = Math.max(1, Math.floor(p.size * p.life));
        ctx.fillRect(Math.floor(p.x), Math.floor(p.y), s, s);
        // Sparkle trail
        if (Math.random() < 0.3) {
          ctx.globalAlpha = p.life * 0.4;
          ctx.fillRect(Math.floor(p.x - p.vx), Math.floor(p.y - p.vy), Math.max(1, s - 1), Math.max(1, s - 1));
        }
        return true;
      });
      ctx.globalAlpha = 1;
      if (particlesRef.current.length > 0) {
        rafRef.current = requestAnimationFrame(frame);
      }
    }
    rafRef.current = requestAnimationFrame(frame);

    return () => {
      running = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (wavesRef.current) wavesRef.current.forEach(clearTimeout);
    };
  }, [info]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "fixed",
        top: 0, left: 0,
        width: "100vw", height: "100vh",
        pointerEvents: "none",
        zIndex: 9998,
        imageRendering: "pixelated",
      }}
    />
  );
}

// ─── District List Sidebar (freeplay) ───
function DistrictList({ guessed, current, onClickName }) {
  // Sort names alphabetically for the list
  const sorted = Object.keys(DISTRICTS)
    .map(Number)
    .sort((a, b) => DISTRICTS[a].localeCompare(DISTRICTS[b]));

  return (
    <div
      style={{
        width: 260,
        flexShrink: 0,
        background: RETRO_COLORS.panel,
        borderLeft: `2px solid ${RETRO_COLORS.accent}`,
        overflowY: "auto",
        padding: "8px 0",
      }}
    >
      <p style={{
        fontSize: 10,
        color: RETRO_COLORS.cyan,
        textAlign: "center",
        padding: "4px 8px 8px",
        borderBottom: `1px solid ${RETRO_COLORS.accent}`,
        marginBottom: 4,
      }}>
        {current != null ? "NOW PICK A NAME ↓" : "CLICK MAP, THEN NAME"}
      </p>
      {sorted.map((num) => {
        const isGuessed = guessed.has(num);
        const clickable = !isGuessed && current != null;
        return (
          <div
            key={num}
            onClick={() => clickable && onClickName(num)}
            style={{
              padding: "5px 10px",
              cursor: clickable ? "pointer" : "default",
              opacity: isGuessed ? 0.4 : 1,
              transition: "background 0.15s",
            }}
            onMouseEnter={(e) => {
              if (clickable) e.currentTarget.style.background = "#1a2a4a";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
            }}
          >
            <span style={{
              fontSize: 11,
              color: isGuessed
                ? RETRO_COLORS.green
                : clickable
                ? RETRO_COLORS.white
                : RETRO_COLORS.dimText,
              textDecoration: isGuessed ? "line-through" : "none",
            }}>
              {DISTRICTS[num]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Main Game ───
function App() {
  const [svgText, setSvgText] = useState(null);
  const [loading, setLoading] = useState(true);
  const [gameState, setGameState] = useState("menu"); // menu | playing | finished
  const [mode, setMode] = useState("sequential"); // sequential | random | freeplay
  const [queue, setQueue] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [guessed, setGuessed] = useState(new Set());
  const [guess, setGuess] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [skips, setSkips] = useState(0);
  const [hints, setHints] = useState(0);
  const [hintText, setHintText] = useState("");
  const [startTime, setStartTime] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [clickedDistrict, setClickedDistrict] = useState(null);
  const [muted, setMuted] = useState(false);
  const [fireworkInfo, setFireworkInfo] = useState(null);
  const inputRef = useRef(null);

  // Start/stop music based on game state
  useEffect(() => {
    if ((gameState === "menu" || gameState === "playing") && !muted) {
      AudioEngine.ensurePlaying();
    } else {
      AudioEngine.stopBg();
    }
    if (gameState === "finished") {
      AudioEngine.sfxFinish();
    }
  }, [gameState, muted]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    AudioEngine.setMuted(next);
    if (!next) AudioEngine.ensurePlaying();
  };

  // Load SVG
  useEffect(() => {
    fetch(SVG_URL)
      .then((r) => r.text())
      .then((text) => {
        setSvgText(text);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  // Timer
  useEffect(() => {
    if (gameState !== "playing") return;
    const id = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [gameState, startTime]);

  const currentDistrict = queue[currentIdx];

  const startGame = (m) => {
    setMode(m);
    const nums = Object.keys(DISTRICTS).map(Number);
    let q;
    if (m === "random") {
      q = [...nums].sort(() => Math.random() - 0.5);
    } else if (m === "freeplay") {
      q = []; // no queue — player clicks districts
    } else {
      q = nums;
    }
    setQueue(q);
    setCurrentIdx(0);
    setGuessed(new Set());
    setGuess("");
    setFeedback(null);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setSkips(0);
    setHints(0);
    setHintText("");
    setClickedDistrict(null);
    setStartTime(Date.now());
    setElapsed(0);
    setGameState("playing");
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  const handleClickDistrict = useCallback((num) => {
    if (guessed.has(num)) return;
    AudioEngine.sfxClick();
    setClickedDistrict(num);
    setGuess("");
    setFeedback(null);
    setHintText("");
    if (mode !== "freeplay") {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [guessed, mode]);

  // Freeplay: player clicked a name in the sidebar to associate with the selected district
  const handleClickName = useCallback((nameNum) => {
    if (clickedDistrict == null) return;
    const correctName = DISTRICTS[clickedDistrict];
    const pickedName = DISTRICTS[nameNum];
    if (pickedName === correctName) {
      // Correct match
      AudioEngine.sfxCorrect();
      setFireworkInfo({ district: clickedDistrict, key: Date.now() });
      const newGuessed = new Set(guessed);
      newGuessed.add(clickedDistrict);
      setGuessed(newGuessed);
      const newStreak = streak + 1;
      setStreak(newStreak);
      if (newStreak > bestStreak) setBestStreak(newStreak);
      setScore((s) => s + 10 + newStreak * 2);
      setFeedback({ type: "correct", text: `✓ ${correctName}` });
      setClickedDistrict(null);
      if (newGuessed.size >= 30) {
        setTimeout(() => setGameState("finished"), 1200);
      } else {
        setTimeout(() => setFeedback(null), 900);
      }
    } else {
      // Wrong match
      AudioEngine.sfxWrong();
      setStreak(0);
      setScore((s) => Math.max(0, s - 2));
      setFeedback({ type: "wrong", text: `✗ ${pickedName} is not #${clickedDistrict}` });
      setTimeout(() => setFeedback(null), 1200);
    }
  }, [clickedDistrict, guessed, streak, bestStreak]);

  // The district being answered: clicked one takes priority, otherwise queue-based
  const activeDistrict = clickedDistrict != null ? clickedDistrict : currentDistrict;

  const handleGuess = () => {
    if (!guess.trim() || activeDistrict == null) return;
    const answer = DISTRICTS[activeDistrict];
    if (isMatch(guess, answer)) {
      AudioEngine.sfxCorrect();
      setFireworkInfo({ district: activeDistrict, key: Date.now() });
      const newGuessed = new Set(guessed);
      newGuessed.add(activeDistrict);
      setGuessed(newGuessed);
      const newStreak = streak + 1;
      setStreak(newStreak);
      if (newStreak > bestStreak) setBestStreak(newStreak);
      setScore((s) => s + 10 + newStreak * 2);
      setFeedback({ type: "correct", text: `✓ ${answer}` });
      setHintText("");
      setGuess("");
      setClickedDistrict(null);
      // Check if all 30 done
      if (newGuessed.size >= 30) {
        setTimeout(() => setGameState("finished"), 1200);
      } else if (clickedDistrict == null) {
        // sequential mode: advance queue
        if (currentIdx + 1 >= queue.length) {
          setTimeout(() => setGameState("finished"), 1200);
        } else {
          setTimeout(() => {
            setCurrentIdx((i) => i + 1);
            setFeedback(null);
            inputRef.current?.focus();
          }, 900);
        }
      } else {
        setTimeout(() => {
          setFeedback(null);
        }, 900);
      }
    } else {
      AudioEngine.sfxWrong();
      setStreak(0);
      setFeedback({ type: "wrong", text: `✗ Try again...` });
      setScore((s) => Math.max(0, s - 2));
      setTimeout(() => {
        setFeedback(null);
        inputRef.current?.focus();
      }, 800);
    }
    setGuess("");
  };

  const handleSkip = () => {
    if (activeDistrict == null) return;
    const answer = DISTRICTS[activeDistrict];
    setStreak(0);
    setSkips((s) => s + 1);
    setFeedback({ type: "skip", text: `→ ${answer}` });
    setHintText("");
    setGuess("");
    setClickedDistrict(null);
    if (clickedDistrict == null) {
      if (currentIdx + 1 >= queue.length) {
        setTimeout(() => setGameState("finished"), 1200);
      } else {
        setTimeout(() => {
          setCurrentIdx((i) => i + 1);
          setFeedback(null);
          inputRef.current?.focus();
        }, 1200);
      }
    } else {
      setTimeout(() => setFeedback(null), 1200);
    }
  };

  const handleHint = () => {
    if (activeDistrict == null) return;
    const answer = DISTRICTS[activeDistrict];
    const revealed = hintText.length || 1;
    const next = Math.min(revealed + 1, answer.length);
    setHintText(answer.substring(0, next) + "…");
    setHints((h) => h + 1);
    setScore((s) => Math.max(0, s - 3));
    inputRef.current?.focus();
  };

  const formatTime = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") handleGuess();
  };


  // ─── MENU SCREEN ───
  if (gameState === "menu") {
    return (
      <div
        onClick={() => { AudioEngine.ensurePlaying(); }}
        style={{ textAlign: "center", height: "100vh", overflow: "auto", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}
      >
        <Scanlines />
        <h1
          style={{
            fontFamily: "'Press Start 2P', monospace",
            fontSize: 42,
            color: RETRO_COLORS.gold,
            textShadow: `0 0 30px ${RETRO_COLORS.gold}88, 0 0 60px ${RETRO_COLORS.gold}44`,
            marginBottom: 12,
            lineHeight: 1.5,
          }}
        >
          QUARTIERI
          <br />
          DI NAPOLI
        </h1>
        <p style={{ fontSize: 12, color: RETRO_COLORS.cyan, marginBottom: 30, lineHeight: 1.8 }}>
          ── Name all 30 districts ──
        </p>

        {loading ? (
          <p style={{ fontSize: 10, color: RETRO_COLORS.dimText }}>
            Loading map<Blink>_</Blink>
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 18, alignItems: "center" }}>
            <RetroBtn onClick={() => startGame("random")} color={RETRO_COLORS.gold} style={{ fontSize: 13, padding: "12px 24px" }}>
              ▶ Random Order
            </RetroBtn>
            <RetroBtn onClick={() => startGame("freeplay")} color={RETRO_COLORS.cyan} style={{ fontSize: 13, padding: "12px 24px" }}>
              ▶ Free Play (click map)
            </RetroBtn>
            <div style={{ marginTop: 20, ...pixelBorder, padding: 16, maxWidth: 500, textAlign: "left" }}>
              <p style={{ fontSize: 8, color: RETRO_COLORS.dimText, lineHeight: 2 }}>
                HOW TO PLAY:<br />
                Click a district number on the map, or follow the<br />
                sequence, then type the quartiere name and press ENTER.<br />
                Use HINT for a letter, SKIP to reveal and move on.<br />
                Streaks give bonus points. Hints and skips cost points.
              </p>
            </div>
          </div>
        )}

        <p style={{ fontSize: 7, color: RETRO_COLORS.dimText, marginTop: 40 }}>
          INSERT COIN TO CONTINUE
          <Blink> ▮</Blink>
        </p>
        <p
          onClick={(e) => { e.stopPropagation(); toggleMute(); }}
          style={{ fontSize: 12, marginTop: 16, cursor: "pointer", userSelect: "none" }}
          title={muted ? "Unmute" : "Mute"}
        >
          {muted ? "🔇" : "🔊"}
        </p>
      </div>
    );
  }

  // ─── FINISHED SCREEN ───
  if (gameState === "finished") {
    const total = mode === "freeplay" ? 30 : queue.length;
    const correct = guessed.size;
    const pct = Math.round((correct / total) * 100);
    const grade =
      pct === 100 ? "S" : pct >= 90 ? "A" : pct >= 70 ? "B" : pct >= 50 ? "C" : "D";
    const gradeColor =
      grade === "S"
        ? RETRO_COLORS.gold
        : grade === "A"
        ? RETRO_COLORS.green
        : grade === "B"
        ? RETRO_COLORS.cyan
        : RETRO_COLORS.highlight;

    return (
      <div style={{ textAlign: "center", paddingTop: 30, height: "100vh", overflow: "auto" }}>
        <Scanlines />
        <h2
          style={{
            fontFamily: "'Press Start 2P', monospace",
            fontSize: 18,
            color: RETRO_COLORS.gold,
            textShadow: `0 0 20px ${RETRO_COLORS.gold}88`,
            marginBottom: 20,
          }}
        >
          GAME OVER
        </h2>

        <div
          style={{
            ...pixelBorder,
            display: "inline-block",
            padding: 24,
            background: RETRO_COLORS.panel,
            textAlign: "left",
            lineHeight: 2.4,
            fontSize: 10,
          }}
        >
          <p>
            <span style={{ color: RETRO_COLORS.dimText }}>GRADE: </span>
            <span style={{ color: gradeColor, fontSize: 20 }}>{grade}</span>
          </p>
          <p>
            <span style={{ color: RETRO_COLORS.dimText }}>SCORE: </span>
            <span style={{ color: RETRO_COLORS.gold }}>{score}</span>
          </p>
          <p>
            <span style={{ color: RETRO_COLORS.dimText }}>CORRECT: </span>
            <span style={{ color: RETRO_COLORS.green }}>
              {correct}/{total} ({pct}%)
            </span>
          </p>
          <p>
            <span style={{ color: RETRO_COLORS.dimText }}>TIME: </span>
            <span style={{ color: RETRO_COLORS.cyan }}>{formatTime(elapsed)}</span>
          </p>
          <p>
            <span style={{ color: RETRO_COLORS.dimText }}>BEST STREAK: </span>
            <span style={{ color: RETRO_COLORS.gold }}>{bestStreak}</span>
          </p>
          <p>
            <span style={{ color: RETRO_COLORS.dimText }}>SKIPS: </span>
            <span style={{ color: RETRO_COLORS.highlight }}>{skips}</span>
          </p>
          <p>
            <span style={{ color: RETRO_COLORS.dimText }}>HINTS USED: </span>
            <span style={{ color: RETRO_COLORS.highlight }}>{hints}</span>
          </p>
        </div>

        <div style={{ marginTop: 24 }}>
          <RetroBtn onClick={() => setGameState("menu")} color={RETRO_COLORS.gold}>
            ↻ Play Again
          </RetroBtn>
        </div>

        {svgText && (
          <div style={{ marginTop: 20, maxWidth: 900, marginLeft: "auto", marginRight: "auto" }}>
            <MapView svgText={svgText} highlighted={null} guessed={guessed} current={null} />
          </div>
        )}
      </div>
    );
  }


  // ─── PLAYING SCREEN ───
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100vw", height: "100vh", overflow: "hidden" }}>
      <Scanlines />
      <Fireworks info={fireworkInfo} />

      {/* Top HUD bar */}
      <div
        style={{
          flexShrink: 0,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "8px 16px",
          background: RETRO_COLORS.panel,
        }}
      >
        <div style={{ fontSize: 9, color: RETRO_COLORS.dimText }}>
          <span style={{ color: RETRO_COLORS.gold }}>★ {score}</span>
          {"  "}
          <span style={{ color: RETRO_COLORS.cyan }}>⏱ {formatTime(elapsed)}</span>
        </div>
        <div style={{ fontSize: 9, color: RETRO_COLORS.dimText }}>
          {guessed.size}/{mode === "freeplay" ? 30 : queue.length}
          {"  "}
          {streak > 0 && (
            <span style={{ color: RETRO_COLORS.highlight }}>
              🔥×{streak}
            </span>
          )}
          {"  "}
          <span
            onClick={toggleMute}
            style={{ cursor: "pointer", fontSize: 12, userSelect: "none" }}
            title={muted ? "Unmute" : "Mute"}
          >
            {muted ? "🔇" : "🔊"}
          </span>
        </div>
      </div>

      {/* Progress bar */}
      <div
        style={{
          flexShrink: 0,
          height: 4,
          background: RETRO_COLORS.accent,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${(guessed.size / (mode === "freeplay" ? 30 : queue.length || 1)) * 100}%`,
            background: `linear-gradient(90deg, ${RETRO_COLORS.green}, ${RETRO_COLORS.cyan})`,
            transition: "width 0.5s",
          }}
        />
      </div>

      {/* Map + optional sidebar */}
      <div style={{ flex: 1, minHeight: 0, overflow: "hidden", display: "flex" }}>
        <div style={{ flex: 1, minWidth: 0, overflow: "hidden", position: "relative" }}>
          <span style={{
            position: "absolute",
            top: 24,
            left: 24,
            zIndex: 5,
            fontFamily: "'Press Start 2P', monospace",
            fontSize: 18,
            color: RETRO_COLORS.gold,
            textShadow: `0 0 10px ${RETRO_COLORS.gold}66`,
            pointerEvents: "none",
            lineHeight: 1.8,
          }}>
            QUARTIERI<br />DI NAPOLI
          </span>
          {svgText && (
            <MapView
              svgText={svgText}
              guessed={guessed}
              current={activeDistrict}
              onClickDistrict={handleClickDistrict}
            />
          )}
        </div>
        {mode === "freeplay" && (
          <DistrictList
            guessed={guessed}
            current={activeDistrict}
            onClickName={handleClickName}
          />
        )}
      </div>

      {/* Bottom control panel */}
      <div
        style={{
          flexShrink: 0,
          padding: "10px 16px 12px",
          background: RETRO_COLORS.panel,
          textAlign: "center",
        }}
      >
        {feedback && (
          <p
            style={{
              fontSize: 11,
              marginBottom: 6,
              color:
                feedback.type === "correct"
                  ? RETRO_COLORS.green
                  : feedback.type === "skip"
                  ? RETRO_COLORS.cyan
                  : RETRO_COLORS.highlight,
            }}
          >
            {feedback.text}
          </p>
        )}

        {mode === "freeplay" ? (
          /* Freeplay: click map then click name — no text input */
          <div>
            {!feedback && (
              activeDistrict != null ? (
                <p style={{ fontSize: 10, color: RETRO_COLORS.gold, marginBottom: 6 }}>
                  District #{activeDistrict} selected — now pick its name from the list →
                </p>
              ) : (
                <p style={{ fontSize: 9, color: RETRO_COLORS.dimText, marginBottom: 6 }}>
                  Click a district number on the map, then pick its name from the list
                </p>
              )
            )}
            <RetroBtn
              onClick={() => setGameState("menu")}
              color={RETRO_COLORS.dimText}
              style={{ fontSize: 7 }}
            >
              ← Menu
            </RetroBtn>
          </div>
        ) : (
          /* Sequential / Random: text input */
          <>
            {activeDistrict != null ? (
              <>
                <p style={{ fontSize: 9, color: RETRO_COLORS.dimText, marginBottom: 4 }}>
                  DISTRICT #{activeDistrict}
                </p>
                <p style={{ fontSize: 12, color: RETRO_COLORS.gold, marginBottom: 8 }}>
                  What is the name of this quartiere?
                </p>
              </>
            ) : (
              <p style={{ fontSize: 10, color: RETRO_COLORS.dimText, marginBottom: 8 }}>
                Click a district number on the map to guess its name
              </p>
            )}

            {hintText && (
              <p style={{ fontSize: 10, color: RETRO_COLORS.cyan, marginBottom: 6 }}>
                💡 {hintText}
              </p>
            )}

            <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
              <input
                ref={inputRef}
                type="text"
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type name..."
                autoComplete="off"
                autoCorrect="off"
                spellCheck="false"
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 11,
                  padding: "8px 12px",
                  background: "#0a0a1a",
                  color: RETRO_COLORS.green,
                  border: `2px solid ${RETRO_COLORS.green}`,
                  outline: "none",
                  width: 260,
                  caretColor: RETRO_COLORS.green,
                }}
              />
              <RetroBtn onClick={handleGuess} color={RETRO_COLORS.green}>
                Enter
              </RetroBtn>
              <RetroBtn onClick={handleHint} color={RETRO_COLORS.cyan}>
                Hint
              </RetroBtn>
              <RetroBtn onClick={handleSkip} color={RETRO_COLORS.highlight}>
                Skip
              </RetroBtn>
            </div>

            <div style={{ marginTop: 6 }}>
              <RetroBtn
                onClick={() => setGameState("menu")}
                color={RETRO_COLORS.dimText}
                style={{ fontSize: 7 }}
              >
                ← Menu
              </RetroBtn>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
