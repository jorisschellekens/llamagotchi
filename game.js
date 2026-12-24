/* One-page game controller. The simulation pauses while the tab is hidden,
   and nothing is simulated between visits. All persistence is local. */
(function () {
  "use strict";
  const B = window.LlamaBrain;
  const $ = id => document.getElementById(id);
  const STORE_KEY = "llama-lullaby-v1";
  const colors = ["#80a45e", "#69a8b4", "#d4a65c", "#a38bbb", "#d4867c", "#88a18d", "#8ba25f", "#c5a475"];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pct = v => Math.round(v * 100);
  const scoreText = n => (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(2);
  const svgIcon = name => '<svg aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  const svgNS = "http://www.w3.org/2000/svg";

  function defaults() {
    return {
      name: "Pip", stats: B.initialStats.slice(), personality: B.initialTraits.slice(),
      mode: "auto", paused: false, dark: false, journal: [], total: 0
    };
  }
  function validVector(vector, size) {
    return Array.isArray(vector) && vector.length === size &&
      vector.every(x => Number.isFinite(x) && x >= 0 && x <= 1);
  }
  function load() {
    let saved = null;
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch (error) {
      // Private browsing or a restricted local-file viewer may block storage.
      $("save-status").textContent = "Temporary session";
    }
    const result = defaults();
    if (saved && saved.version === 1) {
      if (typeof saved.name === "string" && saved.name.trim()) result.name = saved.name.trim().slice(0, 20);
      if (validVector(saved.stats, 6)) result.stats = saved.stats.slice();
      if (validVector(saved.personality, 5)) result.personality = saved.personality.slice();
      if (saved.mode === "manual" || saved.mode === "auto") result.mode = saved.mode;
      result.paused = saved.paused === true;
      result.dark = saved.dark === true;
      result.total = Math.max(0, saved.total | 0);
      if (Array.isArray(saved.journal)) result.journal = saved.journal.slice(0, 6).filter(entry =>
        entry && typeof entry.label === "string" && Number.isFinite(entry.reward) &&
        (entry.source === "auto" || entry.source === "manual"));
    }
    return { state: result, brain: saved && saved.version === 1 ? saved.brain : null };
  }

  let { state, brain: savedBrain } = load();
  let trainingRandom = B.seededRandom(442);
  let brain = new B.NeuralPolicy(savedBrain, trainingRandom);
  let warmingUp = brain.syntheticSteps < 10000;
  let trainingGeneration = 0;
  let active = null;
  let queued = null;
  let rest = 0.8;
  let celebration = 0;
  let lastFrame = 0;
  let lastUI = 0;
  let saveClock = 0;
  let lastDraw = 0;
  let scene = new MeadowScene($("meadow"));
  const statElements = [];
  const traitElements = [];
  const scoreElements = [];
  const actionButtons = [];
  const brainNodes = { inputs: [], hidden: [], outputs: [] };

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        version: 1, name: state.name, stats: state.stats, personality: state.personality,
        mode: state.mode, paused: state.paused, dark: state.dark, journal: state.journal,
        total: state.total, brain: brain.serialize()
      }));
      $("save-status").textContent = "Saved on this device";
    } catch (error) {
      $("save-status").textContent = "Temporary session";
    }
  }

  function buildStats() {
    $("stats-list").replaceChildren();
    B.stats.forEach((item, index) => {
      const element = document.createElement("div");
      element.className = "stat-row";
      element.style.setProperty("--bar-color", item.color);
      element.innerHTML = '<div class="stat-icon">' + svgIcon(item.icon) +
        '</div><div class="stat-main"><div class="stat-heading"><span class="stat-label">' +
        item.label + '</span><span class="stat-val"></span></div><div class="stat-bar" role="progressbar" aria-label="' +
        item.label + '" aria-valuemin="0" aria-valuemax="100"><div class="stat-fill"></div>' +
        (index === 5 ? '<span class="company-marker" title="Preferred company level"></span>' : '') + '</div></div>';
      $("stats-list").append(element);
      statElements.push({ value: element.querySelector(".stat-val"), fill: element.querySelector(".stat-fill"),
        bar: element.querySelector(".stat-bar"), marker: element.querySelector(".company-marker") });
    });
  }

  function buildTraits() {
    $("trait-list").replaceChildren();
    B.traits.forEach((item, index) => {
      const row = document.createElement("div");
      const sliderID = "trait-" + item.key;
      row.innerHTML = '<div class="trait-heading"><label class="trait-name" for="' + sliderID + '">' + item.label +
        '</label><span class="trait-value"></span></div><div class="trait-scale"><small>' + item.low +
        '</small><input type="range" min="0" max="100" step="1" id="' + sliderID + '"><small>' + item.high + '</small></div>';
      const slider = row.querySelector("input");
      const value = row.querySelector(".trait-value");
      slider.value = pct(state.personality[index]);
      slider.addEventListener("input", () => {
        state.personality[index] = Number(slider.value) / 100;
        refreshTraits();
        refreshStats();
        refreshScores();
        save();
      });
      $("trait-list").append(row);
      traitElements.push({ slider, value });
    });
  }

  function buildActions() {
    $("action-buttons").replaceChildren();
    B.actions.forEach((a, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "activity-button";
      button.innerHTML = svgIcon(a.icon) + '<span>' + a.label + '</span>';
      button.style.setProperty("--action-color", colors[index]);
      button.setAttribute("aria-label", "Ask llama to " + a.label.toLowerCase());
      button.addEventListener("click", () => command(index));
      $("action-buttons").append(button);
      actionButtons.push(button);
    });
  }

  function buildScores() {
    $("score-list").replaceChildren();
    B.actions.forEach(a => {
      const row = document.createElement("div");
      row.className = "score-row";
      row.innerHTML = '<strong>' + a.label + '</strong><div class="score-track"><div class="score-fill"></div></div><span class="score-number">…</span>';
      $("score-list").append(row);
      scoreElements.push({ row, fill: row.querySelector(".score-fill"), number: row.querySelector(".score-number") });
    });
  }

  // Draw a schematic of the actual layers. The lines show representative
  // connections; the full matrix is in the NeuralPolicy instance.
  function buildBrainDiagram() {
    const svg = $("brain-diagram");
    const point = (x, y, color, radius) => {
      const dot = document.createElementNS(svgNS, "circle");
      dot.setAttribute("cx", x); dot.setAttribute("cy", y);
      dot.setAttribute("r", radius); dot.setAttribute("fill", color);
      return dot;
    };
    const connect = (a, b) => {
      const line = document.createElementNS(svgNS, "line");
      line.setAttribute("x1", a[0]); line.setAttribute("y1", a[1]);
      line.setAttribute("x2", b[0]); line.setAttribute("y2", b[1]);
      line.setAttribute("stroke", "#b8c5a9"); line.setAttribute("stroke-width", ".65");
      line.setAttribute("opacity", ".37");
      svg.appendChild(line);
    };
    const ins = Array.from({ length: 11 }, (_, i) => [23, 12 + i * 11]);
    const hidden = Array.from({ length: 28 }, (_, i) => [i < 14 ? 136 : 158, 9 + (i % 14) * 9]);
    const outs = Array.from({ length: 8 }, (_, i) => [276, 12 + i * 15.6]);
    ins.forEach((p, i) => hidden.forEach((q, j) => { if ((i * 3 + j * 2) % 7 === 0) connect(p, q); }));
    hidden.forEach((p, i) => outs.forEach((q, j) => { if ((i + j * 3) % 6 === 0) connect(p, q); }));
    ins.forEach((p,i) => { const n = point(...p, i < 6 ? "#90a781" : "#c2a277",4);svg.append(n);brainNodes.inputs.push(n); });
    hidden.forEach(p => { const n = point(...p,"#a4b59c",3.1);svg.append(n);brainNodes.hidden.push(n); });
    outs.forEach((p,i) => { const n = point(...p,colors[i],4.6);svg.append(n);brainNodes.outputs.push(n); });
  }

  function refreshName() {
    $("pet-heading").textContent = "Meet " + state.name;
    document.querySelector(".stats-card h2").textContent = "How's " + state.name + " feeling?";
    document.querySelector(".brain-card h2").textContent = "Inside " + state.name + "'s brain";
    $("control-description").textContent = state.mode === "auto"
      ? state.name + "'s neural network picks an activity. You can take over anytime."
      : "Choose any activity below. " + state.name + " learns from your choices, too.";
  }

  function refreshStats() {
    state.stats.forEach((v, i) => {
      const element = statElements[i];
      element.value.textContent = pct(v) + "%";
      element.fill.style.width = pct(v) + "%";
      element.bar.setAttribute("aria-valuenow", pct(v));
      if (element.marker) element.marker.style.left = pct(B.companyTarget(state.personality)) + "%";
    });
    const mean = state.stats.slice(0, 5).reduce((a,b) => a+b,0)/5;
    $("mood-pill").textContent = mean > .82 ? "Blissful" : mean > .65 ? "Content" : mean > .45 ? "Taking it slow" : "In need of rest";
    const target = pct(B.companyTarget(state.personality));
    $("company-hint").textContent = "Ideal company for this personality: " + target + "%. The little marker is the sweet spot.";
  }

  function refreshTraits() {
    state.personality.forEach((v,i) => {
      traitElements[i].slider.value = pct(v);
      traitElements[i].value.textContent = pct(v);
    });
    const [o, c, e, a, n] = state.personality;
    const social = e < .35 ? "A quiet soul who enjoys a little solitude." :
      e > .65 ? "A social llama who enjoys friendly company." : "A llama who likes a balance of company and solitude.";
    const other = o > .7 ? " Curious about new sights." :
      n > .7 ? " Especially fond of familiar comfort." : c > .7 ? " Likes a tidy fleece and routine." : "";
    $("personality-note").textContent = social + other;
  }

  function refreshMode() {
    const automatic = state.mode === "auto";
    $("auto-mode").setAttribute("aria-pressed", automatic);
    $("manual-mode").setAttribute("aria-pressed", !automatic);
    $("choice-mode").textContent = automatic ? "SELF-DRIVE" : "YOU GUIDE";
    actionButtons.forEach((button, i) => {
      button.disabled = automatic || state.paused;
      button.dataset.selected = String(active && active.index === i || false);
      button.dataset.queued = String(queued === i);
    });
    $("pause").setAttribute("aria-pressed", state.paused);
    $("pause").innerHTML = svgIcon(state.paused ? "play" : "pause") + "<span>" + (state.paused ? "Resume" : "Pause") + "</span>";
    $("day-toggle").setAttribute("aria-pressed", state.dark);
    $("day-toggle").innerHTML = svgIcon(state.dark ? "moon" : "sun") + "<span>" + (state.dark ? "Starlight" : "Daylight") + "</span>";
    refreshName();
  }

  function refreshAction() {
    if (active) {
      const a = B.actions[active.index];
      $("action-label").textContent = a.verb;
      $("action-note").textContent = queued === null ? a.note : "Up next: " + B.actions[queued].label + ".";
      $("action-source").textContent = active.source === "auto" ? active.exploratory ? "CURIOUS" : "NEURAL NET" : "YOU GUIDE";
      $("current-icon").setAttribute("href","#i-"+a.icon);
      $("scene-status").textContent = state.paused ? "Meadow paused" : a.label;
    } else {
      $("action-label").textContent = warmingUp ? "Getting to know the meadow" : "Enjoying the meadow";
      $("action-note").textContent = state.paused ? "Time is standing still. Resume whenever you're ready." :
        warmingUp ? "Practicing little decisions..." : "There's nothing you have to do right now.";
      $("action-source").textContent = state.paused ? "PAUSED" : "RESTING";
      $("current-icon").setAttribute("href","#i-flower");
      $("scene-status").textContent = state.paused ? "Meadow paused" : "Taking it easy";
      $("action-bar").style.width = "0%";
    }
    refreshMode();
  }

  function refreshJournal() {
    const list = $("journal-list");
    list.replaceChildren();
    if (!state.journal.length) {
      const li = document.createElement("li");
      li.innerHTML = "<strong>A fresh morning.</strong><span>A brand-new llama is making itself at home.</span>";
      list.append(li);
      return;
    }
    state.journal.forEach(entry => {
      const li = document.createElement("li");
      const title = document.createElement("strong");
      title.textContent = entry.label;
      const meta = document.createElement("span");
      meta.className = "journal-meta";
      meta.textContent = (entry.source === "auto" ? "Self-chosen" : "Your suggestion") + "  ·  reward " + scoreText(entry.reward);
      li.append(title, meta);
      list.append(li);
    });
  }

  function refreshScores() {
    $("practice-count").textContent = brain.syntheticSteps.toLocaleString();
    $("experience-count").textContent = brain.experiences.toLocaleString();
    $("learning-status").innerHTML = '<span class="status-dot"></span>' + (warmingUp ? "Warming up" : "Ready &amp; learning");
    const { scores, hidden } = brain.forward(brain.inputs(state.stats, state.personality));
    const best = scores.indexOf(Math.max(...scores));
    const scale = Math.max(0.35, ...scores.map(Math.abs));
    scores.forEach((score, i) => {
      const item = scoreElements[i];
      item.row.dataset.best = String(i === best);
      item.number.textContent = warmingUp ? "…" : scoreText(score);
      item.fill.style.width = (warmingUp ? 0 : Math.abs(score) / scale * 50) + "%";
      item.fill.style.left = score >= 0 ? "50%" : (50 - Math.abs(score) / scale * 50) + "%";
      item.fill.classList.toggle("negative", score < 0);
      brainNodes.outputs[i].setAttribute("r", i === best ? 6.2 : 4.6);
      brainNodes.outputs[i].setAttribute("stroke", i === best ? "#507757" : "none");
      brainNodes.outputs[i].setAttribute("stroke-width", "1.5");
    });
    [...state.stats, ...state.personality].forEach((value,i) =>
      brainNodes.inputs[i].setAttribute("opacity", (0.32 + value * 0.68).toFixed(2)));
    hidden.forEach((value,i) =>
      brainNodes.hidden[i].setAttribute("opacity", (0.28 + Math.abs(value) * 0.72).toFixed(2)));
  }

  function startPractice() {
    if (!warmingUp) return;
    const generation = ++trainingGeneration;
    function nextBatch() {
      if (generation !== trainingGeneration) return;
      brain.practice(Math.min(330, 10000-brain.syntheticSteps), trainingRandom);
      warmingUp = brain.syntheticSteps < 10000;
      refreshScores();
      if (warmingUp) setTimeout(nextBatch, 0);
      else {
        rest = 0.5;
        refreshAction();
        save();
      }
    }
    setTimeout(nextBatch, 50);
  }

  function startAction(index, source, exploratory = false) {
    if (active || state.paused) return;
    const personality = state.personality.slice();
    const before = state.stats.slice();
    active = { index, source, exploratory, before, personality, elapsed: 0,
      after: B.transition(before, personality, B.actions[index]) };
    queued = null;
    celebration = 0;
    refreshAction();
  }

  function command(index) {
    if (state.mode !== "manual" || state.paused) return;
    if (active) {
      queued = index; // One gentle queue; a new request replaces the older one.
      refreshAction();
    } else startAction(index, "manual");
  }

  function finishAction() {
    if (!active) return;
    state.stats = active.after.slice();
    const reward = brain.observe(active.before, state.stats, active.personality, active.index);
    state.total++;
    state.journal.unshift({ label: B.actions[active.index].verb, source: active.source, reward });
    state.journal = state.journal.slice(0, 6);
    celebration = 1.15;
    active = null;
    rest = 1.1;
    refreshJournal();
    refreshStats();
    refreshScores();
    refreshAction();
    save();
    if (state.mode === "manual" && queued !== null && !state.paused) {
      const next = queued;
      queued = null;
      startAction(next,"manual");
    }
  }

  function tick(dt) {
    if (state.paused || document.hidden) return;
    if (active) {
      active.elapsed += dt;
      const duration = B.actions[active.index].duration;
      const fraction = B.clamp(active.elapsed / duration);
      const eased = fraction * fraction * (3 - 2 * fraction);
      state.stats = active.before.map((v, i) => v + (active.after[i] - v) * eased);
      $("action-bar").style.width = (fraction * 100).toFixed(1) + "%";
      if (fraction >= 1) finishAction();
    } else {
      if (!warmingUp) state.stats = B.drift(state.stats, dt);
      rest = Math.max(0, rest - dt);
      if (state.mode === "auto" && !warmingUp && rest <= 0) {
        const chosen = brain.choose(state.stats, state.personality, true);
        startAction(chosen.index,"auto",chosen.exploratory);
      }
    }
    celebration = Math.max(0, celebration - dt);
    saveClock += dt;
    if (saveClock > 5) { saveClock = 0; save(); }
  }

  function frame(now) {
    const dt = lastFrame ? Math.min((now-lastFrame)/1000, 0.12) : 0;
    lastFrame = now;
    tick(dt);
    if (now - lastUI >= 250) {
      refreshStats();
      refreshScores();
      lastUI = now;
    }
    if (now - lastDraw >= (reducedMotion ? 250 : 1000/30)) {
      scene.render({ dark:state.dark, paused:state.paused || document.hidden,
        action:active ? B.actions[active.index].id : "idle", celebrating:celebration>0 },
        reducedMotion ? 0 : (now-lastDraw)/1000);
      lastDraw = now;
    }
    requestAnimationFrame(frame);
  }

  function setMode(mode) {
    state.mode = mode;
    queued = null;
    refreshAction();
    save();
  }

  $("auto-mode").addEventListener("click", () => setMode("auto"));
  $("manual-mode").addEventListener("click", () => setMode("manual"));
  $("pause").addEventListener("click", () => {
    state.paused = !state.paused;
    refreshAction();
    save();
  });
  $("day-toggle").addEventListener("click", () => {
    state.dark = !state.dark;
    refreshMode();
    save();
  });
  $("rename").addEventListener("click", () => {
    const name = window.prompt("What would you like to call your llama?", state.name);
    if (name !== null && name.trim()) {
      state.name = name.trim().slice(0,20);
      refreshName();
      save();
    }
  });
  $("shuffle").addEventListener("click", () => {
    state.personality = B.traits.map(() => Math.round((0.1 + Math.random()*0.8)*100)/100);
    refreshTraits(); refreshStats(); refreshScores(); save();
  });
  $("reset").addEventListener("click", () => {
    if (!window.confirm("Start a fresh meadow? Your saved llama and learning history will be replaced.")) return;
    state = defaults();
    trainingRandom = B.seededRandom(442);
    brain = new B.NeuralPolicy(null, trainingRandom);
    warmingUp = true;
    active = null; queued = null; rest = 0.8; celebration = 0;
    refreshTraits(); refreshStats(); refreshJournal(); refreshAction(); refreshScores();
    startPractice(); save();
  });
  document.addEventListener("visibilitychange", () => {
    lastFrame = 0;
    if (document.hidden) save();
  });
  window.addEventListener("pagehide", save);

  buildStats();
  buildTraits();
  buildActions();
  buildScores();
  buildBrainDiagram();
  refreshTraits();
  refreshStats();
  refreshJournal();
  refreshAction();
  refreshScores();
  startPractice();
  requestAnimationFrame(frame);
})();
