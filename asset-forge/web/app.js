import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const $ = (s) => document.querySelector(s);
const STAGE = {
  queued: '排隊中', rembg: '去背', load: '載入模型', generate: '生成中', export: '匯出原始網格', done: '完成',
  'blender:cleanup': 'Blender 清理拓撲', 'blender:remesh': 'Blender 重建網格', 'blender:decimate': 'Blender 減面',
  'blender:bake': 'Blender 烘焙貼圖', 'blender:rig': 'Blender 綁骨架', 'blender:done': 'Blender 匯出',
};

// ------------------------------------------------------------------ viewer
const host = $('#viewer');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;  // ACES shifts hue/saturation of albedo
host.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x24272e);
const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
camera.position.set(1.6, 1.4, 2.6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.85, 0);
controls.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 2.0);
sun.position.set(2, 4, 3);
scene.add(sun);
const grid = new THREE.GridHelper(4, 8, 0x4a505c, 0x33373f);  // 0.5 m cells
scene.add(grid);

const loader = new GLTFLoader();
const draco = new DRACOLoader();
draco.setDecoderPath('/vendor/three/examples/jsm/libs/draco/gltf/');
loader.setDRACOLoader(draco);

let current = null, mixer = null, skelHelper = null, actions = {}, curJob = null;
const clock = new THREE.Clock();

function resize() {
  const { clientWidth: w, clientHeight: h } = host;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (mixer) mixer.update(dt);
  if (current && $('#spin').checked) current.rotation.y += dt * 0.6;
  controls.update();
  renderer.render(scene, camera);
});

function stats(root) {
  let tris = 0, verts = 0, meshes = 0, bones = 0;
  const tex = new Set();
  root.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      const g = o.geometry;
      verts += g.attributes.position.count;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      for (const m of [].concat(o.material)) if (m.map?.image) tex.add(`${m.map.image.width}×${m.map.image.height}`);
    }
    if (o.isBone) bones++;
  });
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  return { tris, verts, meshes, bones, tex: [...tex].join(', ') || '頂點色', size, box };
}

async function show(url, job) {
  if (current) { scene.remove(current); current.traverse((o) => o.geometry?.dispose()); }
  if (skelHelper) { scene.remove(skelHelper); skelHelper = null; }
  mixer = null; actions = {};
  $('#clips').innerHTML = '';
  const gltf = await loader.loadAsync(url + '?t=' + Date.now());
  current = gltf.scene;
  const s0 = stats(current);
  // raw outputs are unit-scale and centred at the origin: lift them onto the grid
  if (s0.box.min.y < -0.01) current.position.y -= s0.box.min.y;
  scene.add(current);
  applyWire();
  skelHelper = new THREE.SkeletonHelper(current);
  skelHelper.visible = $('#bones').checked;
  scene.add(skelHelper);
  if (gltf.animations.length) {
    mixer = new THREE.AnimationMixer(current);
    for (const clip of gltf.animations) {
      actions[clip.name] = mixer.clipAction(clip);
      const b = document.createElement('button');
      b.textContent = clip.name;
      b.onclick = () => play(clip.name);
      $('#clips').append(b);
    }
    const stop = document.createElement('button');
    stop.textContent = 'T-pose（原始姿勢）';
    stop.onclick = () => play(null);
    $('#clips').append(stop);
    play(actions.Idle ? 'Idle' : null);
  }
  const s = stats(current);
  controls.target.set(0, s.size.y / 2, 0);
  const d = Math.max(s.size.x, s.size.y, s.size.z) * 1.8;
  camera.position.set(d * 0.6, s.size.y * 0.7, d);
  const post = job?.post || {}, gen = job?.generate || {};
  const fb = post.files_bytes || {};
  const mb = (b) => b ? (b / 1048576).toFixed(2) + ' MB' : '-';
  const lines = [
    `三角面 ${Math.round(s.tris).toLocaleString()}   頂點 ${s.verts.toLocaleString()}   貼圖 ${s.tex}`,
    `尺寸 ${s.size.x.toFixed(2)} × ${s.size.y.toFixed(2)} × ${s.size.z.toFixed(2)} m   骨頭 ${s.bones}   動畫 ${gltf.animations.length}`,
  ];
  if (gen.ok) lines.push(`生成 ${gen.generate_s}s（載入 ${gen.load_s}s）  VRAM 峰值 ${gen.vram_peak_device_mb ?? '-'} MB（torch ${gen.vram_peak_torch_reserved_mb} MB）`);
  if (post.ok) lines.push(`Blender ${post.blender_s}s  烘焙 ${post.bake_device ?? '-'}  封閉網格 ${post.manifold_final ? '是' : '否'}  GLB ${mb(fb.glb)}  FBX ${mb(fb.fbx)}`);
  if (post.rig?.notes?.length) lines.push('骨架提示：' + post.rig.notes.join('；'));
  $('#stats').textContent = lines.join('\n');
}

function play(name) {
  for (const [n, a] of Object.entries(actions)) {
    if (n === name) a.reset().fadeIn(0.2).play(); else a.fadeOut(0.2);
  }
  if (!name && mixer) { mixer.stopAllAction(); current.traverse((o) => o.isSkinnedMesh && o.skeleton.pose()); }
  for (const b of $('#clips').children) b.classList.toggle('on', b.textContent === name);
}

