import * as THREE from 'three';

/* ================= BRAND CONFIG (swap for the client) ================= */
const BRAND = {
  club: 'YOUR CLUB',
  teamUs: 'You / Partner',
  teamCpu: 'Vega / Navarro',
  ctaUrl: '#',
  court: 0x23272f, surround: 0x2b5ccc, lines: 0xffffff,
  postA: 0x1b1f27, postB: 0xc6f432, postC: 0xff3d8b,
  usShirt: 0xf4f6fb, usShorts: 0x1e2a5a,
  cpuShirt: 0xd2283c, cpuShorts: 0x1a1a1a,
  ball: 0xe9ff4a
};

/* ================= SETTINGS ================= */
const S = { diff: 'normal', golden: '1', games: '3', sound: '1', hq: '1' };
try { Object.assign(S, JSON.parse(localStorage.getItem('padel3d') || '{}')); } catch (e) {}
const saveS = () => { try { localStorage.setItem('padel3d', JSON.stringify(S)); } catch (e) {} };

/* ================= CONSTANTS (metres / seconds) ================= */
const CW = 10, CL = 20, NET_Y = 10, NET_H = 0.88, SERVICE = 6.95;
const G = 9.8, TIME_SCALE = 0.8, STEP = 1 / 240;
const E_FLOOR = 0.72, F_FLOOR = 0.86, E_GLASS = 0.74, E_MESH = 0.3;
const QS = new URLSearchParams(location.search);
const AUTOPLAY = QS.has('autoplay');

const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const W = (x, y, z = 0) => new THREE.Vector3(x - 5, z, 10 - y); // game coords to world

/* ================= AUDIO (synthesised) ================= */
let AC = null;
function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
const soundOn = () => S.sound === '1' && AC;
function tone(f, d, type = 'sine', v = .2, delay = 0) { if (!soundOn()) return; const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + .02); }
function noise(d, v = .2, freq = 2000, type = 'bandpass') { if (!soundOn()) return; const t = AC.currentTime, n = Math.floor(AC.sampleRate * d), b = AC.createBuffer(1, n, AC.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = AC.createBufferSource(); s.buffer = b; const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = AC.createGain(); g.gain.value = v; s.connect(f).connect(g).connect(AC.destination); s.start(t); }
const SFX = {
  hit: (p = 1) => { noise(.05, .35 * p, 1500); tone(230, .07, 'triangle', .16 * p); },
  bounce: () => tone(140, .05, 'sine', .1),
  glass: () => { tone(1200, .14, 'sine', .11); tone(1850, .09, 'sine', .05); noise(.04, .1, 4200, 'highpass'); },
  mesh: () => { noise(.24, .22, 3000, 'highpass'); tone(85, .1, 'square', .04); },
  chime: () => { tone(880, .16, 'sine', .14); tone(1320, .24, 'sine', .11, .11); },
  lose: () => { tone(330, .15, 'triangle', .13); tone(220, .24, 'triangle', .11, .11); },
  fault: () => tone(170, .22, 'sawtooth', .07),
  perfect: () => { tone(1500, .08, 'sine', .08); tone(2250, .12, 'sine', .06, .05); }
};

/* ================= RENDERER / SCENE ================= */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x0d1426);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0d1426, 40, 80);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);

scene.add(new THREE.HemisphereLight(0xe8efff, 0x1a2140, 1.35));
const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(-6, 20, 8); scene.add(sun);
const fill = new THREE.DirectionalLight(0xbcd2ff, .5); fill.position.set(8, 10, -12); scene.add(fill);

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4; return t;
}
function scaleUV(geo, sx, sy) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy); return geo; }

/* --- textures --- */
const turfTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#' + BRAND.court.toString(16).padStart(6, '0'); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { const v = Math.random() * 30 - 15; g.fillStyle = `rgba(${128 + v},${128 + v},${140 + v},0.06)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
}, true);
const wireTex = canvasTex(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(30,34,44,0.95)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
  g.strokeStyle = 'rgba(70,78,96,0.9)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
}, true);
const netTex = canvasTex(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(20,20,24,0.9)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
}, true);
const blobTex = canvasTex(64, 64, (g, w, h) => {
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,0.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h);
});
const bannerTex = canvasTex(1024, 128, (g, w, h) => {
  g.fillStyle = '#1b3fa8'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c6f432'; g.font = 'italic 900 78px system-ui,sans-serif'; g.textBaseline = 'middle';
  for (let x = 20; x < w; x += 520) g.fillText(BRAND.club, x, h / 2 + 4);
});
const hallTex = canvasTex(512, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#dfe5ef'); gr.addColorStop(.62, '#c7cfdd'); gr.addColorStop(.63, '#1d3a8f'); gr.addColorStop(1, '#16307a');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(30,40,70,.75)'; for (let x = 10; x < w; x += 42) g.fillRect(x, 40, 30, 52);
  g.fillStyle = '#c6f432'; g.font = 'italic 900 22px system-ui'; g.fillText(BRAND.club, 30, 215);
});

/* --- materials --- */
const M = {
  turf: new THREE.MeshStandardMaterial({ map: turfTex, roughness: .95 }),
  surround: new THREE.MeshStandardMaterial({ color: BRAND.surround, roughness: .9 }),
  line: new THREE.MeshBasicMaterial({ color: BRAND.lines }),
  glass: new THREE.MeshStandardMaterial({ color: 0xcfeaff, transparent: true, opacity: .13, roughness: .05, metalness: .2, depthWrite: false, side: THREE.DoubleSide }),
  glassEdge: new THREE.LineBasicMaterial({ color: 0xdff3ff, transparent: true, opacity: .45 }),
  wire: new THREE.MeshStandardMaterial({ map: wireTex, transparent: true, alphaTest: .3, side: THREE.DoubleSide, roughness: .6 }),
  postA: new THREE.MeshStandardMaterial({ color: BRAND.postA, roughness: .5, metalness: .4 }),
  postB: new THREE.MeshStandardMaterial({ color: BRAND.postB, roughness: .5 }),
  postC: new THREE.MeshStandardMaterial({ color: BRAND.postC, roughness: .5 }),
  net: new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: .2, side: THREE.DoubleSide }),
  white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .6 }),
  blob: new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }),
  hall: new THREE.MeshStandardMaterial({ map: hallTex, roughness: .9 }),
  banner: new THREE.MeshStandardMaterial({ map: bannerTex, roughness: .8 }),
  bench: new THREE.MeshStandardMaterial({ color: 0xd98b3a, roughness: .8 })
};

/* ================= VENUE ================= */
const venue = new THREE.Group(); scene.add(venue);
function plane(w, h, mat, pos, rot) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.copy(pos); if (rot) m.rotation.set(...rot); venue.add(m); return m; }
function box(w, h, d, mat, pos) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.copy(pos); venue.add(m); return m; }

