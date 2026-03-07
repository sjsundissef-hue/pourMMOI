// ==========================================
// === SONS ET VIBRATIONS ===
// ==========================================

const AudioCtx = window.AudioContext || window.webkitAudioContext;
const ctx = AudioCtx ? new AudioCtx() : null;

let selectionBuffer = null;
let successBuffer = null;
let enabled = localStorage.getItem("wb_soundEnabled") !== "false";

// Déverrouillage iOS : le contexte audio doit être resumed dans un vrai touch event
document.addEventListener('touchstart', function unlockIOS() {
  if (ctx && ctx.state === 'suspended') ctx.resume();
  document.removeEventListener('touchstart', unlockIOS);
}, { capture: true, passive: true });

async function loadBuffer(url) {
  const response = await fetch(url);
  const arrayBuffer = await response.arrayBuffer();
  return ctx.decodeAudioData(arrayBuffer);
}

export async function initSounds() {
  if (!ctx) return;
  try {
    [selectionBuffer, successBuffer] = await Promise.all([
      loadBuffer('https://raw.githubusercontent.com/sjsundissef-hue/wordbox-sounds/main/MOT0_020SecondeSELECTION.mp3'),
      loadBuffer('https://raw.githubusercontent.com/sjsundissef-hue/wordbox-sounds/main/MotTROUVE_0_60seconde.mp3')
    ]);
  } catch (e) {
    console.warn('Sons non chargés', e);
  }
}

function playBuffer(buffer, rate = 1.0) {
  if (!enabled || !buffer || !ctx) return;
  if (ctx.state === 'suspended') ctx.resume();
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  source.connect(ctx.destination);
  source.start(0);
}

export function playSelection(stepIndex) {
  const rate = Math.min(1.0 + stepIndex * 0.1, 1.4);
  playBuffer(selectionBuffer, rate);
}

export function playSuccess() {
  playBuffer(successBuffer);
}

export function vibrateSelect() {
  if (!enabled || !navigator.vibrate) return;
  navigator.vibrate(10);
}

export function vibrateSuccess() {
  if (!enabled || !navigator.vibrate) return;
  navigator.vibrate(40);
}

export function vibrateError() {
  if (!enabled || !navigator.vibrate) return;
  navigator.vibrate([50, 30, 50]);
}

export function setSoundEnabled(val) {
  enabled = val;
  localStorage.setItem("wb_soundEnabled", val);
}

export function getSoundEnabled() {
  return enabled;
}