function applyWire() {
  current?.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) m.wireframe = $('#wire').checked; });
}
$('#wire').onchange = applyWire;
$('#bones').onchange = () => { if (skelHelper) skelHelper.visible = $('#bones').checked; };
$('#showRaw').onchange = () => curJob && openJob(curJob);

// ------------------------------------------------------------------ form
const MODELS = await (await fetch('/api/models')).json();
for (const [k, m] of Object.entries(MODELS)) {
  if (k === 'presets') continue;
  const o = new Option(`${m.label}${m.available ? '' : '（權重未下載）'}`, k);
  o.disabled = !m.available;
  o.title = m.license;
  $('#model').append(o);
}
const syncVariant = () => { $('#variantRow').style.display = $('#model').value === 'hunyuan' ? '' : 'none'; };
const syncPreset = () => {
  const [f, t] = MODELS.presets[$('#kind').value][$('#quality').value];
  $('#faces').placeholder = `依品質（${f}）`;
  $('#texsize').options[0].text = `依品質（${t}）`;
};
$('#model').onchange = syncVariant;
$('#kind').onchange = $('#quality').onchange = syncPreset;
syncVariant(); syncPreset();

const drop = $('#drop');
const setFile = (f) => {
  if (!f) return;
  const dt = new DataTransfer(); dt.items.add(f); $('#file').files = dt.files;
  $('#thumb').src = URL.createObjectURL(f);
  drop.classList.add('has');
};
$('#file').onchange = (e) => setFile(e.target.files[0]);
drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); setFile(e.dataTransfer.files[0]); };

$('#form').onsubmit = async (e) => {
  e.preventDefault();
  $('#formMsg').textContent = '';
  if (!$('#file').files.length) { $('#formMsg').textContent = '請先選擇照片'; return; }
  const fd = new FormData(e.target);
  for (const n of ['rig', 'texture', 'draco']) fd.set(n, e.target.elements[n].checked ? 'true' : 'false');
  for (const n of ['target_faces', 'texture_size']) if (!fd.get(n)) fd.set(n, '0');
  $('#go').disabled = true;
  try {
    const r = await fetch('/api/jobs', { method: 'POST', body: fd });
    const j = await r.json();
    if (!r.ok) throw new Error(j.detail || r.statusText);
    curJob = j.id;
    await refresh();
  } catch (err) { $('#formMsg').textContent = err.message; }
  $('#go').disabled = false;
};

// ------------------------------------------------------------------ jobs
let jobs = [];
async function refresh() {
  jobs = await (await fetch('/api/jobs')).json();
  const ul = $('#jobs');
  ul.innerHTML = '';
  for (const j of jobs) {
    const li = document.createElement('li');
    li.classList.toggle('sel', j.id === curJob);
    const p = j.params || {};
    const st = j.status === 'running' ? (STAGE[j.stage] || j.stage) : ({ done: '完成', error: '失敗', queued: '排隊中' }[j.status] || j.status);
    li.innerHTML = `<img src="${j.files?.input || ''}" alt=""><div class="meta"><b>${p.model || ''} · ${p.kind === 'person' ? '人物' : '道具'} · ${p.quality || ''}</b>${j.id}</div><span class="st ${j.status}">${st}</span>`;
    li.onclick = () => openJob(j.id);
    ul.append(li);
  }
  const cj = jobs.find((j) => j.id === curJob);
  if (cj) {
    const log = $('#log');
    log.textContent = (cj.error ? '錯誤：' + cj.error + '\n' : '') + (cj.log || []).slice(-12).join('\n');
    log.classList.toggle('show', cj.status !== 'done');
    if (cj.status === 'done' && shownFor !== cj.id + $('#showRaw').checked) openJob(cj.id);
  }
}
let shownFor = null;
async function openJob(id) {
  curJob = id;
  const j = jobs.find((x) => x.id === id) || await (await fetch('/api/jobs/' + id)).json();
  for (const li of $('#jobs').children) li.classList.toggle('sel', li.textContent.includes(id));
  $('#title').textContent = `${j.params?.model ?? ''} · ${id}`;
  $('#inputPreview').src = j.files?.input || '';
  const dl = $('#downloads');
  dl.innerHTML = '';
  for (const k of ['glb', 'fbx', 'obj', 'mtl', 'texture']) if (j.files?.[k]) {
    const a = document.createElement('a'); a.href = j.files[k]; a.download = ''; a.textContent = k.toUpperCase(); dl.append(a);
  }
  if (j.status === 'done' && j.params?.kind === 'person' && j.params?.rig) {
    const a = document.createElement('a'); a.href = '/game.html?job=' + id; a.target = '_blank';
    a.textContent = '▶ 在遊戲裡測試'; a.style.background = '#8957e5'; dl.append(a);
  }
  const url = $('#showRaw').checked ? j.files?.raw : (j.files?.glb || j.files?.raw);
  if (url) { shownFor = id + $('#showRaw').checked; await show(url, j); }
}
await refresh();
if (jobs[0] && !curJob) openJob(jobs[0].id);
setInterval(refresh, 2000);