// floors
plane(70, 70, M.surround, new THREE.Vector3(0, -0.01, 0), [-Math.PI / 2, 0, 0]);
const turfGeo = scaleUV(new THREE.PlaneGeometry(CW, CL), 6, 12);
const turf = new THREE.Mesh(turfGeo, M.turf); turf.rotation.x = -Math.PI / 2; venue.add(turf);
// lines (5cm)
const LW = 0.05;
function lineSeg(x1, y1, x2, y2) { const a = W(x1, y1), b = W(x2, y2); const len = a.distanceTo(b); const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 === x2 ? LW : len + LW, x1 === x2 ? len + LW : LW), M.line); m.rotation.x = -Math.PI / 2; m.position.set((a.x + b.x) / 2, .005, (a.z + b.z) / 2); venue.add(m); }
lineSeg(0, NET_Y - SERVICE, CW, NET_Y - SERVICE); lineSeg(0, NET_Y + SERVICE, CW, NET_Y + SERVICE);
lineSeg(5, NET_Y - SERVICE, 5, NET_Y + SERVICE);
lineSeg(5, NET_Y - SERVICE, 5, NET_Y - SERVICE - 0.2); lineSeg(5, NET_Y + SERVICE, 5, NET_Y + SERVICE + 0.2);

// glass and mesh panels
function glassPanel(x1, y1, x2, y2, z0, z1, edges = true) {
  const a = W(x1, y1, z0), b = W(x2, y2, z1); const w = Math.hypot(b.x - a.x, b.z - a.z), h = z1 - z0;
  const g = new THREE.PlaneGeometry(w, h); const m = new THREE.Mesh(g, M.glass);
  m.position.set((a.x + b.x) / 2, (z0 + z1) / 2, (a.z + b.z) / 2); if (x1 === x2) m.rotation.y = Math.PI / 2; venue.add(m);
  if (!edges) return;
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), M.glassEdge); e.position.copy(m.position); e.rotation.copy(m.rotation); venue.add(e);
}
function meshPanel(x1, y1, x2, y2, z0, z1) {
  const a = W(x1, y1, z0), b = W(x2, y2, z1); const w = Math.hypot(b.x - a.x, b.z - a.z), h = z1 - z0;
  const g = scaleUV(new THREE.PlaneGeometry(w, h), w * 9, h * 9); const m = new THREE.Mesh(g, M.wire);
  m.position.set((a.x + b.x) / 2, (z0 + z1) / 2, (a.z + b.z) / 2); if (x1 === x2) m.rotation.y = Math.PI / 2; venue.add(m);
}
function post(x, y, h, mat = M.postA, r = .05) { const m = new THREE.Mesh(new THREE.BoxGeometry(r * 2, h, r * 2), mat); const p = W(x, y, h / 2); m.position.copy(p); venue.add(m); }
// back walls: glass to 3 m, mesh 3 to 4 m
for (const y of [0, CL]) {
  const near = y === 0;
  for (let i = 0; i < 4; i++) glassPanel(i * 2.5, y, (i + 1) * 2.5, y, 0, 3, !near);
  if (!near) meshPanel(0, y, CW, y, 3, 4);
  for (let i = 0; i <= 4; i++) if (!near || i === 0 || i === 4) post(i * 2.5, y, 4, M.postA, .04);
}
// side walls: glass 0 to 2 m (3 m high), glass 2 to 4 m (2 m high, mesh above), mesh middle
for (const x of [0, CW]) {
  for (const [ya, yb] of [[0, 2], [CL - 2, CL]]) glassPanel(x, ya, x, yb, 0, 3);
  for (const [ya, yb] of [[2, 4], [CL - 4, CL - 2]]) { glassPanel(x, ya, x, yb, 0, 2); meshPanel(x, ya, x, yb, 2, 3); }
  for (let y = 4; y < CL - 4; y += 2) meshPanel(x, y, x, y + 2, 0, 3);
  for (let y = 0; y <= CL; y += 2) post(x, y, y === 0 || y === CL ? 4 : 3, (y === 4 || y === 16) ? M.postB : (y === 10 ? M.postC : M.postA), .045);
  // top rail
  const rail = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, CL), M.postA); rail.position.set(x - 5, 3, 0); venue.add(rail);
}
// net
{
  const g = scaleUV(new THREE.PlaneGeometry(CW, NET_H), CW * 12, NET_H * 12);
  const n = new THREE.Mesh(g, M.net); n.position.copy(W(5, NET_Y, NET_H / 2)); venue.add(n);
  const band = new THREE.Mesh(new THREE.BoxGeometry(CW, .06, .03), M.white); band.position.copy(W(5, NET_Y, NET_H)); venue.add(band);
  for (const x of [-.1, CW + .1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.0), M.postB); p.position.copy(W(x, NET_Y, .5)); venue.add(p); }
}
// hall dressing
const hall = new THREE.Mesh(new THREE.PlaneGeometry(64, 16), M.hall); hall.position.set(0, 8, -26); venue.add(hall);
for (const sx of [-1, 1]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(60, 16), M.hall); s.position.set(sx * 22, 8, -4); s.rotation.y = -sx * Math.PI / 2; venue.add(s); }
for (const y of [-1.2, CL + 1.2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(12, .9, .1), M.banner); b.position.copy(W(5, y, .45)); if (y > 10) b.rotation.y = 0; venue.add(b); }
for (const y of [6, 14]) { const b = box(.45, .45, 2.4, M.bench, W(-1.6, y, .22)); }
// light arcs (curved poles)
for (const [x, y] of [[-2.4, 12], [-2.4, 19], [CW + 2.4, 12], [CW + 2.4, 19]]) {
  const curve = new THREE.QuadraticBezierCurve3(W(x, y, 0), W(x, y, 6.8), W(x < 0 ? x + 1.6 : x - 1.6, y, 7.2));
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, .07, 6), M.postC); venue.add(tube);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(.8, .12, .5), new THREE.MeshBasicMaterial({ color: 0xffffff })); lamp.position.copy(W(x < 0 ? x + 1.6 : x - 1.6, y, 7.1)); venue.add(lamp);
}
// neighbouring court (ambience)
{ const c2 = new THREE.Mesh(new THREE.PlaneGeometry(10, 20), new THREE.MeshStandardMaterial({ color: 0x2445b5, roughness: .9 })); c2.rotation.x = -Math.PI / 2; c2.position.set(-14, .002, 0); venue.add(c2); }

