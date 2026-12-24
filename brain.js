/* Llama Lullaby — independent, vanilla-JS simulation and neural policy.
   The network learns immediate personalized reward (a contextual-bandit
   policy), not a scripted priority list and not long-horizon Q-learning. */
(function (global) {
  "use strict";

  const clamp = (n, low = 0, high = 1) => Math.max(low, Math.min(high, n));
  const stats = [
    { key: "fullness", label: "Fullness", icon: "grass", color: "#83a65a" },
    { key: "water", label: "Thirst quenched", icon: "drop", color: "#63a6b0" },
    { key: "energy", label: "Energy", icon: "moon", color: "#d3a35b" },
    { key: "clean", label: "Cleanliness", icon: "sparkle", color: "#a48fc5" },
    { key: "joy", label: "Happiness", icon: "heart", color: "#d9877c" },
    { key: "company", label: "Company", icon: "friend", color: "#7c9c96" }
  ];
  const traits = [
    { key: "openness", label: "Openness", low: "Familiar", high: "Curious" },
    { key: "conscientiousness", label: "Conscientiousness", low: "Flexible", high: "Orderly" },
    { key: "extraversion", label: "Extraversion", low: "Quiet", high: "Social" },
    { key: "agreeableness", label: "Agreeableness", low: "Independent", high: "Cooperative" },
    { key: "neuroticism", label: "Neuroticism", low: "Steady", high: "Sensitive" }
  ];

  const initialStats = [0.78, 0.82, 0.76, 0.85, 0.78, 0.42];
  const initialTraits = [0.62, 0.62, 0.32, 0.74, 0.28];
  const actions = [
    { id: "graze", label: "Graze", verb: "Munching fresh grass", note: "A little snack.", icon: "grass", duration: 4, delta: [0.27, -0.02, -0.01, -0.015, 0.035, -0.025] },
    { id: "drink", label: "Drink", verb: "Sipping cool water", note: "Refreshing.", icon: "drop", duration: 3.4, delta: [0, 0.30, 0.015, 0, 0.015, -0.015] },
    { id: "nap", label: "Nap", verb: "Taking a cozy nap", note: "A soft little rest.", icon: "moon", duration: 5.3, delta: [-0.025, -0.025, 0.31, 0, 0.03, -0.12] },
    { id: "groom", label: "Groom", verb: "Fluffing up the fleece", note: "Feeling fresh.", icon: "sparkle", duration: 3.7, delta: [-0.015, -0.015, -0.025, 0.31, 0.045, -0.025] },
    { id: "play", label: "Play", verb: "Playing with a ball", note: "A tiny adventure!", icon: "ball", duration: 4.1, delta: [-0.04, -0.055, -0.085, -0.065, 0.29, 0.03] },
    { id: "visit", label: "Visit", verb: "Saying hello to a friend", note: "A little company.", icon: "friend", duration: 4.4, delta: [-0.02, -0.02, -0.045, 0, 0.055, 0.31] },
    { id: "wander", label: "Wander", verb: "Exploring the meadow", note: "The world is lovely.", icon: "flower", duration: 4.7, delta: [-0.035, -0.06, -0.075, -0.035, 0.16, -0.045] },
    { id: "alone", label: "Quiet time", verb: "Enjoying a quiet moment", note: "Just being here.", icon: "tea", duration: 4.8, delta: [-0.01, -0.015, 0.065, 0, 0.045, -0.28] }
  ];

  // Company represents how much company the llama has had, rather than a need
  // that should always be maximized. Introverts prefer a quieter balance.
  function companyTarget(personality) {
    return 0.18 + 0.66 * personality[2];
  }

  function actionAffinity(action, p) {
    const [o, c, e, a, n] = p;
    switch (action.id) {
      case "graze": return 0.3 + 0.35 * c + 0.15 * n;
      case "drink": return 0.35 + 0.3 * c + 0.15 * n;
      case "nap": return 0.3 + 0.3 * n + 0.25 * (1 - e);
      case "groom": return 0.2 + 0.55 * c;
      case "play": return 0.15 + 0.45 * e + 0.35 * o;
      case "visit": return 0.05 + 0.75 * e + 0.2 * a;
      case "wander": return 0.1 + 0.75 * o + 0.1 * (1 - n);
      case "alone": return 0.1 + 0.75 * (1 - e) + 0.15 * n;
      default: return 0.5;
    }
  }

  function transition(state, personality, action) {
    const changes = action.delta.slice();
    // Different activities affect happiness differently for each animal.
    if (action.id === "visit") changes[4] += 0.11 * personality[2] + 0.04 * personality[3] - 0.04;
    if (action.id === "alone") changes[4] += 0.11 * (1 - personality[2]) + 0.025 * personality[4];
    if (action.id === "wander") changes[4] += 0.09 * personality[0];
    return state.map((v, i) => clamp(v + changes[i], i === 5 ? 0 : 0.23, 1));
  }

  function utility(state, personality) {
    const [o, c, e, a, n] = personality;
    const weights = [1.12 + 0.15 * c, 1.15, 1.05 + 0.15 * n, 0.8 + 0.35 * c, 1.0 + 0.2 * o];
    // The squared deficit makes low needs matter more, without any penalty
    // for the human's absence. The company optimum depends on extraversion.
    let value = 0;
    for (let i = 0; i < 5; i++) value += weights[i] * (1 - (1 - state[i]) ** 2);
    value -= (1.25 + 0.25 * a) * (state[5] - companyTarget(personality)) ** 2;
    return value;
  }

  function reward(before, after, personality, action) {
    const wellbeing = utility(after, personality) - utility(before, personality);
    const preference = 0.20 * (actionAffinity(action, personality) - 0.5);
    return wellbeing + preference;
  }

  function drift(state, seconds) {
    const rates = [0.0014, 0.0018, 0.0012, 0.0007, 0.0009];
    const next = state.slice();
    for (let i = 0; i < 5; i++) next[i] = clamp(next[i] - rates[i] * seconds, 0.23, 1);
    // Social exposure gently fades when the animal is not socializing.
    next[5] = clamp(next[5] - 0.0017 * seconds);
    return next;
  }

  function seededRandom(seed) {
    let n = seed >>> 0;
    return () => {
      n = (1664525 * n + 1013904223) >>> 0;
      return n / 4294967296;
    };
  }

  class NeuralPolicy {
    constructor(saved = null, random = Math.random) {
      this.inputSize = 11;
      this.hiddenSize = 28;
      this.outputSize = actions.length;
      this.w1 = Array.from({ length: this.hiddenSize }, () =>
        Array.from({ length: this.inputSize }, () => (random() * 2 - 1) * 0.48));
      this.b1 = Array(this.hiddenSize).fill(0);
      this.w2 = Array.from({ length: this.outputSize }, () =>
        Array.from({ length: this.hiddenSize }, () => (random() * 2 - 1) * 0.21));
      this.b2 = Array(this.outputSize).fill(0);
      this.syntheticSteps = 0;
      this.experiences = 0;
      this.lastLoss = 0;
      this.ready = false;
      this.replay = [];
      if (saved) this.restore(saved);
    }

    inputs(state, personality) {
      return [...state, ...personality].map(v => v * 2 - 1);
    }

    forward(input) {
      const hidden = this.w1.map((row, i) =>
        Math.tanh(row.reduce((sum, w, j) => sum + w * input[j], this.b1[i])));
      const scores = this.w2.map((row, i) =>
        row.reduce((sum, w, j) => sum + w * hidden[j], this.b2[i]));
      return { hidden, scores };
    }

    predict(state, personality) {
      return this.forward(this.inputs(state, personality)).scores;
    }

    // Ordinary back-propagation through a fully connected tanh hidden layer.
    // Targets may contain nulls: an observed action trains only its output.
    train(input, targets, rate) {
      const { hidden, scores } = this.forward(input);
      const outputError = scores.map((value, i) =>
        targets[i] === null ? 0 : clamp(value - targets[i], -2, 2));
      const hiddenError = hidden.map((value, j) =>
        (1 - value * value) * outputError.reduce((sum, e, i) => sum + e * this.w2[i][j], 0));
      for (let i = 0; i < this.outputSize; i++) {
        this.b2[i] -= rate * outputError[i];
        for (let j = 0; j < this.hiddenSize; j++) this.w2[i][j] -= rate * outputError[i] * hidden[j];
      }
      for (let j = 0; j < this.hiddenSize; j++) {
        this.b1[j] -= rate * hiddenError[j];
        for (let k = 0; k < this.inputSize; k++) this.w1[j][k] -= rate * hiddenError[j] * input[k];
      }
      this.lastLoss = outputError.reduce((sum, e) => sum + e * e, 0) / this.outputSize;
    }

    // Practice on imagined states so the pet knows how to care for itself
    // from the beginning. All targets come from the same reward function.
    practice(count, random = Math.random) {
      for (let i = 0; i < count; i++) {
        const comfortable = random() < 0.45;
        const state = Array.from({ length: 5 }, () =>
          comfortable ? 0.65 + 0.35 * random() : 0.23 + 0.77 * random());
        state.push(random());
        const personality = Array.from({ length: 5 }, () => random());
        const targets = actions.map(action => reward(state, transition(state, personality, action), personality, action));
        this.train(this.inputs(state, personality), targets, this.syntheticSteps < 4000 ? 0.018 : 0.009);
        this.syntheticSteps++;
      }
      this.ready = this.syntheticSteps >= 6000;
    }

    choose(state, personality, explore = false, random = Math.random) {
      const scores = this.predict(state, personality);
      const best = scores.indexOf(Math.max(...scores));
      const exploratory = explore && random() < 0.06;
      // Try a near-best action occasionally; avoid wildly unsuitable actions.
      const options = scores.map((score, i) => ({ score, i })).filter(x => x.score >= scores[best] - 0.12);
      const index = exploratory ? options[Math.floor(random() * options.length)].i : best;
      return { index, scores, exploratory: index !== best };
    }

    observe(before, after, personality, index) {
      const actual = reward(before, after, personality, actions[index]);
      const example = { input: this.inputs(before, personality), index, actual };
      this.replay.push(example);
      if (this.replay.length > 100) this.replay.shift();
      for (let i = 0; i < 5; i++) {
        const observation = i === 0 ? example : this.replay[Math.floor(Math.random() * this.replay.length)];
        const targets = Array(this.outputSize).fill(null);
        targets[observation.index] = observation.actual;
        this.train(observation.input, targets, 0.009);
      }
      // A few simulated experiences help retain knowledge across personality edits.
      this.practice(6);
      this.experiences++;
      return actual;
    }

    serialize() {
      return { w1: this.w1, w2: this.w2, b1: this.b1, b2: this.b2,
        syntheticSteps: this.syntheticSteps, experiences: this.experiences };
    }

    restore(saved) {
      const validArray = (array, len) => Array.isArray(array) && array.length === len && array.every(Number.isFinite);
      if (!saved || !Array.isArray(saved.w1) || saved.w1.length !== this.hiddenSize ||
          !saved.w1.every(row => validArray(row, this.inputSize)) ||
          !Array.isArray(saved.w2) || saved.w2.length !== this.outputSize ||
          !saved.w2.every(row => validArray(row, this.hiddenSize)) ||
          !validArray(saved.b1, this.hiddenSize) || !validArray(saved.b2, this.outputSize)) return;
      this.w1 = saved.w1.map(row => row.slice());
      this.w2 = saved.w2.map(row => row.slice());
      this.b1 = saved.b1.slice();
      this.b2 = saved.b2.slice();
      this.syntheticSteps = Math.max(0, saved.syntheticSteps | 0);
      this.experiences = Math.max(0, saved.experiences | 0);
      this.ready = this.syntheticSteps >= 6000;
    }
  }

  const API = { clamp, stats, traits, actions, initialStats, initialTraits, companyTarget,
    actionAffinity, transition, utility, reward, drift, seededRandom, NeuralPolicy };
  global.LlamaBrain = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(globalThis);
