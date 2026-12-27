const instruments = [
  { id: "kick", name: "KICK", type: "LOW END", icon: "◉", color: "#ff634e", steps: [0, 4, 8, 12] },
  { id: "snare", name: "SNARE", type: "BACKBEAT", icon: "▣", color: "#f6b94b", steps: [4, 12] },
  { id: "hat", name: "CLOSED HAT", type: "TIMEKEEPER", icon: "✳", color: "#9bcf91", steps: [0, 2, 4, 6, 8, 10, 12, 14] },
  { id: "clap", name: "CLAP", type: "ACCENT", icon: "✦", color: "#bba5ff", steps: [4, 12] },
];

const tracksContainer = document.querySelector("#tracks");
const playButton = document.querySelector("#play-button");
const playLabel = document.querySelector("#play-label");
const tempoInput = document.querySelector("#tempo");
const tempoValue = document.querySelector("#tempo-value");
const status = document.querySelector("#status");
const stepButtons = [];
const stepNumbers = document.querySelector(".step-numbers");

for (let step = 1; step <= 16; step += 1) {
  const number = document.createElement("span");
  number.textContent = String(step).padStart(2, "0");
  stepNumbers.append(number);
}

for (const instrument of instruments) {
  const row = document.createElement("div");
  row.className = "track-row";
  row.dataset.track = instrument.id;
  row.style.setProperty("--track-color", instrument.color);

  const info = document.createElement("div");
  info.className = "track-info";
  info.innerHTML = `<span class="track-icon" aria-hidden="true">${instrument.icon}</span><span><span class="track-name">${instrument.name}</span><span class="track-type">${instrument.type}</span></span>`;

  const grid = document.createElement("div");
  grid.className = "step-grid";
  const buttons = [];

  for (let step = 0; step < 16; step += 1) {
    const button = document.createElement("button");
    const active = instrument.steps.includes(step);
    button.type = "button";
    button.className = `step${active ? " is-active" : ""}${step > 0 && step % 4 === 0 ? " beat-start" : ""}`;
    button.setAttribute("aria-label", `${instrument.name}, step ${step + 1}${active ? ", on" : ", off"}`);
    button.setAttribute("aria-pressed", String(active));
    button.addEventListener("click", () => {
      button.classList.toggle("is-active");
      const isActive = button.classList.contains("is-active");
      button.setAttribute("aria-pressed", String(isActive));
      button.setAttribute("aria-label", `${instrument.name}, step ${step + 1}${isActive ? ", on" : ", off"}`);
    });
    buttons.push(button);
    grid.append(button);
  }

  info.addEventListener("click", () => playSound(instrument.id, audioContext?.currentTime ?? 0));
  info.setAttribute("role", "button");
  info.setAttribute("tabindex", "0");
  info.setAttribute("aria-label", `Preview ${instrument.name}`);
  info.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      playSound(instrument.id, audioContext?.currentTime ?? 0);
    }
  });

  row.append(info, grid);
  tracksContainer.append(row);
  stepButtons.push(buttons);
}

let audioContext;
let masterGain;
let isPlaying = false;
let nextStep = 0;
let nextStepTime = 0;
let timerId;
let generation = 0;
const lookaheadMs = 25;
const scheduleAheadSeconds = 0.1;

function getAudioContext() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      status.textContent = "THIS BROWSER DOES NOT SUPPORT WEB AUDIO.";
      return null;
    }
    audioContext = new AudioContextClass();
    masterGain = audioContext.createGain();
    masterGain.gain.value = 0.7;
    masterGain.connect(audioContext.destination);
  }
  return audioContext;
}