/* ================= PLAYERS ================= */
function capsule(r, len, mat) { return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), mat); }
function makeAthlete(shirt, shorts, skin, hair) {
  const mShirt = new THREE.MeshStandardMaterial({ color: shirt, roughness: .7 });
  const mShorts = new THREE.MeshStandardMaterial({ color: shorts, roughness: .8 });
  const mSkin = new THREE.MeshStandardMaterial({ color: skin, roughness: .7 });
  const mHair = new THREE.MeshStandardMaterial({ color: hair, roughness: .9 });
  const mShoe = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: .6 });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * .1, .9, 0); body.add(hip);
    const leg = capsule(.065, .68, mSkin); leg.position.y = -.42; hip.add(leg);
    const sock = capsule(.068, .1, mShoe); sock.position.y = -.74; hip.add(sock);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(.12, .08, .26), mShoe); shoe.position.set(0, -.86, .05); hip.add(shoe);
    legs.push(hip);
  }
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(.19, .21, .28, 10), mShorts); sh.position.y = .92; body.add(sh);
  const torso = capsule(.17, .36, mShirt); torso.position.y = 1.3; torso.scale.set(1, 1, .78); body.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.115, 14, 10), mSkin); head.position.y = 1.72; body.add(head);
  const hr = new THREE.Mesh(new THREE.SphereGeometry(.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * .55), mHair); hr.position.y = 1.735; hr.rotation.x = .25; body.add(hr);
  // arms
  const armR = new THREE.Group(); armR.position.set(.22, 1.48, 0); body.add(armR);
  const uaR = capsule(.05, .5, mSkin); uaR.position.y = -.3; armR.add(uaR);
  const racket = new THREE.Group(); racket.position.set(0, -.6, 0); armR.add(racket);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.018, .02, .18), M.postA); handle.position.y = -.08; racket.add(handle);
  const rh = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .03, 18), new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: .4 }));
  rh.rotation.x = Math.PI / 2; rh.scale.set(1, 1, 1.22); rh.position.y = -.3; racket.add(rh);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.13, .014, 6, 20), new THREE.MeshStandardMaterial({ color: shirt === BRAND.usShirt ? 0xc6f432 : 0xff3d8b })); rim.scale.set(1, 1.22, 1); rim.position.y = -.3; racket.add(rim);
  const armL = new THREE.Group(); armL.position.set(-.22, 1.48, 0); body.add(armL);
  const uaL = capsule(.05, .5, mSkin); uaL.position.y = -.3; armL.add(uaL);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), M.blob); blob.rotation.x = -Math.PI / 2; blob.position.y = .01; blob.scale.set(.9, .9, 1); root.add(blob);
  scene.add(root);
  return { root, body, legs, armR, armL, racket };
}

const P = [];
function addPlayer(team, slot, human, look) {
  const p = { team, slot, human, x: 5, y: team ? 17 : 3, tx: 5, ty: 3, speed: human ? 7 : (team ? 5.6 : 6.2), swing: 0, swingKind: 'fh', moving: 0, phase: Math.random() * 6, rig: makeAthlete(...look), name: '' };
  P.push(p); return p;
}
const you = addPlayer(0, 'R', true, [BRAND.usShirt, BRAND.usShorts, 0xe9bf9b, 0x6b4a2b]);
const mate = addPlayer(0, 'L', false, [BRAND.usShirt, BRAND.usShorts, 0xc99772, 0x222222]);
const cpuA = addPlayer(1, 'L', false, [BRAND.cpuShirt, BRAND.cpuShorts, 0xe2b48c, 0xc9a25b]);
const cpuB = addPlayer(1, 'R', false, [BRAND.cpuShirt, BRAND.cpuShorts, 0xb98563, 0x2a1d12]);

// human indicator rings
const ringBase = new THREE.Mesh(new THREE.RingGeometry(.42, .47, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85, depthWrite: false }));
ringBase.rotation.x = -Math.PI / 2; scene.add(ringBase);
const arcMat = new THREE.MeshBasicMaterial({ color: 0xc6f432, transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide });
let arcMesh = new THREE.Mesh(new THREE.RingGeometry(.56, .68, 40, 1, 0, .1), arcMat); arcMesh.rotation.x = -Math.PI / 2; scene.add(arcMesh);
let arcLen = -1;
function setArc(len) { if (Math.abs(len - arcLen) < .02) return; arcLen = len; arcMesh.geometry.dispose(); arcMesh.geometry = new THREE.RingGeometry(.56, .68, 40, 1, Math.PI / 2 - len / 2, Math.max(.01, len)); }

/* ================= BALL ================= */
const ball = { x: 5, y: 5, z: 1, vx: 0, vy: 0, vz: 0, live: false };
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(.065, 16, 12), new THREE.MeshStandardMaterial({ color: BRAND.ball, emissive: 0x4a5a00, roughness: .5 }));
scene.add(ballMesh);
const ballBlob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), M.blob); ballBlob.rotation.x = -Math.PI / 2; scene.add(ballBlob);
const TRAIL_N = 14; const trailPos = new Float32Array(TRAIL_N * 3);
const trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xe9ff4a, transparent: true, opacity: .55 })); scene.add(trail);
const trailPts = [];

// impact FX rings
const fx = [];
function addFx(kind, x, y, z) {
  const color = kind === 'glass' ? 0xaee6ff : kind === 'mesh' ? 0xffa53a : kind === 'smash' ? 0xe9ff4a : 0xffffff;
  const m = new THREE.Mesh(new THREE.RingGeometry(.1, .16, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false }));
  m.position.copy(W(x, y, Math.max(.02, z)));
  if (kind === 'dust' || kind === 'smash') m.rotation.x = -Math.PI / 2; else if (Math.abs(x) < .05 || Math.abs(x - CW) < .05 || x <= 0.01 || x >= CW - .01) m.rotation.y = Math.PI / 2;
  scene.add(m); fx.push({ m, t: 0 });
}

/* ================= GAME STATE ================= */
let state = 'menu', mode = 'match', timer = 0, clock = 0;
let pts = [0, 0], games = [0, 0], gameNo = 0, faults = 0;
let rally = null, serveAnim = null, serverP = null;
let teamNet = [false, false];
let stats = {};
let lastShot = { s: 'SERVE', b: 'READY' };
const SERVE_ORDER = [you, cpuA, mate, cpuB];

function newRally(isServe) { rally = { lastHitter: -1, bounces: 0, isServe, wallSinceHit: false, meshSinceHit: false, shot: 'serve', serving: false, handler: [null, null], plan: [null, null], serveBox: null, endMatch: false, second: false }; }
const opp = t => 1 - t;

/* ================= PHYSICS ================= */
function wallType(axis, v, z) {
  if (axis === 'x') { if (v < 2 || v > CL - 2) return 'glass'; if (v < 4 || v > CL - 4) return z < 2 ? 'glass' : 'mesh'; return 'mesh'; }
  return z < 3 ? 'glass' : 'mesh';
}
function physStep(b, dt, ev) {
  const py = b.y;
  b.vz -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if ((py - NET_Y) * (b.y - NET_Y) < 0) {
    const nh = NET_H + Math.abs(b.x - 5) * .008;
    if (b.z < nh) { b.y = py; b.vy *= -.15; b.vx *= .3; ev && ev('net'); }
  }
  if (b.z < 0) { b.z = 0; b.vz = -b.vz * E_FLOOR; b.vx *= F_FLOOR; b.vy *= F_FLOOR; if (b.vz < .6) b.vz = 0; ev && ev('floor'); }
  if (b.x < 0 || b.x > CW) {
    if (b.z > 3) { ev && ev('out'); return; }
    const t = wallType('x', b.y, b.z);
    b.x = b.x < 0 ? -b.x : 2 * CW - b.x;
    if (t === 'glass') { b.vx = -b.vx * E_GLASS; b.vy *= .92; b.vz *= .92; }
    else { b.vx = -b.vx * E_MESH; const r = ev ? Math.random() : .5; b.vy *= .55 + (r - .5) * .7; b.vz = b.vz * .4 + (r - .5) * 1.6; }
    ev && ev('wall', t);
  }
  if (b.y < 0 || b.y > CL) {
    if (b.z > 4) { ev && ev('out'); return; }
    const t = wallType('y', 0, b.z);
    b.y = b.y < 0 ? -b.y : 2 * CL - b.y;
    if (t === 'glass') { b.vy = -b.vy * E_GLASS; b.vx *= .92; b.vz *= .92; }
    else { b.vy = -b.vy * E_MESH; const r = ev ? Math.random() : .5; b.vx = b.vx * .5 + (r - .5) * 2.2; b.vz *= .35; }
    ev && ev('wall', t);
  }
}
function launch(from, tx, ty, T, minNet = 1.05) {
  for (let k = 0; k < 60; k++) {
    const vx = (tx - from.x) / T, vy = (ty - from.y) / T, vz = (0 - from.z + .5 * G * T * T) / T;
    const tn = (NET_Y - from.y) / vy;
    if (tn <= 0 || tn > T) return { vx, vy, vz };
    const zn = from.z + vz * tn - .5 * G * tn * tn;
    if (zn >= minNet) return { vx, vy, vz };
    T += .03;
  }
  return { vx: (tx - from.x) / T, vy: (ty - from.y) / T, vz: (0 - from.z + .5 * G * T * T) / T };
}
const onSide = (team, y, m = 0) => team === 0 ? y < NET_Y - m : y > NET_Y + m;

