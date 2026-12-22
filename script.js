const c = view.getContext("2d");
let audioContext,
  analyser,
  playing = false,
  accentColor = "#69ebff";
for (const [color, title] of [
  ["#69ebff", "Ice blue"],
  ["#ac99ff", "Violet"],
  ["#ff9366", "Coral"],
]) {
  let b = document.createElement("button");
  b.className = "sw";
  b.style.background = color;
  b.ariaLabel = title;
  b.setAttribute("aria-pressed", color === accentColor);
  b.onclick = () => {
    accentColor = color;
    for (const s of colors.children) s.setAttribute("aria-pressed", s === b);
  };
  colors.append(b);
}
let beats = [],
  clip = null,
  node = null,
  offset = 0,
  epoch = 0,
  loading = false,
  version = 0;
function clock() {
  return playing ? audioContext.currentTime - epoch : offset;
}
function state(on) {
  playing = on;
  play.textContent = on ? "Ⅱ" : "▶";
  play.ariaLabel = on ? "Pause" : "Play";
  document.querySelector("#status").textContent = on ? "PLAYING" : "● PAUSED";
}
function stop() {
  offset = clock();
  if (node) {
    node.onended = null;
    node.stop();
    node = null;
  }
  state(false);
}
async function prepareAudio() {
  if (!audioContext) {
    audioContext = new AudioContext();
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    analyser.connect(audioContext.destination);
  }
  await audioContext.resume();
}
async function start() {
  if (playing || loading) return;
  await prepareAudio();
  if (playing || loading) return;
  epoch = audioContext.currentTime - offset;
  state(true);
  node = audioContext.createBufferSource();
  node.buffer = clip;
  node.connect(analyser);
  node.onended = () => {
    node = null;
    offset = 0;
    state(false);
  };
  node.start(0, offset);
}
// Compare short windows of audio to find sudden increases in energy.
async function detectBeatTimes(buf, id) {
  let samples = buf.getChannelData(0),
    sr = buf.sampleRate,
    hop = Math.round(sr * 0.01),
    events = [0],
    low = 0,
    prev = 0,
    avg = 0,
    oldFlux = 0,
    older = 0,
    gate = 0;
  for (let i = 0; i < samples.length; i += hop) {
    let e = 0;
    for (let j = i; j < Math.min(samples.length, i + hop); j += 2) {
      low += 0.08 * (samples[j] - low);
      e += low * low + 0.14 * samples[j] * samples[j];
    }
    let level = Math.log1p(140 * Math.sqrt(e / hop)),
      flux = Math.max(0, level - prev),
      t = (i - hop) / sr;
    if (
      oldFlux > older &&
      oldFlux >= flux &&
      oldFlux > gate &&
      t - events.at(-1) > 0.24 &&
      t < buf.duration - 0.08
    )
      events.push(t);
    gate = Math.max(0.055, avg * 1.7);
    avg += 0.04 * (flux - avg);
    older = oldFlux;
    oldFlux = flux;
    prev = level;
    if (Math.round(i / hop) % 2000 === 0) {
      await new Promise((r) => setTimeout(r, 0));
      if (id !== version) return [];
    }
  }
  events.push(buf.duration);
  return events;
}
async function load(f) {
  if (!f) return;
  let id = ++version;
  stop();
  loading = true;
  document.querySelector("#status").textContent = "Finding the beats…";
  try {
    await prepareAudio();
    let b = await audioContext.decodeAudioData(await f.arrayBuffer()),
      map = await detectBeatTimes(b, id);
    if (id !== version) return;
    clip = b;
    beats = map;
    offset = 0;
    loading = false;
    source.textContent = f === preview ? "30-second preview" : "Your song";
    nameEl.textContent = f.name;
    await start();
  } catch {
    if (id === version) {
      loading = false;
      document.querySelector("#status").textContent = "Could not read audio";
    }
  }
}
const preview = {
  name: "I Like Me Better · Lauv",
  async arrayBuffer() {
    const r = await fetch(
      "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/12/49/cc/1249cc81-a570-f4fe-ad01-c9d9fddf5601/mzaf_10704657862018478118.plus.aac.p.m4a",
    );
    if (!r.ok) throw Error();
    return r.arrayBuffer();
  },
};
play.onclick = () =>
  loading ? undefined : playing ? stop() : clip ? start() : load(preview);
