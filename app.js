const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const noteNames = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const padKeys = ["1", "2", "3", "4", "q", "w", "e", "r", "a", "s", "d", "f", "z", "x", "c", "v"];
const padColors = ["#55dce9", "#438dff", "#a874ff", "#71eea3", "#fb9d63", "#4ed8c0", "#d778ff", "#62a7ff", "#ff8d70", "#6be8bb", "#a988ff", "#f7ba64", "#58c5ff", "#ff7696", "#9d8aff", "#77e4df"];
const rootSelect = $("#root-note");
const noteSelect = $("#step-note");
const presetChips = $("#preset-chips");
const grid = $("#step-grid");
const ruler = $("#step-ruler");
const padGrid = $("#pad-grid");
const feedback = $("#pattern-status");
const commandFeedback = $("#command-feedback");
const STORAGE_KEY = "k66-log-drum-lab-v1";

const presets = [
  { name: "K66 Deep Underground", carrier: 1, ratio: 2, fm: 1.8, pitch: 24, pitchDecay: 35, glide: 85, decay: 550, attack: 2, body: 70, punch: 68, resonance: 25, sub: 65, drive: 8, filter: 4200, harmonics: 36, root: 33 },
  { name: "Private School Piano", carrier: 1, ratio: 1, fm: .8, pitch: 12, pitchDecay: 48, glide: 115, decay: 650, attack: 4, body: 76, punch: 52, resonance: 18, sub: 55, drive: 3, filter: 5400, harmonics: 25, root: 33 },
  { name: "Sgija Destroyer", carrier: 1, ratio: 3, fm: 4.5, pitch: 30, pitchDecay: 22, glide: 35, decay: 280, attack: 1, body: 59, punch: 91, resonance: 54, sub: 45, drive: 25, filter: 6500, harmonics: 74, root: 33 },
  { name: "Crazy Groove", carrier: 1, ratio: 2, fm: 2.8, pitch: 19, pitchDecay: 27, glide: 52, decay: 190, attack: 1, body: 64, punch: 76, resonance: 32, sub: 45, drive: 12, filter: 5200, harmonics: 55, root: 33 },
  { name: "808 Log Hybrid", carrier: 1, ratio: 1, fm: 1.2, pitch: 12, pitchDecay: 75, glide: 160, decay: 1200, attack: 5, body: 83, punch: 61, resonance: 12, sub: 70, drive: 10, filter: 3600, harmonics: 28, root: 33 },
  { name: "Metallic Wood", carrier: 1, ratio: 2.73, fm: 3.2, pitch: 24, pitchDecay: 18, glide: 35, decay: 240, attack: 1, body: 53, punch: 78, resonance: 68, sub: 30, drive: 5, filter: 7600, harmonics: 86, root: 33 },
  { name: "Rolling Log", carrier: 1, ratio: 2, fm: 2.3, pitch: 21, pitchDecay: 31, glide: 65, decay: 360, attack: 2, body: 68, punch: 74, resonance: 33, sub: 52, drive: 9, filter: 4700, harmonics: 48, root: 33 },
];
const grooveNames = ["Deep Roll", "Private School", "Sgija Bounce", "Underground Bounce", "Bass Walk", "Call & Response", "Club Drop", "Melodic Drift"];
const groovePatterns = [
  { steps: [0, 6, 10, 14], notes: [0, -5, -3, -7] },
  { steps: [0, 7, 12], notes: [0, -3, -5] },
  { steps: [0, 3, 6, 9, 13, 15], notes: [0, -5, -3, -7, -2, -5] },
  { steps: [0, 5, 8, 11, 14], notes: [0, -7, -5, -3, -8] },
  { steps: [0, 4, 7, 10, 12, 15], notes: [0, 0, -3, -5, -7, -5] },
  { steps: [0, 6, 12], notes: [0, -5, -3] },
  { steps: [0, 2, 4, 8, 10, 12, 14], notes: [0, -5, -3, -7, -5, -2, -5] },
  { steps: [0, 5, 9, 12], notes: [0, 3, 5, -2] },
];
const parameterIds = ["carrier", "ratio", "fm-index", "pitch", "pitch-decay", "glide", "decay", "attack", "body", "punch", "resonance", "sub", "drive", "filter", "harmonics"];
const parameterMap = { carrier: "carrier", ratio: "ratio", "fm-index": "fm", pitch: "pitch", "pitch-decay": "pitchDecay", glide: "glide", decay: "decay", attack: "attack", body: "body", punch: "punch", resonance: "resonance", sub: "sub", drive: "drive", filter: "filter", harmonics: "harmonics", "root-note": "root" };

function defaultPattern() {
  const steps = Array.from({ length: 16 }, () => null);
  [[0, 0, 112], [6, -5, 94], [10, -3, 105], [14, -7, 92]].forEach(([index, note, velocity]) => {
    steps[index] = { note, velocity, probability: 100, gate: 82, glide: false, accent: false, ratchet: 1, micro: 0 };
  });
  return { length: 16, steps };
}
function clone(value) { return JSON.parse(JSON.stringify(value)); }
let state = {
  bpm: 113, swing: 18, master: 78, root: 33, currentPreset: presets[0].name, preset: clone(presets[0]),
  patterns: { A: defaultPattern(), B: defaultPattern(), C: defaultPattern(), D: defaultPattern() },
  activePattern: "A", customPresets: [], selectedStep: -1, triplet: false, padMode: "note",
};
let audioContext = null, masterGain, masterFilter, compressor, analyser, delayNode, delayFeedback, delaySend, mediaDestination;
let playing = false, schedulerId = 0, clockGeneration = 0, nextStep = 0, nextStepTime = 0;
let selectedStep = -1, clipboard = null, history = [], redoStack = [], recording = null, metronome = false;
let activeFx = new Set(), padOctave = 0;
const mutedPads = new Set();