/* where can player p meet the ball? */
function predictFor(p) {
  const b = { x: ball.x, y: ball.y, z: ball.z, vx: ball.vx, vy: ball.vy, vz: ball.vz };
  let bounced = rally.bounces, out = false, t = 0, fallback = null;
  const ev = e => { if (e === 'floor' && onSide(p.team, b.y)) bounced++; if (e === 'out') out = true; };
  for (let i = 0; i < 260 && !out; i++) {
    physStep(b, 1 / 60, ev); t += 1 / 60;
    if (bounced >= 2) break;
    if (!onSide(p.team, b.y, .3)) continue;
    const reach = Math.hypot(b.x - p.x, b.y - p.y) / p.speed;
    const dNet = Math.abs(b.y - NET_Y);
    if (bounced === 0 && !rally.isServe) {
      if (b.z > 2.05 && b.z < 2.85 && b.vz < 0 && dNet > 2 && dNet < 8.5 && reach <= t + .1) return { x: b.x, y: b.y, z: b.z, t, kind: 'over' };
      if (teamNet[p.team] && b.z > .4 && b.z < 1.7 && dNet < 4.5 && reach <= t + .1) return { x: b.x, y: b.y, z: b.z, t, kind: 'volley' };
    }
    const nearBack = p.team === 0 ? b.y < .7 : b.y > CL - .7;
    if (bounced >= 1 && b.z > .35 && b.z < 1.35 && !nearBack) {
      const r = { x: b.x, y: b.y, z: b.z, t, kind: 'ground' };
      if (reach <= t + .15) return r;
      if (!fallback) fallback = r;
    }
  }
  return fallback;
}

/* ================= RULES ================= */
function onEvent(e, t) {
  if (!ball.live) return;
  const R = rally, hitter = R.lastHitter, recv = opp(hitter);
  const side = ball.y < NET_Y ? 0 : 1;
  if (e === 'floor') {
    SFX.bounce(); addFx('dust', ball.x, ball.y, 0);
    if (R.serving) return;
    if (side === hitter) {
      if (R.bounces === 0) return endPoint(recv, R.isServe ? 'FAULT' : 'OWN SIDE');
      return endPoint(hitter, 'POINT');
    }
    R.bounces++;
    if (R.isServe && R.bounces === 1) {
      const bx = R.serveBox;
      if (!(ball.x >= bx[0] && ball.x <= bx[1] && ball.y >= bx[2] && ball.y <= bx[3])) return serveFault('OUT OF THE BOX');
    }
    if (R.bounces >= 2) return endPoint(hitter, 'DOUBLE BOUNCE');
  } else if (e === 'wall') {
    t === 'glass' ? SFX.glass() : SFX.mesh();
    addFx(t, ball.x, ball.y, ball.z);
    if (R.serving) return;
    R.wallSinceHit = true; if (t === 'mesh') R.meshSinceHit = true;
    if (R.bounces === 0) return R.isServe ? serveFault('WALL BEFORE BOUNCE') : endPoint(recv, 'WALL FIRST');
    if (R.isServe && t === 'mesh') return serveFault('SERVE INTO MESH');
    if (t === 'mesh') toast('MESH!', 'dead bounce', 600, '#ffa53a');
  } else if (e === 'net') {
    SFX.fault();
    if (R.serving) return;
    if (R.isServe) return serveFault('NET');
    endPoint(recv, 'NET');
  } else if (e === 'out') {
    ball.live = false;
    if (R.serving) return;
    if (R.bounces >= 1) endPoint(hitter, 'OUT OF THE CAGE'); else endPoint(recv, 'OUT');
  }
}
function serveFault(why) {
  ball.live = false; faults++; SFX.fault();
  if (faults >= 2) { endPoint(opp(rally.lastHitter), 'DOUBLE FAULT'); return; }
  toast('FAULT', why + ' · second serve', 1100, '#ffa53a');
  state = 'pointOver'; timer = 1.3; rally.second = true;
}
const PL = ['0', '15', '30', '40'];
function endPoint(winner, label) {
  if (state !== 'rally') return;
  ball.live = false; state = 'pointOver'; timer = 1.7;
  stats.longest = Math.max(stats.longest, stats.rallyNow);
  if (mode === 'rally') {
    if (winner === 1) { toast('RALLY OVER', label.toLowerCase(), 1400, '#ff3d8b'); SFX.lose(); rally.endMatch = true; timer = 1.8; return; }
    stats.rallyPts++; toast(label, '+1 point', 1000); SFX.chime(); updateHud(); return;
  }
  pts[winner]++;
  if (winner === 0) stats.won++;
  const golden = S.golden === '1';
  let gameWon = -1;
  if (golden) { if (pts[winner] >= 4) gameWon = winner; }
  else if (pts[winner] >= 4 && pts[winner] - pts[opp(winner)] >= 2) gameWon = winner;
  winner === 0 ? SFX.chime() : SFX.lose();
  if (gameWon >= 0) {
    games[gameWon]++; pts = [0, 0]; gameNo++;
    toast(gameWon === 0 ? 'GAME' : 'GAME CPU', label.toLowerCase(), 1500, gameWon === 0 ? '#c6f432' : '#ff3d8b');
    const need = S.games === '1' ? 1 : 2;
    if (games[gameWon] >= need) { rally.endMatch = true; timer = 2; }
  } else toast(label, winner === 0 ? 'your point' : 'their point', 1200, winner === 0 ? '#c6f432' : '#ff3d8b');
  faults = 0; updateHud();
}

