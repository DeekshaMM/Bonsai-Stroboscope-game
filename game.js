(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreValue");
  const bestEl = document.getElementById("bestValue");
  const strobeEl = document.getElementById("strobeValue");
  const harmonyEl = document.getElementById("harmonyValue");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayDesc = document.getElementById("overlayDesc");
  const startBtn = document.getElementById("startBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const resetBtn = document.getElementById("resetBtn");

  const LOGICAL_WIDTH = 900;
  const LOGICAL_HEIGHT = 560;
  const BEST_KEY = "bonsai_stroboscope_best";

  // Game State
  const state = {
    status: "title", // "title" | "playing" | "paused" | "gameover"
    score: 0,
    bestScore: Number(localStorage.getItem(BEST_KEY) || 0),
    harmony: 100,
    time: 0,
    strobeFreq: 2.0, // Hz
    strobePhase: 0,
    strobeIntensity: 0, // 0..1
    strobeActive: false,
    spawnTimer: 0,
    keys: new Set(),
    player: {
      x: LOGICAL_WIDTH / 2,
      y: LOGICAL_HEIGHT / 2 + 40,
      radius: 16,
      speed: 280,
      pulseCooldown: 0,
      pulseRing: 0,
    },
    targets: [],
    particles: [],
  };

  function setupCanvas() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = LOGICAL_WIDTH * dpr;
    canvas.height = LOGICAL_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    bestEl.textContent = String(state.bestScore);
    strobeEl.textContent = `${state.strobeFreq.toFixed(1)} Hz`;
    harmonyEl.textContent = `${Math.max(0, Math.round(state.harmony))}%`;
  }

  function showOverlay(title, desc, btnText) {
    overlayTitle.textContent = title;
    overlayDesc.innerHTML = desc;
    startBtn.textContent = btnText;
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  function resetGame() {
    state.score = 0;
    state.harmony = 100;
    state.time = 0;
    state.strobeFreq = 2.0;
    state.strobePhase = 0;
    state.spawnTimer = 0.6;
    state.targets = [];
    state.particles = [];
    state.player.x = LOGICAL_WIDTH / 2;
    state.player.y = LOGICAL_HEIGHT / 2 + 40;
    state.player.pulseCooldown = 0;
    state.player.pulseRing = 0;
    updateHud();
  }

  function startGame() {
    resetGame();
    state.status = "playing";
    hideOverlay();
  }

  function togglePause() {
    if (state.status === "playing") {
      state.status = "paused";
      showOverlay(
        "Terrace Paused",
        "Take a breath. Press <strong>P</strong> or click Resume to continue.",
        "Resume"
      );
    } else if (state.status === "paused") {
      state.status = "playing";
      hideOverlay();
    }
  }

  function spawnTarget() {
    const isMite = Math.random() < 0.35;
    const margin = 80;
    state.targets.push({
      x: margin + Math.random() * (LOGICAL_WIDTH - margin * 2),
      y: margin + Math.random() * (LOGICAL_HEIGHT - margin * 2 - 40),
      radius: isMite ? 14 : 16,
      kind: isMite ? "mite" : "blossom",
      life: isMite ? 6.5 : 7.5,
      maxLife: isMite ? 6.5 : 7.5,
      bobOffset: Math.random() * Math.PI * 2,
    });
  }

  function spawnParticles(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 40 + Math.random() * 90;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.55 + Math.random() * 0.3,
        maxLife: 0.85,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  function triggerPulse() {
    if (state.status !== "playing" || state.player.pulseCooldown > 0) return;

    state.player.pulseCooldown = 0.25;
    state.player.pulseRing = 1;

    const hitRadius = 46;
    let hitAny = false;

    for (let i = state.targets.length - 1; i >= 0; i--) {
      const t = state.targets[i];
      const dist = Math.hypot(t.x - state.player.x, t.y - state.player.y);
      if (dist <= hitRadius + t.radius) {
        hitAny = true;
        if (state.strobeActive) {
          const pts = t.kind === "mite" ? 25 : 15;
          state.score += pts;
          state.harmony = Math.min(100, state.harmony + 4);
          spawnParticles(
            t.x,
            t.y,
            t.kind === "mite" ? "#d96b52" : "#e2a84b",
            12
          );
          state.targets.splice(i, 1);
        } else {
          // Pulsing out of strobe phase costs a little harmony
          state.harmony -= 6;
          spawnParticles(state.player.x, state.player.y, "#7d8b91", 6);
        }
      }
    }

    if (!hitAny && !state.strobeActive) {
      state.harmony -= 2;
    }

    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      localStorage.setItem(BEST_KEY, String(state.bestScore));
    }
    updateHud();
  }

  function update(dt) {
    if (state.status !== "playing") return;

    state.time += dt;

    // Stroboscope rhythm
    state.strobePhase = (state.strobePhase + dt * state.strobeFreq) % 1;
    // Smooth pulse wave (on for ~35% of each cycle)
    const wave = Math.sin(state.strobePhase * Math.PI * 2);
    state.strobeIntensity = Math.max(0, wave);
    state.strobeActive = state.strobeIntensity > 0.35;

    // Player movement
    let dx = 0;
    let dy = 0;
    if (state.keys.has("KeyW") || state.keys.has("ArrowUp")) dy -= 1;
    if (state.keys.has("KeyS") || state.keys.has("ArrowDown")) dy += 1;
    if (state.keys.has("KeyA") || state.keys.has("ArrowLeft")) dx -= 1;
    if (state.keys.has("KeyD") || state.keys.has("ArrowRight")) dx += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      state.player.x += (dx / len) * state.player.speed * dt;
      state.player.y += (dy / len) * state.player.speed * dt;
    }

    state.player.x = Math.max(24, Math.min(LOGICAL_WIDTH - 24, state.player.x));
    state.player.y = Math.max(24, Math.min(LOGICAL_HEIGHT - 24, state.player.y));

    if (state.player.pulseCooldown > 0) {
      state.player.pulseCooldown = Math.max(0, state.player.pulseCooldown - dt);
    }
    if (state.player.pulseRing > 0) {
      state.player.pulseRing = Math.max(0, state.player.pulseRing - dt * 3.2);
    }

    // Spawn targets
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.targets.length < 7) {
      spawnTarget();
      state.spawnTimer = Math.max(0.85, 2.0 - state.score * 0.004);
    }

    // Update targets
    for (let i = state.targets.length - 1; i >= 0; i--) {
      const t = state.targets[i];
      t.life -= dt;
      if (t.life <= 0) {
        if (t.kind === "mite") {
          state.harmony -= 10;
        }
        state.targets.splice(i, 1);
      }
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
      }
    }

    if (state.harmony <= 0) {
      state.harmony = 0;
      state.status = "gameover";
      showOverlay(
        "Terrace Faded",
        `Final Score: <strong>${state.score}</strong>. The bonsai rests under the moon.`,
        "Play Again"
      );
    }

    updateHud();
  }

  function drawTerraceBackground() {
    // Night-to-lantern sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    sky.addColorStop(0, "#1a242b");
    sky.addColorStop(0.65, "#26353b");
    sky.addColorStop(1, "#352c24");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Moon
    ctx.fillStyle = "rgba(244, 237, 214, 0.85)";
    ctx.beginPath();
    ctx.arc(760, 95, 34, 0, Math.PI * 2);
    ctx.fill();

    // Wooden terrace deck
    ctx.fillStyle = "#4b3b2c";
    ctx.fillRect(0, LOGICAL_HEIGHT - 110, LOGICAL_WIDTH, 110);
    ctx.strokeStyle = "rgba(28, 20, 14, 0.45)";
    ctx.lineWidth = 2;
    for (let y = LOGICAL_HEIGHT - 90; y < LOGICAL_HEIGHT; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_WIDTH, y);
      ctx.stroke();
    }

    // Stone lantern (left)
    ctx.fillStyle = "#6c7270";
    ctx.fillRect(110, LOGICAL_HEIGHT - 175, 28, 65);
    ctx.fillRect(98, LOGICAL_HEIGHT - 185, 52, 12);
    ctx.fillStyle = `rgba(226, 168, 75, ${0.35 + state.strobeIntensity * 0.65})`;
    ctx.fillRect(115, LOGICAL_HEIGHT - 165, 18, 20);

    // Central Bonsai Pot & Tree
    const cx = LOGICAL_WIDTH / 2;
    const baseY = LOGICAL_HEIGHT - 110;

    // Pot
    ctx.fillStyle = "#3a4a4e";
    ctx.beginPath();
    ctx.moveTo(cx - 75, baseY - 36);
    ctx.lineTo(cx + 75, baseY - 36);
    ctx.lineTo(cx + 58, baseY);
    ctx.lineTo(cx - 58, baseY);
    ctx.closePath();
    ctx.fill();

    // Trunk
    ctx.strokeStyle = "#5a4232";
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 36);
    ctx.quadraticCurveTo(cx - 28, baseY - 95, cx + 12, baseY - 145);
    ctx.quadraticCurveTo(cx + 35, baseY - 175, cx - 10, baseY - 210);
    ctx.stroke();

    // Foliage pads
    const pads = [
      { x: cx - 55, y: baseY - 150, rx: 48, ry: 22 },
      { x: cx + 52, y: baseY - 170, rx: 44, ry: 20 },
      { x: cx - 8, y: baseY - 218, rx: 58, ry: 26 },
    ];
    for (const pad of pads) {
      ctx.fillStyle = "#3b5c43";
      ctx.beginPath();
      ctx.ellipse(pad.x, pad.y, pad.rx, pad.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#527a59";
      ctx.beginPath();
      ctx.ellipse(pad.x - 6, pad.y - 5, pad.rx * 0.72, pad.ry * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function render() {
    drawTerraceBackground();

    // Stroboscope illumination veil
    if (state.strobeIntensity > 0.05) {
      const glow = ctx.createRadialGradient(
        LOGICAL_WIDTH / 2,
        LOGICAL_HEIGHT / 2 - 30,
        40,
        LOGICAL_WIDTH / 2,
        LOGICAL_HEIGHT / 2,
        520
      );
      glow.addColorStop(0, `rgba(246, 224, 168, ${state.strobeIntensity * 0.24})`);
      glow.addColorStop(1, "rgba(246, 224, 168, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }

    // Targets
    for (const t of state.targets) {
      const bob = Math.sin(state.time * 3 + t.bobOffset) * 4;
      const alpha = state.strobeActive ? 0.95 : 0.25;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = t.kind === "mite" ? "#d96b52" : "#e2a84b";
      ctx.beginPath();
      ctx.arc(t.x, t.y + bob, t.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#fff6dc";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Player cursor
    const p = state.player;
    if (p.pulseRing > 0) {
      ctx.strokeStyle = `rgba(226, 168, 75, ${p.pulseRing})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18 + (1 - p.pulseRing) * 38, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = state.strobeActive ? "#f5d78e" : "#9db4a0";
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1b2226";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  let lastTime = performance.now();
  function gameLoop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    update(dt);
    render();
    requestAnimationFrame(gameLoop);
  }

  // Input listeners
  window.addEventListener("keydown", (e) => {
    state.keys.add(e.code);
    if (e.code === "Space") {
      e.preventDefault();
      triggerPulse();
    } else if (e.code === "KeyP") {
      togglePause();
    } else if (e.code === "KeyQ") {
      state.strobeFreq = Math.max(1.0, state.strobeFreq - 0.5);
      updateHud();
    } else if (e.code === "KeyE") {
      state.strobeFreq = Math.min(5.0, state.strobeFreq + 0.5);
      updateHud();
    }
  });

  window.addEventListener("keyup", (e) => {
    state.keys.delete(e.code);
  });

  canvas.addEventListener("mousemove", (e) => {
    if (state.status !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    state.player.x = ((e.clientX - rect.left) / rect.width) * LOGICAL_WIDTH;
    state.player.y = ((e.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT;
  });

  canvas.addEventListener("mousedown", () => {
    triggerPulse();
  });

  startBtn.addEventListener("click", () => {
    if (state.status === "paused") {
      togglePause();
    } else {
      startGame();
    }
  });

  pauseBtn.addEventListener("click", togglePause);
  resetBtn.addEventListener("click", () => {
    startGame();
  });

  // Init
  setupCanvas();
  updateHud();
  requestAnimationFrame(gameLoop);
})();