const allPresets = () => [...presets, ...state.customPresets];
const pattern = () => state.patterns[state.activePattern];
const midiFrequency = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const midiLabel = (midi) => `${noteNames[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function setStatus(message) {
  feedback.textContent = message;
  $("#footer-status").textContent = message.toUpperCase();
}
function saveLocal() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      bpm: state.bpm, swing: state.swing, master: state.master, root: state.root,
      currentPreset: state.currentPreset, preset: state.preset, patterns: state.patterns,
      activePattern: state.activePattern, customPresets: state.customPresets,
    }));
  } catch (error) {
    setStatus(`Local save failed: ${error.message}`);
  }
}
function loadLocal() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    const data = JSON.parse(saved);
    if (data.patterns && data.patterns.A && data.patterns.B && data.patterns.C && data.patterns.D) state.patterns = data.patterns;
    if (Array.isArray(data.customPresets)) state.customPresets = data.customPresets;
    if (Number.isFinite(data.bpm)) state.bpm = clamp(data.bpm, 60, 180);
    if (Number.isFinite(data.swing)) state.swing = clamp(data.swing, 0, 60);
    if (Number.isFinite(data.master)) state.master = clamp(data.master, 0, 100);
    if (data.preset && typeof data.preset === "object") state.preset = data.preset;
    if (Number.isFinite(data.root)) state.root = clamp(data.root, 24, 60);
    if (typeof data.currentPreset === "string") state.currentPreset = data.currentPreset;
    if (["A", "B", "C", "D"].includes(data.activePattern)) state.activePattern = data.activePattern;
  } catch (error) {
    setStatus(`Saved session could not be loaded: ${error.message}`);
  }
}
loadLocal();

function getAudio() {
  if (audioContext) return audioContext;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    setStatus("Web Audio is not supported by this browser.");
    return null;
  }
  audioContext = new AudioContextClass();
  masterGain = audioContext.createGain();
  masterGain.gain.value = state.master / 100;
  masterFilter = audioContext.createBiquadFilter();
  masterFilter.type = "lowpass";
  masterFilter.frequency.value = 20000;
  compressor = audioContext.createDynamicsCompressor();
  compressor.threshold.value = -6;
  compressor.knee.value = 8;
  compressor.ratio.value = 8;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.18;
  analyser = audioContext.createAnalyser();
  analyser.fftSize = 512;
  delayNode = audioContext.createDelay(1);
  delayNode.delayTime.value = 60 / state.bpm / 2;
  delayFeedback = audioContext.createGain();
  delayFeedback.gain.value = 0.28;
  delaySend = audioContext.createGain();
  delaySend.gain.value = 0;
  delayNode.connect(delayFeedback).connect(delayNode);
  delayNode.connect(masterFilter);
  masterGain.connect(masterFilter).connect(compressor).connect(analyser).connect(audioContext.destination);
  mediaDestination = audioContext.createMediaStreamDestination();
  analyser.connect(mediaDestination);
  $("#audio-state").textContent = "AUDIO READY";
  $("#audio-state").classList.add("ready");
  drawWaveform();
  return audioContext;
}
function makeShaper(context, amount) {
  const shaper = context.createWaveShaper();
  const curve = new Float32Array(2048);
  const drive = 1 + amount * 7;
  for (let i = 0; i < curve.length; i++) {
    const x = (i * 2) / (curve.length - 1) - 1;
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  shaper.curve = curve;
  shaper.oversample = "4x";
  return shaper;
}
function currentVoice() {
  return { ...state.preset, root: state.root, crazy: Number($("#crazy-mix").value) / 100 };
}
function triggerLog(note, velocity = 100, when, options = {}) {
  const context = getAudio();
  if (!context) return;
  if (context.state === "suspended") context.resume();
  const time = when === undefined ? context.currentTime + .012 : Math.max(when, context.currentTime + .005);
  const p = currentVoice();
  const base = midiFrequency(clamp(note, 24, 84));
  const vel = clamp(velocity / 127, 0, 1);
  const output = context.createGain();
  const filter = context.createBiquadFilter();
  const shaper = makeShaper(context, (p.drive / 100) * (1 + p.crazy * 1.7));
  const level = Math.max(.05, .2 + (p.body / 100) * .52 + (p.punch / 100) * .2);
  const duration = Math.max(.08, p.decay / 1000);
  const pitchTime = Math.max(.006, (options.glide && p.glide > 0 ? p.glide : p.pitchDecay) / 1000);
  const pitchStart = base * Math.pow(2, p.pitch / 12);
  const fmStart = Math.max(0, base * (p.carrier || 1));
  const amp = context.createGain();
  const carrier = context.createOscillator();
  const modulator = context.createOscillator();
  const modGain = context.createGain();
  const sub = context.createOscillator();
  const subGain = context.createGain();
  const overtone = context.createOscillator();
  const overtoneGain = context.createGain();
  const attack = Math.max(.001, p.attack / 1000);
  const gate = options.gate ?? 1;
  const tail = Math.max(.055, duration * gate);
  const endTime = time + tail;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(clamp(p.filter, 150, 12000), time);
  filter.Q.setValueAtTime(.5 + p.resonance / 13, time);
  output.gain.setValueAtTime(level * vel * (options.accent ? 1.18 : 1), time);
  carrier.type = "sine";
  carrier.frequency.setValueAtTime(pitchStart, time);
  carrier.frequency.exponentialRampToValueAtTime(Math.max(20, base * p.carrier), time + pitchTime);
  modulator.type = "sine";
  modulator.frequency.setValueAtTime(Math.max(1, pitchStart * p.ratio), time);
  modulator.frequency.exponentialRampToValueAtTime(Math.max(1, base * p.carrier * p.ratio), time + pitchTime);
  modGain.gain.setValueAtTime(fmStart * p.fm, time);
  modGain.gain.exponentialRampToValueAtTime(Math.max(.01, fmStart * p.fm * .08), time + Math.max(.025, duration * .16));
  sub.type = "sine";
  sub.frequency.setValueAtTime(Math.max(20, base / 2), time);
  subGain.gain.value = p.sub / 100 * .52;
  overtone.type = p.harmonics > 65 ? "triangle" : "sine";
  overtone.frequency.setValueAtTime(base * (2 + (p.harmonics / 100) * 2.2), time);
  overtoneGain.gain.value = p.harmonics / 100 * .15;
  amp.gain.setValueAtTime(.0001, time);
  amp.gain.linearRampToValueAtTime(1, time + attack);
  amp.gain.setTargetAtTime(Math.max(.0001, .2 + p.body / 140), time + attack, Math.max(.025, duration * .25));
  amp.gain.setTargetAtTime(.0001, time + Math.max(attack + .02, tail * .77), Math.max(.02, p.decay / 3200));
  carrier.connect(amp);
  modulator.connect(modGain).connect(carrier.frequency);
  sub.connect(subGain).connect(amp);
  overtone.connect(overtoneGain).connect(amp);
  amp.connect(filter).connect(shaper).connect(output).connect(masterGain);
  if (activeFx.has("delay")) {
    const send = context.createGain();
    send.gain.value = .2 + p.crazy * .32;
    output.connect(send).connect(delayNode);
  }
  if (p.harmonics > 15) addTransient(context, output, time, p.punch / 100);
  for (const oscillator of [carrier, modulator, sub, overtone]) {
    oscillator.start(time);
    oscillator.stop(endTime + .12);
  }
  window.setTimeout(() => output.disconnect(), Math.max(500, (endTime - context.currentTime + .6) * 1000));
}
function addTransient(context, destination, time, amount) {
  const length = Math.floor(context.sampleRate * .012);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  filter.type = "highpass";
  filter.frequency.value = 1500;
  gain.gain.value = amount * .24;
  source.connect(filter).connect(gain).connect(destination);
  source.start(time);
}
function drawWaveform() {
  if (!analyser) return;
  const canvas = $("#wave-canvas");
  const context = canvas.getContext("2d");
  const data = new Uint8Array(analyser.fftSize);
  const draw = () => {
    if (!analyser) return;
    analyser.getByteTimeDomainData(data);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.beginPath();
    data.forEach((value, index) => {
      const x = index / (data.length - 1) * canvas.width;
      const y = value / 255 * canvas.height;
      index ? context.lineTo(x, y) : context.moveTo(x, y);
    });
    context.strokeStyle = "#49e4ee";
    context.lineWidth = 1.6;
    context.shadowColor = "#49e4ee";
    context.shadowBlur = 7;
    context.stroke();
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

function renderPresets() {
  presetChips.replaceChildren();
  allPresets().forEach((preset) => {
    const button = document.createElement("button");
    button.className = `preset-chip${preset.name === state.currentPreset ? " active" : ""}`;
    button.textContent = preset.name;
    button.type = "button";
    button.addEventListener("click", () => loadPreset(preset));
    presetChips.append(button);
  });
}
function loadPreset(preset) {
  state.preset = { ...preset };
  state.root = preset.root ?? state.root;
  state.currentPreset = preset.name;
  parameterIds.forEach((id) => {
    const key = parameterMap[id];
    const el = $(`#${id}`);
    if (el && preset[key] !== undefined) el.value = preset[key];
  });
  $("#root-note").value = String(state.root);
  refreshControls();
  renderPresets();
  saveLocal();
  setStatus(`${preset.name} loaded · editable voice`);
}
function refreshControls() {
  state.preset.root = state.root;
  $("#tempo").value = state.bpm;
  $("#swing").value = state.swing;
  $("#master").value = state.master;
  $("#swing-value").value = `${state.swing}%`;
  $("#master-value").value = `${state.master}%`;
  $("#root-note").value = String(state.root);
  $("#root-readout").innerHTML = `${midiLabel(state.root)} <small>${midiFrequency(state.root).toFixed(1)} Hz</small>`;
  $("#active-preset").textContent = state.currentPreset;
  const displays = { carrier: Number($("#carrier").value).toFixed(2), ratio: Number($("#ratio").value).toFixed(2), "fm-index": Number($("#fm-index").value).toFixed(2), pitch: `+${$("#pitch").value} st`, "pitch-decay": `${$("#pitch-decay").value} ms`, glide: `${$("#glide").value} ms`, decay: `${$("#decay").value} ms` };
  Object.entries(displays).forEach(([id, value]) => { $(`#${id}`).closest(".control-row").querySelector("output").value = value; });
  $$(".knob-control").forEach((label) => {
    const input = label.querySelector("input");
    const value = input.value;
    const output = label.querySelector("output");
    output.value = input.id === "filter" ? `${(value / 1000).toFixed(1)} kHz` : `${value}${input.id === "attack" ? " ms" : "%"}`;
  });
  updateRange($("#swing"), 60); updateRange($("#master"), 100);
  updateRange($("#crazy-mix"), 100);
  updateRange($("#velocity"), 127);
}
function updateRange(input, max) {
  if (!input) return;
  const min = Number(input.min) || 0;
  input.style.setProperty("--progress", `${((Number(input.value) - min) / (max - min)) * 100}%`);
}
function buildNoteOptions() {
  for (let midi = 24; midi <= 60; midi++) {
    const option = new Option(midiLabel(midi), String(midi));
    rootSelect.append(option);
  }
  for (let offset = -12; offset <= 12; offset++) noteSelect.append(new Option(`${offset >= 0 ? "+" : ""}${offset} st`, String(offset)));
  rootSelect.value = String(state.root);
}
function renderPads() {
  padGrid.replaceChildren();
  const mode = $("#pad-mode")?.value || state.padMode;
  const effects = ["FILTER", "STUTTER", "REPEAT", "TAPE", "DELAY", "BOOST", "DROP", "FILL"];
  for (let index = 0; index < 16; index++) {
    const note = state.root + padOctave + [0, 2, 4, 7, 12, 7, 4, 2, 12, 14, 16, 19, 24, 19, 16, 14][index];
    const mainLabel = mode === "fx" ? effects[index % effects.length] : mode === "pattern" ? `PATTERN ${["A", "B", "C", "D"][index % 4]}` : mode === "preset" ? allPresets()[index % allPresets().length].name.replace(/^K66 /, "").split(" ").slice(0, 2).join(" ") : midiLabel(note);
    const subLabel = mode === "fx" ? "LIVE FX" : mode === "pattern" ? "TRIGGER" : mode === "preset" ? "LOAD VOICE" : mode === "mute" ? (mutedPads.has(index) ? "MUTED" : "MUTE PAD") : `${String(index + 1).padStart(2, "0")} / LOG`;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "performance-pad";
    button.style.setProperty("--pad-color", padColors[index]);
    button.innerHTML = `<span class="pad-key">${padKeys[index].toUpperCase()}</span><span class="pad-note">${mainLabel}</span><span class="pad-index">${subLabel}</span>`;
    button.classList.toggle("muted", mutedPads.has(index));
    button.setAttribute("aria-label", `${mainLabel}, pad ${index + 1}`);
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      triggerPad(index, button);
    });
    padGrid.append(button);
  }
}
function triggerPad(index, button = padGrid.children[index]) {
  const velocity = Number($("#velocity").value);
  const mode = $("#pad-mode").value;
  const pad = pattern();
  if (mode === "mute") {
    if (mutedPads.has(index)) mutedPads.delete(index); else mutedPads.add(index);
    button?.classList.toggle("muted", mutedPads.has(index));
    setStatus(`Pad ${index + 1} ${mutedPads.has(index) ? "muted" : "unmuted"}`);
  } else if (mode === "fx") {
    const fx = ["filter", "stutter", "repeat", "tape", "delay", "boost", "drop", "fill"][index % 8];
    fireFx(fx);
  } else if (mode === "preset") {
    loadPreset(allPresets()[index % allPresets().length]);
  } else if (mode === "pattern") {
    state.activePattern = ["A", "B", "C", "D"][index % 4];
    $("#pattern-select").value = state.activePattern;
    renderSequence();
    startPlayback(true);
  } else if (mode === "fill") {
    const base = state.root + [0, 2, 4, 7][index % 4];
    [0, 1, 2, 3].forEach((repeat) => triggerLog(base + (repeat % 2 ? 2 : 0), velocity * .85, getAudio()?.currentTime + repeat * .075));
  } else {
    if (mode === "octave" && index % 4 === 3) {
      padOctave = padOctave >= 12 ? 0 : padOctave + 12;
      renderPads();
      setStatus(`Pad octave ${padOctave ? "+12" : "base"}`);
      return;
    }
    const note = state.root + padOctave + [0, 2, 4, 7, 12, 7, 4, 2, 12, 14, 16, 19, 24, 19, 16, 14][index];
    if (!mutedPads.has(index)) triggerLog(note, velocity);
    if (playing && pad.steps.length) {
      const upcoming = (nextStep + 1) % pad.length;
      recordStep(upcoming, note - state.root, velocity);
      renderSequence();
      setStatus(`Live hit added to step ${upcoming + 1}`);
    }
  }
  if (button) {
    button.classList.add("is-lit");
    window.setTimeout(() => button.classList.remove("is-lit"), 130);
  }
}
function renderGrooves() {
  const container = $("#groove-buttons");
  container.replaceChildren();
  grooveNames.forEach((name, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "groove-button";
    button.innerHTML = `${name}<span>${["LOW & ROLLING", "WARM / LOOSE", "SYNCOPATED", "DARK / SPARSE", "WALKING BASS", "TWO-PART", "HIGH ENERGY", "MELODIC"][index]}</span>`;
    button.addEventListener("click", () => generateGroove(index));
    container.append(button);
  });
}
function snapshot() {
  history.push({ slot: state.activePattern, pattern: clone(pattern()) });
  if (history.length > 40) history.shift();
  redoStack = [];
  $("#undo-button").disabled = false;
  $("#redo-button").disabled = true;
}
function recordStep(index, note, velocity) {
  const p = pattern();
  p.steps[index % p.length] = { note, velocity, probability: 100, gate: 82, glide: false, accent: false, ratchet: 1, micro: 0 };
}
function renderSequence() {
  const p = pattern();
  const length = clamp(p.length || 16, 16, 64);
  p.length = length;
  while (p.steps.length < length) p.steps.push(null);
  p.steps.length = length;
  $("#step-count").textContent = `${length} STEPS`;
  $$("#length-switch button").forEach((button) => button.classList.toggle("selected", Number(button.dataset.length) === length));
  grid.style.setProperty("--steps", length);
  ruler.style.setProperty("--steps", length);
  ruler.replaceChildren();
  grid.replaceChildren();
  for (let index = 0; index < length; index++) {
    const number = document.createElement("span");
    number.textContent = String(index + 1).padStart(2, "0");
    if (index % 4 === 0) number.classList.add("beat");
    ruler.append(number);
    const button = document.createElement("button");
    const step = p.steps[index];
    button.type = "button";
    button.className = `seq-step${step ? " active" : ""}${index % 4 === 0 ? " beat-start" : ""}${index === selectedStep ? " selected" : ""}${step?.accent ? " accent" : ""}`;
    button.setAttribute("aria-label", `Step ${index + 1}${step ? `, ${midiLabel(state.root + step.note)}` : ", empty"}`);
    button.setAttribute("aria-pressed", String(Boolean(step)));
    if (step && step.ratchet > 1) button.innerHTML = `<span class="roll-mark">${step.ratchet}×</span>`;
    button.addEventListener("click", (event) => {
      selectedStep = index;
      if (event.shiftKey && step) {
        snapshot();
        step.accent = !step.accent;
      } else if (step) {
        snapshot();
        p.steps[index] = null;
      } else {
        snapshot();
        p.steps[index] = { note: 0, velocity: 100, probability: 100, gate: 82, glide: false, accent: false, ratchet: 1, micro: 0 };
      }
      updateStepEditor();
      renderSequence();
      saveLocal();
    });
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      selectedStep = index;
      updateStepEditor();
    });
    grid.append(button);
  }
  $("#pattern-select").value = state.activePattern;
}
function updateStepEditor() {
  const step = selectedStep >= 0 ? pattern().steps[selectedStep] : null;
  $("#selected-step-label").textContent = selectedStep < 0 ? "—" : String(selectedStep + 1).padStart(2, "0");
  $("#step-note").value = String(step?.note ?? 0);
  $("#step-velocity").value = step?.velocity ?? 100;
  $("#step-probability").value = step?.probability ?? 100;
  $("#step-gate").value = step?.gate ?? 82;
  $("#step-glide").checked = Boolean(step?.glide);
  $("#step-roll").value = String(step?.ratchet ?? 1);
  $("#step-micro").value = String(step?.micro ?? 0);
  $("#accent-button").classList.toggle("active", Boolean(step?.accent));
  $("#step-velocity-value").value = String(step?.velocity ?? 100);
  $("#step-probability-value").value = `${step?.probability ?? 100}%`;
  $("#step-gate-value").value = `${step?.gate ?? 82}%`;
}
function updateSelectedStep(key, value) {
  if (selectedStep < 0) return;
  const p = pattern();
  if (!p.steps[selectedStep]) p.steps[selectedStep] = { note: 0, velocity: 100, probability: 100, gate: 82, glide: false, accent: false, ratchet: 1, micro: 0 };
  snapshot();
  p.steps[selectedStep][key] = value;
  renderSequence();
  updateStepEditor();
  saveLocal();
}
function generateGroove(index) {
  snapshot();
  const p = pattern();
  p.length = Math.max(16, p.length);
  p.steps = Array.from({ length: p.length }, () => null);
  const template = groovePatterns[index];
  template.steps.forEach((stepIndex, position) => {
    if (stepIndex >= p.length) return;
    p.steps[stepIndex] = { note: template.notes[position], velocity: position === 0 ? 116 : 88 + Math.floor(Math.random() * 18), probability: index === 3 ? 92 : 100, gate: index === 0 ? 90 : 78, glide: position > 0 && position % 2 === 0, accent: position === 0, ratchet: 1, micro: 0 };
  });
  if (index === 2 || index === 6) {
    const extra = index === 2 ? [4, 12] : [6];
    extra.forEach((step) => { if (step < p.length) p.steps[step] = { note: -5, velocity: 74, probability: 74, gate: 57, glide: false, accent: false, ratchet: index === 2 ? 2 : 1, micro: 0 }; });
  }
  $$(".groove-button").forEach((button, buttonIndex) => button.classList.toggle("active", buttonIndex === index));
  renderSequence();
  updateStepEditor();
  saveLocal();
  setStatus(`${grooveNames[index]} generated · every step is editable`);
}
function randomizePattern() {
  snapshot();
  const p = pattern();
  p.steps = Array.from({ length: p.length }, (_, index) => {
    const chance = index % 4 === 0 ? .8 : index % 2 === 0 ? .48 : .22;
    if (Math.random() > chance) return null;
    return { note: [-7, -5, -3, 0, 2][Math.floor(Math.random() * 5)], velocity: 70 + Math.floor(Math.random() * 52), probability: 75 + Math.floor(Math.random() * 26), gate: 55 + Math.floor(Math.random() * 40), glide: Math.random() > .68, accent: index % 4 === 0 && Math.random() > .5, ratchet: Math.random() > .92 ? 2 : 1, micro: 0 };
  });
  renderSequence(); saveLocal(); setStatus("Fresh log phrase generated · editable");
}
function simplifyPattern() {
  snapshot();
  const p = pattern();
  p.steps = p.steps.map((step, index) => step && index % 2 === 0 ? { ...step, ratchet: 1, probability: 100, velocity: Math.min(105, step.velocity), glide: false } : null);
  renderSequence(); saveLocal(); setStatus("Pattern simplified to a spacious half-time phrase");
}