/* ================= SERVE ================= */
const isDeuce = () => mode === 'rally' ? true : (pts[0] + pts[1]) % 2 === 0;
function setupServe() {
  newRally(true);
  teamNet = [false, false];
  const deuce = isDeuce();
  serverP = mode === 'rally' ? cpuA : SERVE_ORDER[gameNo % 4];
  const st = serverP.team, rt = opp(st);
  const mateS = P.find(q => q.team === st && q !== serverP);
  // serving team: server on deuce side (team 0 right, team 1 left)
  const srvRight = st === 0 ? deuce : !deuce;
  serverP.slot = srvRight ? 'R' : 'L'; mateS.slot = srvRight ? 'L' : 'R';
  // receiving team keeps home sides
  you.slot = st === 0 ? you.slot : 'R'; mate.slot = st === 0 ? mate.slot : 'L';
  cpuA.slot = st === 1 ? cpuA.slot : 'L'; cpuB.slot = st === 1 ? cpuB.slot : 'R';
  const sx = srvRight ? 6.6 : 3.4;
  let box;
  if (st === 0) box = srvRight ? [0, 5, NET_Y, NET_Y + SERVICE] : [5, CW, NET_Y, NET_Y + SERVICE];
  else box = srvRight ? [0, 5, NET_Y - SERVICE, NET_Y] : [5, CW, NET_Y - SERVICE, NET_Y];
  rally.serveBox = box;
  const place = (p, x, y) => { p.x = p.tx = x; p.y = p.ty = y; };
  place(serverP, sx, st === 0 ? 1.6 : CL - 1.6);
  place(mateS, srvRight ? 2.6 : 7.4, st === 0 ? 7.3 : CL - 7.3);
  const recvP = P.find(q => q.team === rt && (rt === 0 ? (box[0] >= 5 ? q.slot === 'R' : q.slot === 'L') : (box[0] >= 5 ? q.slot === 'R' : q.slot === 'L')));
  const recvMate = P.find(q => q.team === rt && q !== recvP);
  place(recvP, (box[0] + box[1]) / 2 + (rt === 0 ? .3 : -.3), rt === 0 ? 1.3 : CL - 1.3);
  place(recvMate, recvP.slot === 'R' ? 2.6 : 7.4, rt === 0 ? 3.4 : CL - 3.4);
  teamNet[st] = true;
  ball.x = serverP.x + (st === 0 ? .35 : -.35); ball.y = serverP.y + (st === 0 ? .25 : -.25); ball.z = 1.0;
  ball.vx = ball.vy = ball.vz = 0; ball.live = false; trailPts.length = 0;
  serveAnim = null; state = 'serveWait'; timer = serverP.human ? 0 : .9;
  setShot('SERVE', serverP.team === 0 ? (serverP.human ? 'YOUR SERVE' : 'PARTNER SERVES') : 'RECEIVE');
  setBanner(); updateHud();
}
function startServe() {
  if (state !== 'serveWait' || serveAnim) return;
  serveAnim = { phase: 'drop' }; ball.live = true; rally.serving = true; ball.vz = 0;
}
function executeServe() {
  const box = rally.serveBox, st = serverP.team;
  const tx = box[0] + (box[1] - box[0]) * rnd(.3, .7);
  const ty = st === 0 ? NET_Y + SERVICE - rnd(1, 2.6) : NET_Y - SERVICE + rnd(1, 2.6);
  const v = launch(ball, tx, ty, .95, 1.15);
  const err = Math.random() < (serverP.human ? .04 : .07) ? 1.2 : 1;
  ball.vx = v.vx; ball.vy = v.vy * err; ball.vz = v.vz;
  rally.serving = false; rally.lastHitter = st; rally.bounces = 0; serveAnim = null; state = 'rally';
  swingAnim(serverP, 'serve'); SFX.hit(.8); stats.rallyNow = 0;
  if (!(S.golden === '1' && pts[0] === 3 && pts[1] === 3) && mode !== 'rally') $('banner').classList.remove('on');
  assignHandlers();
}

/* ================= HANDLERS / MOVEMENT ================= */
function assignHandlers() {
  const T = opp(rally.lastHitter);
  const team = P.filter(p => p.team === T);
  let best = null, bestScore = 1e9;
  for (const p of team) {
    const pr = predictFor(p);
    if (!pr) continue;
    let sc = Math.hypot(pr.x - p.x, pr.y - p.y) - (p.human ? 1.2 : 0);
    if (rally.isServe) sc = (p.x > 5) === (pr.x > 5) ? -10 : 10; // receiver on that side takes the serve
    if (sc < bestScore) { bestScore = sc; best = p; }
  }
  rally.handler[T] = best || team[0];
  rally.handler[opp(T)] = null;
  rally.plan[T] = null; replanT = 0;
}
let replanT = 0;
function formation(p) {
  const net = teamNet[p.team];
  const y = p.team === 0 ? (net ? 7.0 : 3.1) : (net ? CL - 7.0 : CL - 3.1);
  const bx = (ball.x - 5) * .25;
  return { x: (p.slot === 'R' ? 7.3 : 2.7) + bx, y };
}
function moveAll(dt) {
  replanT -= dt;
  const T = rally && rally.lastHitter >= 0 ? opp(rally.lastHitter) : -1;
  if (replanT <= 0 && T >= 0 && ball.live && !rally.serving) {
    replanT = .08;
    const h = rally.handler[T];
    if (h) rally.plan[T] = predictFor(h);
  }
  for (const p of P) {
    let tx, ty;
    const h = T >= 0 ? rally.handler[T] : null;
    if (state === 'rally' && ball.live && h === p && rally.plan[T]) {
      const pl = rally.plan[T], fwd = p.team === 0 ? 1 : -1;
      const off = pl.kind === 'over' ? .25 : .5;
      tx = pl.x - off * fwd; ty = pl.y - .3 * fwd;
    } else { const f = formation(p); tx = f.x; ty = f.y; }
    const ylo = p.team === 0 ? .3 : NET_Y + .9, yhi = p.team === 0 ? NET_Y - .9 : CL - .3;
    p.tx = clamp(tx, .35, CW - .35); p.ty = clamp(ty, ylo, yhi);
    // keep partners from overlapping
    const o = P.find(q => q.team === p.team && q !== p);
    const dx = p.tx - o.x, dy = p.ty - o.y; if (Math.hypot(dx, dy) < .9 && p !== h) p.tx += (p.slot === 'R' ? .9 : -.9);
    const ddx = p.tx - p.x, ddy = p.ty - p.y, d = Math.hypot(ddx, ddy), m = p.speed * dt;
    if (d > .01) { const k = Math.min(1, m / d); p.x += ddx * k; p.y += ddy * k; }
    p.moving = Math.min(1, d / .4);
  }
}

