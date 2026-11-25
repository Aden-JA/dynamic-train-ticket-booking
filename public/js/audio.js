// Web Audio API Synthesizer for Train Sound Effects (100% offline, zero external assets)
let audioCtx = null;
let isAudioEnabled = true;

function initAudio() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) {
      audioCtx = new AudioContext();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

// Play Indian Railways 4-tone station announcement chime (C5 -> E5 -> G5 -> C6)
function playStationChime() {
  if (!isAudioEnabled) return;
  initAudio();
  if (!audioCtx) return;

  const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
  const startTime = audioCtx.currentTime;

  notes.forEach((freq, idx) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, startTime + idx * 0.22);

    gain.gain.setValueAtTime(0, startTime + idx * 0.22);
    gain.gain.linearRampToValueAtTime(0.3, startTime + idx * 0.22 + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + idx * 0.22 + 0.45);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(startTime + idx * 0.22);
    osc.stop(startTime + idx * 0.22 + 0.5);
  });
}

// Play pleasant high-pitched success chime for verified seat
function playSuccessBeep() {
  if (!isAudioEnabled) return;
  initAudio();
  if (!audioCtx) return;

  const startTime = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "triangle";
  osc.frequency.setValueAtTime(880, startTime); // A5
  osc.frequency.exponentialRampToValueAtTime(1760, startTime + 0.15); // A6

  gain.gain.setValueAtTime(0.2, startTime);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.start(startTime);
  osc.stop(startTime + 0.4);
}

// Play buzzer for error or vacant missed seat alert
function playAlertBuzz() {
  if (!isAudioEnabled) return;
  initAudio();
  if (!audioCtx) return;

  const startTime = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(220, startTime);
  osc.frequency.setValueAtTime(160, startTime + 0.15);

  gain.gain.setValueAtTime(0.25, startTime);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.4);

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.start(startTime);
  osc.stop(startTime + 0.45);
}

// Train whistle sound
function playTrainWhistle() {
  if (!isAudioEnabled) return;
  initAudio();
  if (!audioCtx) return;

  const startTime = audioCtx.currentTime;
  [587.33, 739.99].forEach((freq) => { // D5 & F#5 dual-tone whistle
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.05, startTime);
    gain.gain.linearRampToValueAtTime(0.2, startTime + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 1.2);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(startTime);
    osc.stop(startTime + 1.3);
  });
}

function toggleAudio() {
  isAudioEnabled = !isAudioEnabled;
  return isAudioEnabled;
}