function playSound(id, time) {
  const context = getAudioContext();
  if (!context) return;
  if (context.state === "suspended") context.resume();

  if (id === "kick") {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(150, time);
    oscillator.frequency.exponentialRampToValueAtTime(42, time + 0.13);
    gain.gain.setValueAtTime(0.9, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.35);
    oscillator.connect(gain).connect(masterGain);
    oscillator.start(time);
    oscillator.stop(time + 0.36);
    return;
  }

  const bufferSize = context.sampleRate * (id === "hat" ? 0.045 : 0.2);
  const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < bufferSize; index += 1) data[index] = Math.random() * 2 - 1;

  const noise = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  noise.buffer = buffer;
  filter.type = id === "hat" ? "highpass" : "bandpass";
  filter.frequency.value = id === "hat" ? 7500 : id === "clap" ? 1800 : 1400;
  gain.gain.setValueAtTime(id === "hat" ? 0.28 : 0.48, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + (id === "hat" ? 0.045 : id === "clap" ? 0.16 : 0.22));
  noise.connect(filter).connect(gain).connect(masterGain);
  noise.start(time);
}

function scheduleStep(step, time, runGeneration) {
  instruments.forEach((instrument, trackIndex) => {
    if (stepButtons[trackIndex][step].classList.contains("is-active")) {
      playSound(instrument.id, time);
      const row = tracksContainer.children[trackIndex];
      row.classList.add("is-playing");
      window.setTimeout(() => row.classList.remove("is-playing"), Math.max(0, (time - audioContext.currentTime) * 1000 + 100));
    }
  });

  const delay = Math.max(0, (time - audioContext.currentTime) * 1000);
  window.setTimeout(() => {
    if (isPlaying && runGeneration === generation) {
      document.querySelectorAll(".step.is-current").forEach((button) => button.classList.remove("is-current"));
      for (const buttons of stepButtons) buttons[step].classList.add("is-current");
    }
  }, delay);
}

function scheduler() {
  while (nextStepTime < audioContext.currentTime + scheduleAheadSeconds) {
    scheduleStep(nextStep, nextStepTime, generation);
    nextStep = (nextStep + 1) % 16;
    nextStepTime += 60 / Number(tempoInput.value) / 4;
  }
}

async function startPlayback() {
  const context = getAudioContext();
  if (!context) return;
  await context.resume();
  generation += 1;
  isPlaying = true;
  nextStep = 0;
  nextStepTime = context.currentTime + 0.05;
  playButton.classList.add("is-playing");
  playButton.setAttribute("aria-label", "Stop pattern");
  playLabel.textContent = "STOP BEAT";
  status.textContent = "NOW PLAYING — TAP ANY STEP TO CHANGE THE GROOVE.";
  scheduler();
  timerId = window.setInterval(scheduler, lookaheadMs);
}

function stopPlayback() {
  isPlaying = false;
  generation += 1;
  window.clearInterval(timerId);
  document.querySelectorAll(".step.is-current").forEach((button) => button.classList.remove("is-current"));
  document.querySelectorAll(".track-row.is-playing").forEach((row) => row.classList.remove("is-playing"));
  playButton.classList.remove("is-playing");
  playButton.setAttribute("aria-label", "Play pattern");
  playLabel.textContent = "PLAY BEAT";
  status.textContent = "YOUR BEAT IS READY WHEN YOU ARE.";
}

playButton.addEventListener("click", () => {
  if (isPlaying) stopPlayback();
  else startPlayback();
});

tempoInput.addEventListener("input", () => {
  tempoValue.value = tempoInput.value;
  tempoInput.style.setProperty("--range-progress", `${((Number(tempoInput.value) - 60) / 120) * 100}%`);
});

document.querySelector("#clear-button").addEventListener("click", () => {
  for (const buttons of stepButtons) {
    for (const button of buttons) {
      button.classList.remove("is-active");
      button.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-label", button.getAttribute("aria-label").replace(", on", ", off"));
    }
  }
  status.textContent = "PATTERN CLEARED. START FRESH.";
});

document.querySelector("#random-button").addEventListener("click", () => {
  const probabilities = [0.28, 0.2, 0.58, 0.16];
  stepButtons.forEach((buttons, trackIndex) => {
    buttons.forEach((button, step) => {
      const active = Math.random() < probabilities[trackIndex];
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
      button.setAttribute("aria-label", `${instruments[trackIndex].name}, step ${step + 1}${active ? ", on" : ", off"}`);
    });
  });
  status.textContent = "A NEW GROOVE, FRESH OFF THE PRESS.";
});

tempoInput.style.setProperty("--range-progress", `${((Number(tempoInput.value) - 60) / 120) * 100}%`);