/* ================= HITTING ================= */
function canHit(p) {
  if (!ball.live || state !== 'rally' || rally.serving) return false;
  if (rally.lastHitter === p.team) return false;
  if (!onSide(p.team, ball.y)) return false;
  if (rally.isServe && rally.bounces < 1) return false;
  return Math.hypot(ball.x - p.x, ball.y - p.y) < 1.5 && ball.z < 3.1 && ball.z > .05;
}
function hitQuality(p) {
  const d = Math.hypot(ball.x - p.x, ball.y - p.y);
  const zq = ball.z > 2 ? 1 - Math.min(1, Math.abs(ball.z - 2.5) / 1.1) : 1 - Math.min(1, Math.abs(ball.z - .95) / .9);
  const dq = 1 - Math.min(1, Math.max(0, d - .4) / 1.1);
  return clamp(zq * .6 + dq * .4, 0, 1);
}
function shotName(p, input) {
  if (ball.z > 2) {
    if (input === 'alt') return 'REMATE';
    return Math.random() < .35 && !p.human ? 'VÍBORA' : 'BANDEJA';
  }
  if (rally.bounces === 0 && !rally.isServe) return input === 'alt' ? 'GLOBO' : 'VOLEA';
  if (input === 'alt') return 'GLOBO';
  if (rally.wallSinceHit) return 'SALIDA DE PARED';
  const fh = p.team === 0 ? ball.x > p.x : ball.x < p.x;
  return fh ? 'DRIVE' : 'REVÉS';
}
function doHit(p, input, q) {
  const T = p.team, far = T === 0, dir = far ? 1 : -1;
  const others = P.filter(o => o.team !== T);
  const name = shotName(p, input);
  const err = 1 - q;
  // aim for the gap between opponents or down a side
  const gapX = (others[0].x + others[1].x) / 2;
  let tx = Math.random() < .5 ? gapX + rnd(-.8, .8) : (Math.random() < .5 ? rnd(1.2, 2.6) : rnd(7.4, 8.8));
  tx += (Math.random() - .5) * err * 6;
  let ty, Tt, minNet = 1.05;
  const deep = d => NET_Y + dir * d;
  switch (name) {
    case 'REMATE': ty = deep(rnd(4, 6.5)); Tt = .42; minNet = .95; addFx('smash', ball.x, ball.y, ball.z); break;
    case 'BANDEJA': ty = deep(rnd(7, 8.8)); Tt = Math.hypot(tx - ball.x, ty - ball.y) / 12.5; minNet = 1.0; break;
    case 'VÍBORA': tx = Math.random() < .5 ? rnd(.6, 1.4) : rnd(8.6, 9.4); ty = deep(rnd(6.5, 8.5)); Tt = Math.hypot(tx - ball.x, ty - ball.y) / 14; minNet = 1.0; break;
    case 'GLOBO': ty = deep(rnd(8, 9) + (Math.random() - .3) * err * 3.5); Tt = rnd(1.7, 1.95); minNet = 2.6; break;
    case 'VOLEA': ty = deep(rnd(5.5, 8.5) + (Math.random() - .25) * err * 5); Tt = Math.hypot(tx - ball.x, ty - ball.y) / 14; minNet = .98; break;
    default: ty = deep(rnd(6, 9) + (Math.random() - .25) * err * 6); Tt = Math.hypot(tx - ball.x, ty - ball.y) / (13 + q * 4); minNet = 1.0 + err * .6;
  }
  let fail = null;
  if (q < .2) { const r = Math.random(); fail = r < .4 ? 'net' : r < .75 ? 'long' : 'wide'; }
  if (fail === 'long') ty = deep(11.5);
  if (fail === 'wide') tx = Math.random() < .5 ? -1.2 : CW + 1.2;
  if (fail === 'net') minNet = .4;
  const v = launch(ball, tx, ty, Tt, minNet);
  if (fail === 'net') { v.vz = Math.min(v.vz, 1.2); }
  ball.vx = v.vx; ball.vy = v.vy; ball.vz = v.vz;
  if (p.human && rally.wallSinceHit) { stats.glass++; }
  if (p.human) { stats.shots++; if (name === 'REMATE' || name === 'BANDEJA') stats.smash++; }
  // team positioning reacts like real padel
  if (name === 'GLOBO') { teamNet[T] = Math.random() < .75; teamNet[opp(T)] = false; }
  else if (['VOLEA', 'BANDEJA', 'VÍBORA', 'REMATE'].includes(name)) teamNet[T] = true;
  else if (q > .7 && Math.random() < .35) teamNet[T] = true;
  rally.lastHitter = T; rally.bounces = 0; rally.isServe = false; rally.wallSinceHit = false; rally.meshSinceHit = false; rally.shot = name;
  stats.rallyNow++; if (T === 0) stats.teamShots++;
  setShot(lastShot.b === 'READY' ? 'RETURN' : lastShot.b, name);
  swingAnim(p, ball.z > 2 ? 'over' : (name === 'REVÉS' ? 'bh' : 'fh'));
  SFX.hit(name === 'REMATE' ? 1.4 : name === 'GLOBO' ? .6 : 1);
  if (name === 'REMATE' && T === 0) toast('REMATE!', '', 600, '#e9ff4a');
  assignHandlers();
}
function swingAnim(p, kind) { p.swing = 1; p.swingKind = kind; }

let lastJudge = 0;
function humanInput(input) {
  ac();
  if (state === 'serveWait' && serverP === you) { startServe(); return; }
  if (state !== 'rally' || you.swing > .45) return;
  if (canHit(you)) {
    const q = hitQuality(you);
    if (q > .82) { toast('PERFECT', '', 550); SFX.perfect(); stats.perfect++; }
    else if (q < .45) { const approaching = (ball.x - you.x) * ball.vx + (ball.y - you.y) * ball.vy < 0; toast(approaching ? 'EARLY' : 'LATE', '', 450, '#ffffff'); }
    doHit(you, input, q);
  } else swingAnim(you, ball.z > 2 ? 'over' : 'fh');
}

/* ================= AI ================= */
const MISS = { easy: .3, normal: .21, hard: .13 };
function aiThink() {
  for (const p of P) {
    if (p.human && !AUTOPLAY) continue;
    if (!canHit(p) || p.swing > .3) continue;
    const T = p.team; if (rally.handler[T] !== p) continue;
    const d = Math.hypot(ball.x - p.x, ball.y - p.y);
    const over = ball.z > 2.05 && ball.z < 2.9 && rally.bounces === 0;
    const volleyOk = rally.bounces === 0 && teamNet[T] && Math.abs(ball.y - NET_Y) < 4.6;
    const ok = (ball.z > .35 && ball.z < 1.3 && (rally.bounces >= 1 || volleyOk)) || over;
    if (!ok || d > 1.1) continue;
    if (p.human) { doHit(p, Math.random() < .2 ? 'alt' : 'swing', hitQuality(p)); continue; }
    let miss = T === 1 ? (mode === 'rally' ? .07 : MISS[S.diff]) : .13;
    const spd = Math.hypot(ball.vx, ball.vy); if (spd > 14) miss += .12;
    if (rally.meshSinceHit) miss += .28;
    if (rally.shot === 'REMATE') miss += .45;
    if (rally.shot === 'VÍBORA') miss += .15;
    if (rally.shot === 'BANDEJA') miss += .06;
    miss += Math.min(.25, stats.rallyNow * .02);
    if (rally.shot === 'VOLEA') miss += .07;
    if (rally.wallSinceHit) miss += .05;
    const q = Math.random() < miss ? Math.random() * .15 : rnd(.55, 1);
    let input = 'swing';
    if (over) input = Math.random() < .4 ? 'alt' : 'swing';
    else if (teamNet[opp(T)] && Math.random() < .5) input = 'alt';
    else if (Math.random() < .14) input = 'alt';
    doHit(p, input, q);
  }
}