upload.onclick = () => file.click();
file.onchange = () => load(file.files[0]);
document.ondragover = (e) => e.preventDefault();
document.ondrop = (e) => {
  e.preventDefault();
  load(e.dataTransfer.files[0]);
};
const spectrum = new Uint8Array(1024);
const keyboardRows = [
  ["CTRL", "WIN", "ALT", "SPACE", "ALT", "FN", "←", "↓", "→"],
  ["SHIFT", "Z", "X", "C", "V", "B", "N", "M", ",", ".", "/", "SHIFT"],
  ["CAPS", "A", "S", "D", "F", "G", "H", "J", "K", "L", ";", "ENTER"],
  ["TAB", "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "[", "]"],
  ["ESC", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "−", "=", "DEL"],
];

// Lay out the keyboard once. Only the height of each key changes during playback.
const keys = [];
keyboardRows.forEach((row, rowIndex) => {
  const widths = row.map((label) => {
    if (label === "SPACE") return 5;
    return label.length === 1 ? 1 : 1.45;
  });
  const unit = 14 / widths.reduce((sum, width) => sum + width, 0);
  let x = -7;
  row.forEach((label, column) => {
    keys.push({
      label,
      x,
      width: widths[column] * unit - 0.09,
      z: rowIndex * 0.94 - 2.32,
      bin: Math.round(2 ** (1 + (8 * (x + 7)) / 14)),
      response: 0.65 + 0.35 * Math.cos(rowIndex * 1.8 + column),
      lift: 0,
    });
    x += widths[column] * unit;
  });
});

function drawDesk(w, h) {
  let wood = c.createLinearGradient(0, 0, w * 0.45, h);
  wood.addColorStop(0, "#997452");
  wood.addColorStop(0.5, "#b39169");
  wood.addColorStop(1, "#735438");
  c.fillStyle = wood;
  c.fillRect(0, 0, w, h);
  for (let k = -55; k < h / 3 + 100; k++) {
    let f = Math.sin(k * 48.29);
    c.strokeStyle = "rgba(62,37,19," + (0.033 + 0.042 * Math.abs(f)) + ")";
    c.lineWidth = 1 + Math.abs(f) * 2;
    c.beginPath();
    c.moveTo(0, k * 4);
    c.bezierCurveTo(
      w * 0.25,
      k * 4 - w * 0.09 + f * 12,
      w * 0.64,
      k * 4 - w * 0.19,
      w,
      k * 4 - w * 0.31,
    );
    c.stroke();
  }
}

function draw() {
  let w = view.clientWidth,
    h = view.clientHeight,
    d = Math.min(devicePixelRatio, 2);
  if (view.width !== Math.round(w * d) || view.height !== Math.round(h * d)) {
    view.width = Math.round(w * d);
    view.height = Math.round(h * d);
  }
  c.setTransform(d, 0, 0, d, 0, 0);

  // Use the sound reaching the speakers to place the ball.
  let stamp =
    playing && audioContext.getOutputTimestamp
      ? audioContext.getOutputTimestamp()
      : null;
  let audible =
    stamp && stamp.performanceTime > 0
      ? stamp.contextTime +
        (performance.now() - stamp.performanceTime) / 1000 -
        epoch
      : clock();
  let t = Math.max(0, Math.min(clock(), audible)),
    i = Math.floor(t / 0.51);
  if (clip) {
    let l = 0,
      r = beats.length - 1;
    while (l + 1 < r) {
      let m = (l + r) >> 1;
      if (beats[m] <= t) l = m;
      else r = m;
    }
    i = l;
  }
  let at = (n) => (clip ? beats[n] : n * 0.51),
    u = Math.max(0, Math.min(1, (t - at(i)) / (at(i + 1) - at(i))));
  drawDesk(w, h);
  let scale = Math.min(w / 18, h / 10.8),
    projectPoint = (x, z, y) => [
      w * 0.5 + scale * (x - 0.47 * z),
      h * 0.56 + scale * (-0.32 * x - 0.75 * z - y),
    ];
  function fillPolygon(v, color) {
    c.beginPath();
    v.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  function box(x, z, a, b, y, depth, top, front, side, inset = 0) {
    let corners = (Y, I) => [
        projectPoint(x + I, z + I, Y),
        projectPoint(x + a - I, z + I, Y),
        projectPoint(x + a - I, z + b - I, Y),
        projectPoint(x + I, z + b - I, Y),
      ],
      v = corners(y, inset),
      q = corners(y - depth, 0);
    fillPolygon([v[0], v[1], q[1], q[0]], front);
    fillPolygon([v[1], v[2], q[2], q[1]], side);
    fillPolygon(v, top);
  }
  c.save();
  c.shadowColor = "#382a20";
  c.shadowBlur = scale * 0.34;
  c.shadowOffsetY = scale * 0.24;
  box(-7.38, -2.65, 14.8, 5.3, -0.05, 0.45, "#47433d", "#272624", "#36332f");
  c.restore();
  box(-7.2, -2.48, 14.44, 4.97, 0, 0.1, "#292927", "#514b40", "#383834");
  if (playing) analyser.getByteFrequencyData(spectrum);
  else spectrum.fill(0);

  for (const key of keys) {
    const volume = spectrum[key.bin] / 255;
    key.lift = volume ** 2 * key.response * (0.42 + gain.value * 0.011);
  }
  let target = (n) => keys[(n * 11 + 19) % keys.length],
    current = target(i),
    next = target(i + 1),
    point = (k) => projectPoint(k.x + k.width / 2, k.z + 0.4, 0.4 + k.lift);
  for (let j = keys.length - 1; j >= 0; j--) {
    let { x, z, width, label, lift } = keys[j],
      hot = lift > 0.17 || (playing && keys[j] === current && u < 0.22),
      base = 0.4 + lift;
    if (lift > 0.05)
      box(
        x + width * 0.35,
        z + 0.24,
        width * 0.3,
        0.32,
        base - 0.23,
        base - 0.23,
        "#888078",
        "#514b45",
        "#252320",
      );
    c.save();
    if (hot) {
      c.shadowColor = "#ffb649";
      c.shadowBlur = scale * 0.27;
    }
    box(
      x,
      z,
      width,
      0.84,
      base,
      0.28,
      hot ? "#fff1bf" : "#e6dfce",
      hot ? "#dd9c52" : "#afa594",
      hot ? "#a06f39" : "#81796c",
      0.055,
    );
    c.restore();
    let [tx, ty] = projectPoint(x + width * 0.45, z + 0.45, base);
    c.save();
    c.translate(tx, ty);
    c.rotate(-0.31);
    c.font = "bold " + Math.max(4, scale * 0.13) + "px monospace";
    c.textAlign = "center";
    c.fillStyle = "#494239";
    c.fillText(label, 0, 0);
    c.restore();
  }
  drawBall(point(current), point(next), u, scale, t - at(i));
  requestAnimationFrame(draw);
}
function drawBall(from, to, progress, scale, elapsed) {
  const xBall = from[0] * (1 - progress) + to[0] * progress,
    ground = from[1] * (1 - progress) + to[1] * progress,
    air = 4 * progress * (1 - progress) * scale * (1.25 + gain.value * 0.009),
    radius = scale * 0.21;
  let landingCompression = playing
    ? 0.12 * Math.max(0, 1 - elapsed / 0.085)
    : 0;
  c.save();
  c.translate(xBall, ground - air - radius * (1 - landingCompression));
  c.scale(1 + landingCompression, 1 - landingCompression);
  let metal = c.createRadialGradient(
    -radius * 0.38,
    -radius * 0.47,
    radius * 0.03,
    0,
    0,
    radius,
  );
  metal.addColorStop(0, "#fffdfa");
  metal.addColorStop(0.16, "#ebefff");
  metal.addColorStop(0.44, "#8c9eb5");
  metal.addColorStop(0.57, "#53637c");
  metal.addColorStop(0.61, "#323748");
  metal.addColorStop(0.84, "#435365");
  metal.addColorStop(0.95, accentColor);
  metal.addColorStop(1, "#303745");
  c.fillStyle = metal;
  c.beginPath();
  c.arc(0, 0, radius, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

draw();