function stepDuration() {
  const beat = 60 / Number(state.bpm);
  return state.triplet ? beat / 3 : beat / 4;
}
function scheduleSequencerStep(index, time, generation) {
  const p = pattern();
  const stepIndex = index % p.length;
  const step = p.steps[stepIndex];
  const beatLength = 60 / Number(state.bpm);
  const swingOffset = stepIndex % 2 === 1 ? beatLength / 4 * (state.swing / 100) : 0;
  const stepTime = time + swingOffset + ((step?.micro || 0) / 1000);
  if (step && Math.random() * 100 <= step.probability) {
    const count = clamp(step.ratchet || 1, 1, 4);
    for (let repeat = 0; repeat < count; repeat++) {
      const repeatAt = stepTime + repeat * stepDuration() / count;
      triggerLog(state.root + step.note, step.velocity, repeatAt, { accent: step.accent, gate: (step.gate / 100) / count, glide: step.glide });
    }
  }
  const delay = Math.max(0, (time - audioContext.currentTime) * 1000);
  window.setTimeout(() => {
    if (!playing || generation !== clockGeneration) return;
    $$(".seq-step.current").forEach((button) => button.classList.remove("current"));
    grid.children[stepIndex]?.classList.add("current");
  }, delay);
  if (metronome && stepIndex % 4 === 0) playClick(time);
}
function playClick(time) {
  const context = getAudio();
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.frequency.value = 1350;
  gain.gain.setValueAtTime(.12, time);
  gain.gain.exponentialRampToValueAtTime(.001, time + .025);
  osc.connect(gain).connect(masterGain);
  osc.start(time); osc.stop(time + .03);
}
function scheduler() {
  while (nextStepTime < audioContext.currentTime + .12) {
    scheduleSequencerStep(nextStep, nextStepTime, clockGeneration);
    nextStep = (nextStep + 1) % pattern().length;
    nextStepTime += stepDuration();
  }
}
async function startPlayback(restart = false) {
  const context = getAudio();
  if (!context) return;
  await context.resume();
  if (playing && !restart) { stopPlayback(); return; }
  window.clearInterval(schedulerId);
  clockGeneration++;
  playing = true;
  nextStep = 0;
  nextStepTime = context.currentTime + .04;
  $("#play-button").classList.add("is-playing");
  $("#play-label").textContent = "PLAYING";
  $("#play-button").setAttribute("aria-label", "Stop pattern");
  setStatus(`Pattern ${state.activePattern} playing · ${state.bpm} BPM`);
  scheduler();
  schedulerId = window.setInterval(scheduler, 25);
}
function stopPlayback() {
  playing = false;
  clockGeneration++;
  window.clearInterval(schedulerId);
  $$(".seq-step.current").forEach((button) => button.classList.remove("current"));
  $("#play-button").classList.remove("is-playing");
  $("#play-label").textContent = "PLAY";
  $("#play-button").setAttribute("aria-label", "Play pattern");
  if (feedback.textContent.includes("playing")) setStatus(`Pattern ${state.activePattern} stopped`);
}
function setMasterVolume() {
  if (masterGain) masterGain.gain.setTargetAtTime(Number($("#master").value) / 100, audioContext.currentTime, .02);
}
function changePattern(slot) {
  if (playing) stopPlayback();
  state.activePattern = slot;
  selectedStep = -1;
  renderSequence(); updateStepEditor(); saveLocal();
  setStatus(`Pattern ${slot} selected`);
}
function undo() {
  if (!history.length) return;
  redoStack.push({ slot: state.activePattern, pattern: clone(pattern()) });
  const previous = history.pop();
  state.activePattern = previous.slot;
  state.patterns[state.activePattern] = previous.pattern;
  $("#pattern-select").value = state.activePattern;
  renderSequence(); updateStepEditor(); saveLocal();
  $("#undo-button").disabled = history.length === 0;
  $("#redo-button").disabled = false;
}
function redo() {
  if (!redoStack.length) return;
  history.push({ slot: state.activePattern, pattern: clone(pattern()) });
  const next = redoStack.pop();
  state.activePattern = next.slot;
  state.patterns[state.activePattern] = next.pattern;
  $("#pattern-select").value = state.activePattern;
  renderSequence(); updateStepEditor(); saveLocal();
  $("#redo-button").disabled = redoStack.length === 0;
}
function savePattern() {
  saveLocal();
  setStatus(`Pattern ${state.activePattern} saved on this device`);
}
function savePreset() {
  const name = window.prompt("Name this sound preset", `K66 Custom ${state.customPresets.length + 1}`);
  if (!name || !name.trim()) return;
  const preset = { name: name.trim(), ...state.preset, root: state.root };
  state.customPresets.push(preset);
  state.currentPreset = preset.name;
  renderPresets(); saveLocal();
  setStatus(`${preset.name} saved to custom presets`);
}