/* ================= ANIMATION ================= */
function animate(p, dt, now) {
  const r = p.rig;
  r.root.position.copy(W(p.x, p.y, 0));
  // face the net, lean toward movement
  const face = p.team === 0 ? Math.PI : 0;
  r.root.rotation.y = face + (p.tx - p.x) * .05 * (p.team === 0 ? -1 : 1);
  p.phase += dt * (6 + p.moving * 10);
  const run = p.moving, sw = Math.sin(p.phase);
  r.legs[0].rotation.x = sw * .65 * run; r.legs[1].rotation.x = -sw * .65 * run;
  const crouch = .05 + (1 - run) * .06;
  r.body.position.y = -crouch + Math.abs(Math.cos(p.phase)) * .04 * run;
  r.armL.rotation.x = -sw * .5 * run - .3; r.armL.rotation.z = .25;
  p.swing = Math.max(0, p.swing - dt * 3.4);
  const s = p.swing, e = 1 - s; // e goes 0 to 1 through the swing
  const ar = r.armR;
  if (s > 0) {
    if (p.swingKind === 'over') { ar.rotation.set(-2.9 + e * 3.4, 0, -.2); }
    else if (p.swingKind === 'serve') { ar.rotation.set(.6 - e * 1.6, 0, -.3); }
    else if (p.swingKind === 'bh') { ar.rotation.set(-1.2, 0, 1.6 - e * 3.2); }
    else { ar.rotation.set(-1.3, 0, -1.7 + e * 3.0); }
  } else {
    const ready = p.team === (rally ? opp(rally.lastHitter) : 0) && rally && rally.handler[p.team] === p && ball.live;
    ar.rotation.set(ready ? -.9 : -.45, 0, ready ? -.9 : -.25);
  }
}

/* ================= HUD ================= */
const toastEl = $('toast'); let toastT = 0;
function toast(big, small = '', ms = 900, color = '#c6f432') { toastEl.innerHTML = big + (small ? '<small>' + small + '</small>' : ''); toastEl.style.color = color; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), ms); }
function setShot(s, b) { lastShot = { s, b }; $('shotS').textContent = s; $('shotB').textContent = b; }
function ptLabel(t) { const a = pts[t], b = pts[1 - t]; if (S.golden === '1') return PL[Math.min(a, 3)]; if (a >= 3 && b >= 3) return a === b ? '40' : (a > b ? 'AD' : '40'); return PL[Math.min(a, 3)]; }
function updateHud() {
  $('n0').textContent = BRAND.teamUs; $('n1').textContent = BRAND.teamCpu;
  if (mode === 'rally') { $('g0').textContent = stats.rallyPts || 0; $('g1').textContent = ''; $('p0').textContent = stats.teamShots || 0; $('p1').textContent = ''; }
  else { $('g0').textContent = games[0]; $('g1').textContent = games[1]; $('p0').textContent = ptLabel(0); $('p1').textContent = ptLabel(1); }
  $('d0').classList.toggle('on', serverP && serverP.team === 0); $('d1').classList.toggle('on', serverP && serverP.team === 1);
}
function setBanner() {
  const b = $('banner');
  if (mode === 'rally') { b.textContent = 'RALLY CHALLENGE · KEEP IT ALIVE'; b.classList.add('on'); return; }
  if (S.golden === '1' && pts[0] === 3 && pts[1] === 3) { b.textContent = 'GOLDEN POINT · NEXT POINT WINS'; b.classList.add('on'); return; }
  b.textContent = (isDeuce() ? 'DEUCE SIDE' : 'ADVANTAGE SIDE') + ' · ' + (serverP === you ? 'TAP TO SERVE UNDERARM' : serverP.team === 0 ? 'PARTNER SERVING' : 'RECEIVE');
  b.classList.add('on');
}
function updateAltButton() {
  const b = $('bAlt');
  const high = ball.live && rally && rally.handler[0] === you && ball.z > 1.9 && onSide(0, ball.y) && rally.lastHitter === 1;
  b.textContent = high ? 'SMASH' : 'LOB'; b.classList.toggle('smash', high);
}

/* ================= CAMERA ================= */
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, S.hq === '1' ? 2 : 1));
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
function updateCamera(dt, menuT) {
  const a = camera.aspect, portrait = clamp((1.3 - a) / .8, 0, 1); // 0 landscape, 1 tall phone
  if (state === 'menu') {
    const ang = menuT * .08;
    camPos.set(Math.sin(ang) * 15, 7 + portrait * 3, Math.cos(ang) * 17 + 2); camLook.set(0, .5, 0);
    camera.fov = 52 + portrait * 14;
  } else {
    const fx = (you.x - 5) * .35;
    camPos.set(fx * (1 - portrait * .7), 4.7 + portrait * 6.3, 15.4 + portrait * 2.2);
    camLook.set(fx * .3, .7 - portrait * .7, -3 + portrait * 1.6);
    camera.fov = 52 + portrait * 16;
  }
  camera.updateProjectionMatrix();
  const k = 1 - Math.pow(.02, dt);
  camera.position.lerp(camPos, state === 'menu' ? 1 : k);
  camera.userData.look = (camera.userData.look || camLook.clone()).lerp(camLook, state === 'menu' ? 1 : k);
  camera.lookAt(camera.userData.look);
}

/* ================= MAIN LOOP ================= */
let last = performance.now(), acc = 0, menuT = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; menuT += dt;
  const gdt = dt * TIME_SCALE;
  if (state === 'serveWait') {
    if (!serverP.human || AUTOPLAY) { timer -= dt; if (timer <= 0 && !serveAnim) startServe(); }
  }
  if (serveAnim) {
    acc += gdt; while (acc > STEP) { acc -= STEP; physStep(ball, STEP, e => { if (e === 'floor') SFX.bounce(); }); }
    if (ball.vz > 0 && ball.z > .45 && ball.z < .8 && serveAnim.phase === 'drop') serveAnim.phase = 'hit';
    if (serveAnim && serveAnim.phase === 'hit' && ball.vz <= .5) executeServe();
  } else if (state === 'rally') {
    clock += dt;
    acc += gdt;
    while (acc > STEP && state === 'rally') { acc -= STEP; physStep(ball, STEP, onEvent); aiThink(); }
    if (state === 'rally' && ball.live && Math.abs(ball.vx) + Math.abs(ball.vy) + Math.abs(ball.vz) < .4 && ball.z < .01)
      endPoint(rally.bounces >= 1 ? rally.lastHitter : opp(rally.lastHitter), 'DEAD BALL');
    moveAll(gdt);
  } else if (state === 'pointOver') {
    clock += dt;
    acc += gdt; while (acc > STEP) { acc -= STEP; if (ball.z > 0 || Math.abs(ball.vx) + Math.abs(ball.vy) > .05) physStep(ball, STEP, null); }
    timer -= dt;
    if (timer <= 0) {
      if (rally.endMatch) endMatch();
      else if (rally.second && faults === 1) { setupServe(); rally.second = true; }
      else { faults = 0; setupServe(); }
    }
  } else if (state === 'menu') {
    // attract mode: idle players
  }
  if (state !== 'paused') {
    for (const p of P) animate(p, dt, now);
    // ball
    ballMesh.position.copy(W(ball.x, ball.y, ball.z + .065));
    ballMesh.visible = ball.live || state === 'serveWait' || state === 'pointOver';
    ballBlob.visible = ballMesh.visible;
    ballBlob.position.copy(W(ball.x, ball.y, .012)); const bs = .22 + ball.z * .05; ballBlob.scale.set(bs, bs, 1);
    if (ball.live) { trailPts.push(ballMesh.position.clone()); if (trailPts.length > TRAIL_N) trailPts.shift(); } else if (state !== 'pointOver') trailPts.length = 0;
    for (let i = 0; i < TRAIL_N; i++) { const p = trailPts[Math.min(i, trailPts.length - 1)] || ballMesh.position; trailPos[i * 3] = p.x; trailPos[i * 3 + 1] = p.y; trailPos[i * 3 + 2] = p.z; }
    trailGeo.attributes.position.needsUpdate = true; trail.visible = trailPts.length > 2;
    // rings
    const showRing = state !== 'menu';
    ringBase.visible = showRing; arcMesh.visible = false;
    ringBase.position.copy(W(you.x, you.y, .015));
    if (showRing && state === 'rally' && rally.handler[0] === you && rally.lastHitter === 1 && ball.live) {
      const d = Math.hypot(ball.x - you.x, ball.y - you.y);
      const inReach = canHit(you), q = inReach ? hitQuality(you) : 0;
      const len = inReach ? Math.PI * 2 * Math.max(.25, q) : Math.PI * 2 * clamp(1 - (d - 1.5) / 7, .05, .5);
      setArc(len);
      arcMat.color.set(inReach ? (q > .82 ? 0x39ff6a : q > .55 ? 0xc6f432 : 0xffc83a) : 0xffffff);
      arcMat.opacity = inReach ? .95 : .45;
      arcMesh.visible = !AUTOPLAY || true; arcMesh.position.copy(W(you.x, you.y, .02));
    }
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; const k = f.t / .55; f.m.scale.setScalar(1 + k * 5); f.m.material.opacity = .9 * (1 - k); if (k >= 1) { scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); fx.splice(i, 1); } }
    if (state !== 'menu') { const m = Math.floor(clock / 60), s = Math.floor(clock % 60); $('clock').textContent = (mode === 'rally' ? 'RALLY' : 'SET 1') + ' · ' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'); }
    updateAltButton();
  }
  updateCamera(dt, menuT);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ================= FLOW / MENUS ================= */
const screens = ['sMenu', 'sHow', 'sSet', 'sPause', 'sEnd'];
function show(id) { screens.forEach(s => $(s).classList.toggle('hidden', s !== id)); $('hud').classList.toggle('hidden', !!id && id !== 'sPause'); if (id === 'sPause') $('hud').classList.remove('hidden'); }
let howFrom = 'sMenu';
function startGame(m) {
  ac(); mode = m; pts = [0, 0]; games = [0, 0]; gameNo = 0; faults = 0; clock = 0;
  stats = { longest: 0, rallyNow: 0, glass: 0, perfect: 0, smash: 0, shots: 0, won: 0, rallyPts: 0, teamShots: 0 };
  you.slot = 'R'; mate.slot = 'L'; cpuA.slot = 'L'; cpuB.slot = 'R';
  show(null); setShot('MATCH', 'READY'); setupServe();
}
function endMatch() {
  state = 'over'; $('banner').classList.remove('on');
  if (mode === 'match') {
    const won = games[0] > games[1];
    $('eScore').textContent = games[0] + ' : ' + games[1];
    $('eTitle').innerHTML = won ? '<em>CHAMPIONS</em>' : 'SO CLOSE. <em>REMATCH?</em>';
  } else {
    $('eScore').textContent = stats.teamShots;
    $('eTitle').innerHTML = stats.teamShots >= 20 ? '<em>WALL MASTERS</em>' : stats.teamShots >= 8 ? '<em>CLUB LEVEL</em>' : '<em>ROOKIES</em>';
  }
  $('eStats').innerHTML = `<div>Longest rally<b>${stats.longest} shots</b></div><div>Perfect hits<b>${stats.perfect}</b></div><div>Off the glass returns<b>${stats.glass}</b></div><div>Bandejas and smashes<b>${stats.smash}</b></div>`;
  show('sEnd');
}
$('mPlay').onclick = () => startGame('match');
$('mRally').onclick = () => startGame('rally');
$('mHow').onclick = () => { howFrom = 'sMenu'; show('sHow'); };
$('howBack').onclick = () => show(howFrom);
$('mSet').onclick = () => { renderSettings(); show('sSet'); };
$('setBack').onclick = () => { resize(); show('sMenu'); };
function renderSettings() { document.querySelectorAll('.seg').forEach(seg => { const k = seg.dataset.k; seg.querySelectorAll('button').forEach(b => { b.classList.toggle('on', S[k] === b.dataset.v); b.onclick = () => { S[k] = b.dataset.v; saveS(); renderSettings(); syncMute(); }; }); }); }
function pause() { if (state === 'menu' || state === 'over' || state === 'paused') return; pausedFrom = state; state = 'paused'; show('sPause'); }
let pausedFrom = 'rally';
$('bPause').onclick = e => { e.stopPropagation(); pause(); };
$('pResume').onclick = () => { state = pausedFrom; last = performance.now(); show(null); };
$('pRestart').onclick = () => startGame(mode);
$('pMenu').onclick = () => toMenu();
$('eAgain').onclick = () => startGame(mode);
$('eMenu').onclick = () => toMenu();
$('eCta').onclick = () => { if (BRAND.ctaUrl && BRAND.ctaUrl !== '#') open(BRAND.ctaUrl, '_blank'); };
$('eShare').onclick = async () => {
  const txt = mode === 'match' ? `We won ${games[0]} games to ${games[1]} in Padel Club 3D. Beat that!` : `Our padel rally lasted ${stats.teamShots} shots. Your turn!`;
  try { if (navigator.share) await navigator.share({ title: 'Padel Club 3D', text: txt, url: location.href }); else { await navigator.clipboard.writeText(txt + ' ' + location.href); toast('COPIED', 'link ready to share', 900); } } catch (e) {}
};
function toMenu() { state = 'menu'; ball.live = false; show('sMenu'); idlePositions(); }
function syncMute() { $('bMute').textContent = S.sound === '1' ? '🔊' : '🔇'; }
$('bMute').onclick = e => { e.stopPropagation(); S.sound = S.sound === '1' ? '0' : '1'; saveS(); syncMute(); };
$('clubName').textContent = BRAND.club;

/* ================= INPUT ================= */
function bindBtn(el, input) {
  el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('press'); humanInput(input); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => el.addEventListener(t, () => el.classList.remove('press')));
}
bindBtn($('bSwing'), 'swing'); bindBtn($('bAlt'), 'alt');
canvas.addEventListener('pointerdown', e => { if (state === 'menu') return; e.preventDefault(); humanInput(e.button === 2 ? 'alt' : 'swing'); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (e.code === 'Space') { e.preventDefault(); if (state === 'menu' && !$('sMenu').classList.contains('hidden')) startGame('match'); else humanInput('swing'); }
  else if (e.key === 'Shift' || e.code === 'KeyL') humanInput('alt');
  else if (e.code === 'KeyP' || e.code === 'Escape') { if (state === 'paused') $('pResume').click(); else pause(); }
  else if (e.code === 'KeyM') $('bMute').click();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
if (matchMedia('(pointer:coarse)').matches) $('keys').classList.add('hidden');

/* ================= BOOT ================= */
function idlePositions() {
  const pos = [[7.3, 3.2], [2.7, 3.2], [2.7, 16.8], [7.3, 16.8]];
  P.forEach((p, i) => { p.x = p.tx = pos[i][0]; p.y = p.ty = pos[i][1]; p.moving = 0; });
}
idlePositions(); syncMute(); resize(); updateHud();
if (AUTOPLAY) { startGame(QS.get('mode') || 'match'); }
requestAnimationFrame(frame);
window.__padel = { get state() { return state; }, get pts() { return pts; }, get games() { return games; }, get stats() { return stats; }, get shot() { return lastShot; } };