function fireFx(name, fromPattern = false) {
  const context = getAudio();
  if (!context) return;
  const amount = Number($("#crazy-mix").value) / 100;
  const button = $(`[data-fx="${name}"]`);
  button?.classList.add("firing");
  window.setTimeout(() => button?.classList.remove("firing"), 450);
  const now = context.currentTime;
  if (name === "filter") {
    masterFilter.frequency.cancelScheduledValues(now);
    masterFilter.frequency.setValueAtTime(250 + amount * 700, now);
    masterFilter.frequency.exponentialRampToValueAtTime(9000, now + .18 + amount * .6);
    masterFilter.frequency.exponentialRampToValueAtTime(2400, now + 1.1 + amount);
    activeFx.add("filter");
  } else if (name === "delay") {
    delayNode.delayTime.setTargetAtTime(60 / state.bpm / 2, now, .02);
    delayFeedback.gain.setTargetAtTime(.2 + amount * .6, now, .01);
    delaySend.gain.setTargetAtTime(.25 + amount * .3, now, .01);
    activeFx.add("delay");
    window.setTimeout(() => { activeFx.delete("delay"); delaySend.gain.setTargetAtTime(0, audioContext.currentTime, .12); }, 1300);
  } else if (name === "boost") {
    const old = masterFilter.frequency.value;
    masterFilter.frequency.setTargetAtTime(Math.min(14000, old * 1.2), now, .02);
    if (compressor) compressor.threshold.setTargetAtTime(-10 - amount * 8, now, .02);
    window.setTimeout(() => {
      if (masterFilter) masterFilter.frequency.setTargetAtTime(20000, audioContext.currentTime, .2);
      if (compressor) compressor.threshold.setTargetAtTime(-6, audioContext.currentTime, .2);
    }, 750);
  } else if (name === "drop") {
    const original = masterGain.gain.value;
    masterGain.gain.setValueAtTime(original, now);
    masterGain.gain.setValueAtTime(.0001, now + .02);
    masterGain.gain.setValueAtTime(original, now + .16 + amount * .22);
  } else if (name === "tape") {
    const original = masterGain.gain.value;
    masterGain.gain.setValueAtTime(original, now);
    masterGain.gain.linearRampToValueAtTime(.0001, now + .28 + amount * .5);
    masterGain.gain.setValueAtTime(original, now + .62 + amount * .65);
  } else if (name === "stutter" || name === "repeat" || name === "fill") {
    const selected = pattern().steps.filter(Boolean).slice(0, 3);
    const pitch = state.root + (selected[0]?.note ?? 0);
    const repeats = name === "fill" ? 6 : name === "repeat" ? 4 : 3;
    const interval = name === "stutter" ? .075 : 60 / state.bpm / (name === "fill" ? 4 : 2);
    for (let i = 0; i < repeats; i++) {
      const note = name === "fill" && selected[i % Math.max(1, selected.length)] ? state.root + selected[i % selected.length].note : pitch;
      triggerLog(note, 105 - i * 4, now + i * interval);
    }
  }
  if (!fromPattern) setStatus(`${name.replace("-", " ").toUpperCase()} · intensity ${Math.round(amount * 100)}%`);
}
function performWav() {
  const button = $("#export-button");
  button.disabled = true;
  button.textContent = "RENDERING…";
  const p = clone(pattern());
  const bpm = Number(state.bpm);
  const stepSeconds = state.triplet ? 60 / bpm / 3 : 60 / bpm / 4;
  const events = p.steps.flatMap((step, index) => {
    if (!step || Math.random() * 100 > step.probability) return [];
    return Array.from({ length: step.ratchet || 1 }, (_, repeat) => ({
      note: state.root + step.note, velocity: step.velocity, time: Math.max(0, index * stepSeconds + (step.micro || 0) / 1000 + repeat * stepSeconds / (step.ratchet || 1)),
      duration: Math.max(.04, (p.preset?.decay || state.preset.decay) / 1000 * (step.gate / 100)),
    }));
  });
  if (!events.length) {
    button.disabled = false; button.textContent = "⬇ WAV"; setStatus("Add at least one active step before exporting."); return;
  }
  const renderLength = Math.max(p.length * stepSeconds, ...events.map((event) => event.time + event.duration)) + .7;
  const sampleRate = 44100;
  const OfflineContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OfflineContext) {
    button.disabled = false; button.textContent = "⬇ WAV"; setStatus("Offline WAV rendering is unavailable in this browser."); return;
  }
  const offline = new OfflineContext(2, Math.ceil(renderLength * sampleRate), sampleRate);
  const out = offline.createGain();
  const comp = offline.createDynamicsCompressor();
  comp.threshold.value = -6; comp.ratio.value = 8; out.gain.value = state.master / 100;
  out.connect(comp).connect(offline.destination);
  const pset = { ...state.preset, root: state.root };
  events.forEach((event) => renderOfflineVoice(offline, out, pset, event));
  offline.startRendering().then((buffer) => {
    const wav = encodeWav(buffer);
    const url = URL.createObjectURL(wav);
    const link = document.createElement("a");
    link.href = url; link.download = `K66-Log-Drum-${state.activePattern}-${Math.round(bpm)}bpm.wav`;
    link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    setStatus(`WAV exported · ${renderLength.toFixed(1)} seconds · ${events.length} audible hits`);
  }).catch((error) => {
    setStatus(`WAV export failed: ${error.message}`);
  }).finally(() => {
    button.disabled = false; button.textContent = "⬇ WAV";
  });
}
function renderOfflineVoice(context, destination, p, event) {
  const time = event.time, base = midiFrequency(event.note), vel = event.velocity / 127;
  const carrier = context.createOscillator(), mod = context.createOscillator(), modGain = context.createGain();
  const sub = context.createOscillator(), subGain = context.createGain(), tone = context.createOscillator(), toneGain = context.createGain();
  const amp = context.createGain(), filter = context.createBiquadFilter(), shaper = makeShaper(context, p.drive / 100);
  carrier.type = "sine"; carrier.frequency.setValueAtTime(base * Math.pow(2, p.pitch / 12), time);
  carrier.frequency.exponentialRampToValueAtTime(Math.max(20, base * p.carrier), time + Math.max(.008, p.pitchDecay / 1000));
  mod.frequency.setValueAtTime(base * p.ratio, time); modGain.gain.setValueAtTime(base * p.fm, time);
  modGain.gain.exponentialRampToValueAtTime(Math.max(.01, base * p.fm * .08), time + Math.max(.03, p.decay / 1000 * .16));
  mod.connect(modGain).connect(carrier.frequency);
  sub.type = "sine"; sub.frequency.value = Math.max(20, base / 2); subGain.gain.value = p.sub / 100 * .52; sub.connect(subGain).connect(amp);
  tone.type = "triangle"; tone.frequency.value = base * (2 + p.harmonics / 100 * 2); toneGain.gain.value = p.harmonics / 100 * .14; tone.connect(toneGain).connect(amp);
  filter.type = "lowpass"; filter.frequency.value = p.filter; filter.Q.value = .5 + p.resonance / 13;
  amp.gain.setValueAtTime(.0001, time); amp.gain.linearRampToValueAtTime((.2 + p.body / 140) * vel, time + Math.max(.001, p.attack / 1000));
  amp.gain.setTargetAtTime(.0001, time + Math.max(.04, event.duration * .72), Math.max(.02, p.decay / 3200));
  carrier.connect(amp); amp.connect(filter).connect(shaper).connect(destination);
  [carrier, mod, sub, tone].forEach((osc) => { osc.start(time); osc.stop(time + event.duration + .18); });
}
function encodeWav(buffer) {
  const channels = buffer.numberOfChannels, length = buffer.length;
  const dataSize = length * channels * 2;
  const array = new ArrayBuffer(44 + dataSize);
  const view = new DataView(array);
  const write = (offset, text) => [...text].forEach((character, i) => view.setUint8(offset + i, character.charCodeAt(0)));
  write(0, "RIFF"); view.setUint32(4, 36 + dataSize, true); write(8, "WAVE"); write(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true); write(36, "data"); view.setUint32(40, dataSize, true);
  const channelData = Array.from({ length: channels }, (_, channel) => buffer.getChannelData(channel));
  let offset = 44;
  for (let index = 0; index < length; index++) for (let channel = 0; channel < channels; channel++) {
    const sample = clamp(channelData[channel][index], -1, 1);
    view.setInt16(offset, sample < 0 ? sample * 32768 : sample * 32767, true); offset += 2;
  }
  return new Blob([array], { type: "audio/wav" });
}
function toggleRecording() {
  const button = $("#record-button");
  if (!window.MediaRecorder) { setStatus("Live recording is unavailable in this browser; use WAV export instead."); return; }
  if (recording?.state === "recording") {
    recording.stop();
    button.setAttribute("aria-pressed", "false");
    button.innerHTML = "<i></i> REC";
    return;
  }
  getAudio();
  if (!mediaDestination) { setStatus("Could not initialize the audio recording bus."); return; }
  const chunks = [];
  try {
    recording = new MediaRecorder(mediaDestination.stream);
    recording.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    recording.onerror = (event) => setStatus(`Recording error: ${event.error?.message || "unknown error"}`);
    recording.onstop = () => {
      const blob = new Blob(chunks, { type: recording.mimeType || "audio/webm" });
      if (!blob.size) { setStatus("Recording produced no audio data."); return; }
      const url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = `K66-Performance-${Date.now()}.webm`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
      setStatus("Live performance recording downloaded.");
    };
    recording.start(200);
    button.setAttribute("aria-pressed", "true");
    button.innerHTML = "<i></i> STOP REC";
    setStatus("Recording live output · press STOP REC to download");
  } catch (error) { setStatus(`Recording could not start: ${error.message}`); }
}

function parseCommand(text) {
  const command = text.toLowerCase();
  if (command.includes("deep") || command.includes("darker")) {
    $("#sub").value = clamp(Number($("#sub").value) + 12, 0, 100); $("#filter").value = clamp(Number($("#filter").value) - 700, 150, 12000); $("#pitch").value = clamp(Number($("#pitch").value) + 3, 0, 48);
  } else if (command.includes("punch")) {
    $("#punch").value = clamp(Number($("#punch").value) + 18, 0, 100); $("#attack").value = 1; $("#drive").value = clamp(Number($("#drive").value) + 5, 0, 100);
  } else if (command.includes("glide") || command.includes("slide")) {
    $("#glide").value = clamp(Number($("#glide").value) + 60, 0, 500); $("#step-glide").checked = true;
    if (selectedStep >= 0 && pattern().steps[selectedStep]) pattern().steps[selectedStep].glide = true;
  } else if (command.includes("sgija") || command.includes("rolling")) {
    loadPreset(presets.find((preset) => preset.name === "Sgija Destroyer")); generateGroove(2);
  } else if (command.includes("private school")) {
    loadPreset(presets.find((preset) => preset.name === "Private School Piano")); generateGroove(1);
  } else if (command.includes("call") || command.includes("response")) generateGroove(5);
  else if (command.includes("variation")) randomizePattern();
  else if (command.includes("simpl")) simplifyPattern();
  else if (command.includes("bounce")) generateGroove(3);
  else if (command.includes("melod")) generateGroove(7);
  else return false;
  parameterIds.forEach((id) => { state.preset[parameterMap[id]] = Number($(`#${id}`).value); });
  state.root = Number($("#root-note").value);
  state.currentPreset = "Custom · " + (command.includes("sgija") ? "Sgija" : command.includes("private") ? "Private School" : "Sound Design");
  refreshControls(); renderPresets(); saveLocal();
  commandFeedback.textContent = "APPLIED LOCALLY · SETTINGS AND PATTERN ARE EDITABLE";
  return true;
}

function init() {
  buildNoteOptions();
  parameterIds.forEach((id) => {
    const key = parameterMap[id];
    if ($(`#${id}`) && state.preset[key] !== undefined) $(`#${id}`).value = state.preset[key];
  });
  state.root = Number(state.preset.root ?? state.root);
  renderPresets(); renderPads(); renderGrooves(); renderSequence(); updateStepEditor(); refreshControls();
  $("#pattern-select").value = state.activePattern;
  $("#tempo").value = state.bpm;
  parameterIds.forEach((id) => {
    const input = $(`#${id}`);
    if (!input) return;
    input.addEventListener("input", () => {
      const key = parameterMap[id];
      state.preset[key] = Number(input.value);
      if (id === "root-note") { state.root = Number(input.value); renderPads(); }
      if (id === "root-note") $("#root-readout").innerHTML = `${midiLabel(state.root)} <small>${midiFrequency(state.root).toFixed(1)} Hz</small>`;
      refreshControls();
      saveLocal();
    });
  });
  $("#tempo").addEventListener("change", () => {
    state.bpm = clamp(Number($("#tempo").value) || 113, 60, 180);
    $("#tempo").value = state.bpm;
    if (delayNode) delayNode.delayTime.setTargetAtTime(60 / state.bpm / 2, audioContext.currentTime, .02);
    saveLocal(); setStatus(`Master clock · ${state.bpm} BPM`);
  });
  $("#swing").addEventListener("input", () => { state.swing = Number($("#swing").value); $("#swing-value").value = `${state.swing}%`; refreshControls(); saveLocal(); });
  $("#master").addEventListener("input", () => { state.master = Number($("#master").value); $("#master-value").value = `${state.master}%`; setMasterVolume(); refreshControls(); saveLocal(); });
  $("#velocity").addEventListener("input", () => { $("#velocity-value").value = $("#velocity").value; refreshControls(); });
  $("#pad-mode").addEventListener("change", () => { state.padMode = $("#pad-mode").value; renderPads(); setStatus(`${state.padMode.toUpperCase()} pad mode`); });
  $("#play-button").addEventListener("click", () => startPlayback());
  $("#stop-button").addEventListener("click", stopPlayback);
  $("#record-button").addEventListener("click", toggleRecording);
  $("#metro-button").addEventListener("click", (event) => { metronome = !metronome; event.currentTarget.setAttribute("aria-pressed", String(metronome)); });
  $("#pattern-select").addEventListener("change", (event) => changePattern(event.target.value));
  $("#save-pattern").addEventListener("click", savePattern);
  $("#save-preset").addEventListener("click", savePreset);
  $("#export-button").addEventListener("click", performWav);
  $("#root-note").addEventListener("change", () => { state.root = Number($("#root-note").value); state.preset.root = state.root; renderPads(); refreshControls(); saveLocal(); });
  $$("#length-switch button").forEach((button) => button.addEventListener("click", () => {
    snapshot(); const p = pattern(); const length = Number(button.dataset.length);
    while (p.steps.length < length) p.steps.push(null);
    p.steps.length = length; p.length = length; selectedStep = -1; renderSequence(); updateStepEditor(); saveLocal();
  }));
  $("#triplet-button").addEventListener("click", (event) => { state.triplet = !state.triplet; event.currentTarget.setAttribute("aria-pressed", String(state.triplet)); setStatus(state.triplet ? "Triplet clock enabled" : "Straight 16th-note clock"); });
  $("#step-note").addEventListener("change", () => updateSelectedStep("note", Number($("#step-note").value)));
  $("#step-velocity").addEventListener("input", () => { $("#step-velocity-value").value = $("#step-velocity").value; updateSelectedStep("velocity", Number($("#step-velocity").value)); });
  $("#step-probability").addEventListener("input", () => { $("#step-probability-value").value = `${$("#step-probability").value}%`; updateSelectedStep("probability", Number($("#step-probability").value)); });
  $("#step-gate").addEventListener("input", () => { $("#step-gate-value").value = `${$("#step-gate").value}%`; updateSelectedStep("gate", Number($("#step-gate").value)); });
  $("#step-glide").addEventListener("change", () => updateSelectedStep("glide", $("#step-glide").checked));
  $("#step-micro").addEventListener("change", () => updateSelectedStep("micro", Number($("#step-micro").value)));
  $("#step-roll").addEventListener("change", () => updateSelectedStep("ratchet", Number($("#step-roll").value)));
  $("#accent-button").addEventListener("click", () => updateSelectedStep("accent", !pattern().steps[selectedStep]?.accent));
  $("#clear-button").addEventListener("click", () => { snapshot(); pattern().steps.fill(null); renderSequence(); updateStepEditor(); saveLocal(); setStatus("Pattern cleared"); });
  $("#copy-button").addEventListener("click", () => { clipboard = clone(pattern()); setStatus("Pattern copied"); });
  $("#paste-button").addEventListener("click", () => { if (!clipboard) { setStatus("Copy a pattern before pasting."); return; } snapshot(); state.patterns[state.activePattern] = clone(clipboard); renderSequence(); updateStepEditor(); saveLocal(); setStatus("Pattern pasted"); });
  $("#undo-button").addEventListener("click", undo); $("#redo-button").addEventListener("click", redo);
  $("#random-button").addEventListener("click", randomizePattern);
  $("#variation-button").addEventListener("click", () => { const backup = clone(pattern()); randomizePattern(); pattern().steps = pattern().steps.map((step, index) => step && backup.steps[index] ? { ...step, note: backup.steps[index].note + (Math.random() > .5 ? 2 : -2) } : step); renderSequence(); saveLocal(); setStatus("Variation generated from the current groove"); });
  $("#suggest-button").addEventListener("click", () => generateGroove(Math.floor(Math.random() * grooveNames.length)));
  $("#simplify-pattern").addEventListener("click", simplifyPattern);
  $$(".smart-buttons button").forEach((button) => button.addEventListener("click", () => {
    const shape = button.dataset.shape;
    if (shape === "deeper") { $("#sub").value = clamp(Number($("#sub").value) + 12, 0, 100); $("#pitch").value = clamp(Number($("#pitch").value) + 3, 0, 48); }
    if (shape === "punchier") { $("#punch").value = clamp(Number($("#punch").value) + 18, 0, 100); $("#attack").value = 1; $("#drive").value = clamp(Number($("#drive").value) + 5, 0, 100); }
    if (shape === "melodic") { $("#glide").value = 160; $("#fm-index").value = 1.1; generateGroove(7); }
    if (shape === "sgija") loadPreset(presets.find((preset) => preset.name === "Sgija Destroyer"));
    if (shape === "private") loadPreset(presets.find((preset) => preset.name === "Private School Piano"));
    if (shape === "simplify") { $("#filter").value = 2400; $("#fm-index").value = 1.3; $("#drive").value = 3; }
    if (!["sgija", "private", "melodic"].includes(shape)) {
      parameterIds.forEach((id) => { state.preset[parameterMap[id]] = Number($(`#${id}`).value); });
      state.currentPreset = "Custom · " + button.textContent.trim();
    }
    refreshControls(); renderPresets(); saveLocal(); setStatus(`${button.textContent.trim()} voice shape applied`);
  }));
  $("#crazy-mix").addEventListener("input", () => { $("#crazy-value").value = `${$("#crazy-mix").value}%`; refreshControls(); });
  $$(".fx-buttons button").forEach((button) => button.addEventListener("click", () => fireFx(button.dataset.fx)));
  $("#command-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const text = $("#command-input").value.trim();
    if (!text) return;
    if (parseCommand(text)) setStatus(`Command applied: ${text}`);
    else commandFeedback.textContent = "TRY: DEEPER · PUNCHIER · MORE GLIDE · SGIJA · PRIVATE SCHOOL · CALL & RESPONSE · VARIATION";
  });
  $("#help-button").addEventListener("click", () => $("#help-dialog").showModal());
  $("#help-dialog").addEventListener("click", (event) => { if (event.target === $("#help-dialog")) $("#help-dialog").close(); });
  document.addEventListener("keydown", (event) => {
    if (event.target.matches("input,select,textarea") || $("#help-dialog").open) return;
    if (event.code === "Space") { event.preventDefault(); startPlayback(); return; }
    const index = padKeys.indexOf(event.key.toLowerCase());
    if (index >= 0) { event.preventDefault(); triggerPad(index); }
  });
  $$(".control-row input,.knob-control input").forEach((input) => input.addEventListener("input", refreshControls));
  window.addEventListener("beforeunload", saveLocal);
}
init();
