import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { calculateLayout, validateLayout } from './layout.js';
import { createStageOne } from './stage-one.js';
import { calculateStageTwo, createStageTwo, validateStageTwo } from './stage-two.js';
import { calculateStageThree, createStageThree, validateStageThree } from './stage-three.js';
import { calculateStageFour, createStageFour, validateStageFour } from './stage-four.js';
import { calculateStageFive, createStageFive, validateStageFive } from './stage-five.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAssemblyAnimation } from './assembly-animation.js';

async function start() {
const layout = calculateLayout();
const checks = validateLayout(layout);
const stageTwoPlan = calculateStageTwo(layout);
const stageTwoChecks = validateStageTwo(layout, stageTwoPlan);
const stageThreePlan = calculateStageThree(layout);
const stageThreeChecks = validateStageThree(layout, stageThreePlan);
const stageFourPlan = calculateStageFour(layout);
const stageFourChecks = validateStageFour(layout, stageFourPlan);
const stageFivePlan = calculateStageFive(layout, stageFourPlan);
const stageFiveChecks = validateStageFive(layout, stageFivePlan);
const allChecks = [...checks, ...stageTwoChecks, ...stageThreeChecks, ...stageFourChecks, ...stageFiveChecks];
if (allChecks.some(c => !c.pass)) throw new Error(allChecks.filter(c => !c.pass).map(c => c.name).join('；'));
const mm = n => n / 1000;
const format = n => n.toLocaleString('zh-CN', { maximumFractionDigits: 1 });
const viewport = document.querySelector('#viewport');
const loadingOverlay = document.querySelector('#model-loading');
const loadingTitle = document.querySelector('#loading-title');
const loadingProgress = document.querySelector('#loading-progress');
const loadingDetail = document.querySelector('#loading-detail');
function showLoading(title, percent, detail) {
  loadingOverlay.hidden = false;
  loadingTitle.textContent = title;
  if (percent === null) loadingProgress.removeAttribute('value');
  else loadingProgress.value = percent;
  loadingDetail.textContent = detail;
}
const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
let hideLoadingAfterRender = false;
showLoading('正在生成 Three.js 模型…', 0, '场景初始化 · 0%');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xedf2f5);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 150);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.enabled = true;
renderer.shadowMap.needsUpdate = true;
viewport.appendChild(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.className = 'label-layer';
viewport.appendChild(labelRenderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxDistance = 85;
controls.minDistance = 0.25;
controls.maxPolarAngle = Math.PI / 2 - 0.005;
scene.add(new THREE.HemisphereLight(0xffffff, 0x98aab8, 2.8));
const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.castShadow = true;
sun.position.set(12, 25, 18);
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 18, bottom: -18, near: 0.5, far: 70 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.00005;
sun.shadow.normalBias = 0.002;
scene.add(sun);
function enableModelShadows(group) {
  group.traverse(object => {
    if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; }
  });
}
await nextFrame();
const stageOne = createStageOne(layout);
showLoading('正在生成 Three.js 模型…', 20, '立柱及柱脚 · 20%');
await nextFrame();
const stageTwo = createStageTwo(layout, stageTwoPlan);
showLoading('正在生成 Three.js 模型…', 40, '斜梁及支撑 · 40%');
await nextFrame();
const stageThree = createStageThree(layout, stageThreePlan);
showLoading('正在生成 Three.js 模型…', 60, '檩条 · 60%');
await nextFrame();
const stageFour = createStageFour(layout, stageFourPlan);
showLoading('正在生成 Three.js 模型…', 80, '水槽及天沟 · 80%');
await nextFrame();
const stageFive = createStageFive(layout, stageFivePlan);
showLoading('正在生成 Three.js 模型…', 100, '组件 · 100%');
const assembly = createAssemblyAnimation({ 1: stageOne.selectable, 2: stageTwo.selectable,
  3: stageThree.selectable, 4: stageFour.selectable, 5: stageFive.selectable });
scene.add(stageFive.group);
scene.add(stageOne.group, stageTwo.group, stageThree.group, stageFour.group);
for (const model of [stageOne, stageTwo, stageThree, stageFour, stageFive]) enableModelShadows(model.group);
let selectable = [...stageOne.selectable, ...stageTwo.selectable, ...stageThree.selectable, ...stageFour.selectable];
let activeStage = 4;
let modelSource = 'three';
let savedThreeStage = 5;
let blenderModel = null;
let blenderLoad = null;
let sourceLoading = false;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(31, 21), new THREE.MeshLambertMaterial({
  color: 0xe1e8ed, side: THREE.DoubleSide,
  polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
}));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.007;
ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(30, 30, 0xc2cfd7, 0xd0dbe2);
grid.position.y = -0.004;
scene.add(grid);

const annotationTexts = [];
function label(text, position, parent, className = 'dimension-label') {
  const element = document.createElement('div');
  element.className = className;
  element.textContent = text;
  const object = new CSS2DObject(element);
  object.position.copy(position);
  parent.add(object);
  annotationTexts.push(object);
  return object;
}
function line(points, parent, dashed = false, color = 0x6c929a) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.16, gapSize: 0.1 }) : new THREE.LineBasicMaterial({ color });
  const object = new THREE.Line(geometry, material);
  if (dashed) object.computeLineDistances();
  parent.add(object);
  return object;
}
const v = (x, y, z) => new THREE.Vector3(mm(x), mm(y), mm(z));
const reference = new THREE.Group();
scene.add(reference);
const halfW = layout.width / 2;
const halfD = layout.depth / 2;
line([v(-halfW, 10, -halfD), v(halfW, 10, -halfD), v(halfW, 10, halfD), v(-halfW, 10, halfD), v(-halfW, 10, -halfD)], reference, true, 0x9aadb9);
line([v(-halfW, 10, 0), v(halfW, 10, 0)], reference, true, 0x879ba6);
label('屋脊参考 · 此处无立柱', v(0, 12, 0), reference, 'axis-label');
label('北 N', v(0, 30, halfD + 500), reference, 'axis-label');
label('南 S', v(0, 30, -halfD - 500), reference, 'axis-label');
label('东 E', v(halfW + 600, 30, 0), reference, 'axis-label');
label('西 W', v(-halfW - 600, 30, 0), reference, 'axis-label');

const dimensions = new THREE.Group();
scene.add(dimensions);
function dimension(a, b, text, parent = dimensions) {
  const start = v(...a); const end = v(...b);
  line([start, end], parent);
  const perpendicular = new THREE.Vector3().subVectors(end, start).normalize().cross(new THREE.Vector3(0, 1, 0));
  if (perpendicular.length() < 0.01) perpendicular.set(1, 0, 0);
  perpendicular.multiplyScalar(0.1);
  for (const point of [start, end]) line([point.clone().sub(perpendicular), point.clone().add(perpendicular)], parent);
  label(text, start.clone().add(end).multiplyScalar(0.5), parent);
}
dimension([-halfW, 35, -halfD - 1100], [halfW, 35, -halfD - 1100], `组件阵列宽 ${format(layout.width)}`);
dimension([halfW + 900, 35, -halfD], [halfW + 900, 35, halfD], `南北投影 ${format(layout.depth)}`);
dimension([layout.xs[0], 35, layout.zs[0] - 300], [layout.xs[1], 35, layout.zs[0] - 300], `榀间距 ${format(layout.frameSpacing)}`);
dimension([layout.xs.at(-1) + 350, 35, layout.zs[0]], [layout.xs.at(-1) + 350, 35, layout.zs[1]], `柱跨 ${format(layout.rowSpacing)}`);
const low = layout.columns[0];
dimension([low.x - 400, 0, low.z], [low.x - 400, low.lowHeight, low.z], '最低顶边 3000');
const stageTwoDimensions = new THREE.Group();
dimensions.add(stageTwoDimensions);
label('南坡 5°', v(layout.xs[0] - 250, layout.topAt(-halfD / 2) + 200, -halfD / 2), stageTwoDimensions);
label('北坡 5°', v(layout.xs[0] - 250, layout.topAt(halfD / 2) + 200, halfD / 2), stageTwoDimensions);
label('屋脊连接板 120 × 100', v(layout.xs[0], stageTwoPlan.ridgeTop + 180, 0), stageTwoDimensions);
dimension([layout.xs.at(-1) + 300, 0, layout.zs[0]], [layout.xs.at(-1) + 300, 1200, layout.zs[0]], '腰梁中心 1200', stageTwoDimensions);
const stageThreeDimensions = new THREE.Group();
dimensions.add(stageThreeDimensions);
const firstLines = stageThreePlan.parts.filter(p => p.side === -1);
const capLabels = new THREE.Group();
scene.add(capLabels);
const capAnnotations = [-1, 1].map(side => ({ side,
  leader: line([new THREE.Vector3(), new THREE.Vector3()], capLabels),
  text: label('塑料封堵', new THREE.Vector3(), capLabels) }));
capLabels.visible = false;
let currentView = 'overview';
function updateCapLabels(name) {
  const tube = name === 'tube';
  const overall = ['overview', 'top', 'south', 'west'].includes(name);
  capLabels.visible = activeStage >= 3 && document.querySelector('#dimensions').checked && (tube || overall);
  const p = tube && selected?.userData.type === '檩条' ? selected.userData : stageThreePlan.parts[0];
  for (const item of capAnnotations) {
    const anchor = v(item.side * (p.length / 2 + 2), p.center[1], p.center[2]);
    const position = anchor.clone().add(tube ? v(item.side * 35, 80, -60) : v(item.side * 300, 250, -250));
    const attribute = item.leader.geometry.getAttribute('position');
    attribute.setXYZ(0, ...anchor.toArray()); attribute.setXYZ(1, ...position.toArray());
    attribute.needsUpdate = true;
    item.leader.geometry.computeBoundingSphere();
    item.text.position.copy(position);
  }
}
for (const [a, b, text] of [[firstLines[0], firstLines[1], '同一排组件下两道檩条中心距 1400（沿坡）'], [firstLines[1], firstLines[2], '相邻两排组件间檩条中心距 989（沿坡）']]) {
  dimension([layout.xs[0] - 300, a.top[1] + 100, a.top[2]], [layout.xs[0] - 300, b.top[1] + 100, b.top[2]], text, stageThreeDimensions);
}
const stageFourDimensions = new THREE.Group();
dimensions.add(stageFourDimensions);
const seamPoint = stageFourPlan.at(-1, stageFourPlan.rowSeams[0], stageFourPlan.drainXs[2], 70);
label('槽高65 / 檩条高70 · 法向差5 mm', v(seamPoint[0], seamPoint[1] + 140, seamPoint[2]), stageFourDimensions);
const x0 = stageFourPlan.drainXs[0]; const x1 = stageFourPlan.drainXs[1];
const d0 = stageFourPlan.at(-1, 5700, x0, 0); const d1 = stageFourPlan.at(-1, 5700, x1, 0);
dimension(d0, d1, `3#均分间距 ${format(stageFourPlan.drainSpacing)}`, stageFourDimensions);

const waterTypeLabels = new THREE.Group();
dimensions.add(waterTypeLabels);
const gutter = stageFourPlan.parts.find(p => p.type === '天沟' && p.side === -1);
const waterAnnotations = [
  ['1#水槽', stageFourPlan.at(-1, 1100, stageFourPlan.boundaryXs[12], 70), [-250, 600, -400]],
  ['2#水槽', stageFourPlan.at(-1, stageFourPlan.rowSeams[0], layout.width * 0.3, 65), [250, 900, -250]],
  ['3#水槽', stageFourPlan.at(-1, 4600, layout.width / 2, 0), [700, 700, 0]],
  ['屋脊水槽', stageFourPlan.ridgePoint(layout.width * 0.3, 0, 0), [0, 700, 350]],
  ['天沟', stageFourPlan.at(-1, gutter.innerS + 150, layout.width * 0.25, 110), [0, 450, -600]],
];
for (const [text, point, offset] of waterAnnotations) {
  const anchor = v(...point); const position = anchor.clone().add(v(...offset));
  line([anchor, position], waterTypeLabels);
  label(text, position, waterTypeLabels);
}

const localAnnotations = new THREE.Group(); scene.add(localAnnotations);
const localItems = Array.from({ length: 3 }, () => {
  const group = new THREE.Group(); localAnnotations.add(group);
  return { group, leader: line([new THREE.Vector3(), new THREE.Vector3()], group),
    text: label('', new THREE.Vector3(), group) };
});
function setLocalAnnotations(entries) {
  localAnnotations.visible = document.querySelector('#dimensions').checked && entries.length > 0;
  localItems.forEach((item, i) => {
    item.group.visible = i < entries.length;
    if (!entries[i]) return;
    const [text, point, offset] = entries[i];
    const anchor = v(...point); const position = anchor.clone().add(v(...offset));
    item.text.element.textContent = text; item.text.position.copy(position);
    const attribute = item.leader.geometry.getAttribute('position');
    attribute.setXYZ(0, ...anchor.toArray()); attribute.setXYZ(1, ...position.toArray());
    attribute.needsUpdate = true; item.leader.geometry.computeBoundingSphere();
  });
}

const highlight = new THREE.Box3Helper(new THREE.Box3(), 0x158b92);
highlight.visible = false;
scene.add(highlight);
let selected = null;
const selection = document.querySelector('#selection');
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let down = null;
renderer.domElement.addEventListener('pointerdown', event => { down = [event.clientX, event.clientY]; });
renderer.domElement.addEventListener('pointerup', event => {
  if (assembly.running) return;
  if (!down || event.button !== 0 || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(selectable, true)[0];
  if (!hit) { resetSelection(); return; }
  selected = hit.object;
  while (!selected.userData.id && selected.parent) selected = selected.parent;
  highlight.box.setFromObject(selected);
  highlight.visible = true;
  const info = selected.userData;
  const details = info.stage >= 2 ? `${info.length ? `中心线／轴线长 ${format(info.length)} mm · ` : ''}${info.details}` :
    `柱顶低边 ${format(info.lowHeight)} / 高边 ${format(info.highHeight)} mm · ${info.perimeter ? '外围立柱，4块加劲肋' : '内部立柱，无加劲肋'}`;
  selection.innerHTML = `<strong>${info.id} · ${info.type} · ${info.dimensions}</strong><span>X ${format(info.x)} / Z ${format(info.z)} mm</span><span>${details}</span>`;
});

function resetSelection() {
  highlight.visible = false;
  selected = null;
  selection.innerHTML = '<strong>点击构件查看尺寸及节点信息</strong><span class="desktop-hint">左键旋转 · 滚轮缩放 · 右键平移</span><span class="mobile-hint">单指旋转 · 双指捏合缩放 · 双指平移</span>';
}

function syncAnimationAnnotations() {
  const visible = !assembly.running && document.querySelector('#dimensions').checked;
  annotationTexts.forEach(object => { object.visible = visible; });
  dimensions.visible = visible && ['overview', 'top', 'south', 'west'].includes(currentView);
  localAnnotations.visible = visible && ['foot', 'water', 'gutter'].includes(currentView);
  document.querySelector('.orientation').hidden = !visible;
  updateCapLabels(currentView);
  if (assembly.running) capLabels.visible = false;
}
function stopAssembly() {
  const running = assembly.running;
  assembly.finish();
  if (running) {
    renderer.shadowMap.needsUpdate = renderer.shadowMap.enabled;
    syncAnimationAnnotations();
    document.querySelector('#render-status').textContent = `阶段${activeStage} · 已就位`;
  }
}

let viewTransition = null;
function stopViewTransition() {
  if (!viewTransition) return;
  viewTransition = null;
  controls.update();
  controls.enableDamping = true;
}
controls.addEventListener('start', stopViewTransition);
function setView(name, animate = false) {
  stopViewTransition();
  animate = animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = animate ? {
    position: camera.position.clone(), target: controls.target.clone(), up: camera.up.clone(),
  } : null;
  controls.enableDamping = false;
  camera.up.set(0, 1, 0);
  currentView = name;
  updateCapLabels(name);
  setLocalAnnotations([]);
  waterTypeLabels.visible = name === 'overview' && activeStage >= 4;
  if (name === 'module' && activeStage === 5) {
    const p = selected?.userData.stage === 5 ? selected.userData : stageFivePlan.parts[0];
    const [x, y, z] = p.center.map(mm);
    controls.target.set(x, y, z);
    camera.position.set(x + 1.5, y + 2, z - 2.5);
    dimensions.visible = false;
  } else if (name === 'foot') {
    const info = selected?.userData;
    const c = info?.stage >= 2 ? layout.columns.find(c => c.id === info.columnId) || low : info || low;
    const x = mm(c.x); const z = mm(c.z);
    controls.target.set(x, 0.11, z);
    camera.position.set(x + 0.65, 0.52, z - 0.75);
    if (c.ribCount > 0) setLocalAnnotations([
      ['加劲肋', [c.x + layout.p.columnEastWest / 2 + 15, 40, c.z], [160, 110, -100]],
    ]);
    dimensions.visible = false;
  } else if (name === 'ridge' && activeStage >= 2) {
    const x = mm(layout.xs[selected?.userData.frame ?? 0]);
    const y = mm(stageTwoPlan.ridgeTop);
    controls.target.set(x, y - 0.05, 0);
    camera.position.set(x - 0.75, y + 0.55, -0.9);
    dimensions.visible = false;
  } else if (name === 'purlin' && activeStage >= 3) {
    const p = selected?.userData.type === '檩条' ? selected.userData : stageThreePlan.parts[0];
    const x = mm(layout.xs[0]); const y = mm(p.bottom[1]); const z = mm(p.bottom[2]);
    controls.target.set(x, y + 0.03, z);
    camera.position.set(x - 0.65, y + 0.6, z - 0.8);
    dimensions.visible = false;
  } else if (name === 'tube' && activeStage >= 3) {
    const p = selected?.userData.type === '檩条' ? selected.userData : stageThreePlan.parts[0];
    const x = -mm(p.length / 2); const y = mm(p.center[1]); const z = mm(p.center[2]);
    controls.target.set(x, y, z);
    camera.position.set(x - 0.35, y + 0.045, z - 0.035);
    dimensions.visible = false;
  } else if (name === 'water' && activeStage >= 4) {
    const p = selected?.userData.stage === 4 ? selected.userData : null;
    const side = p?.side || -1;
    const nearest = (values, target) => values.reduce((a, b) => Math.abs(a - target) < Math.abs(b - target) ? a : b);
    const drainX = nearest(stageFourPlan.drainXs, p?.x ?? stageFourPlan.drainXs[2]);
    const s = nearest(stageFourPlan.rowSeams, p?.seam ?? p?.from ?? stageFourPlan.rowSeams[0]);
    const focus = stageFourPlan.at(side, s + 40, drainX, 0);
    const [x, y, z] = focus.map(mm);
    controls.target.set(x, y, z);
    camera.position.set(x - 0.6, y + 0.45, z - 0.65);
    setLocalAnnotations([
      ['1#水槽', stageFourPlan.at(side, s - 90, nearest(stageFourPlan.boundaryXs, drainX), 70), [-160, 150, -80]],
      ['2#水槽', stageFourPlan.at(side, s, drainX + 160, 65), [120, 200, -60]],
      ['3#水槽', stageFourPlan.at(side, s + 180, drainX, -32.5), [-150, 80, side * 140]],
    ]);
    dimensions.visible = false;
  } else if (name === 'gutter' && activeStage >= 4) {
    const p = stageFourPlan.parts.find(p => p.type === '天沟' && p.side === -1);
    const x = mm(layout.xs[0]); const y = mm(p.focus[1]); const z = mm(p.focus[2]);
    controls.target.set(x, y, z);
    camera.position.set(x - 0.8, y + 0.7, z - 0.9);
    const auxiliary = stageFourPlan.parts.find(p => p.id === 'AE-S1');
    const bracket = stageFourPlan.parts.find(p => p.id === 'AB-S1');
    setLocalAnnotations([
      ['天沟', stageFourPlan.at(-1, p.innerS + 150, layout.xs[0] - 200, 110), [-160, 200, -100]],
      ['天沟辅助方管', auxiliary.focus, [-140, 200, 120]],
      ['七字形方管托架', bracket.focus, [200, -100, -160]],
    ]);
    dimensions.visible = false;
  } else {
    controls.target.set(0, name === 'top' ? 0 : 1.5, 0);
    if (name === 'top') { camera.position.set(0, 38, -0.001); camera.up.set(0, 0, 1); }
    else if (name === 'south') camera.position.set(0, 5, -38);
    else if (name === 'west') camera.position.set(-29, 5, 0);
    else camera.position.set(25, 21, -29);
    dimensions.visible = document.querySelector('#dimensions').checked;
  }
  camera.lookAt(controls.target);
  controls.update();
  if (start) {
    const end = { position: camera.position.clone(), target: controls.target.clone(), up: camera.up.clone() };
    camera.position.copy(start.position);
    controls.target.copy(start.target);
    camera.up.copy(start.up);
    camera.lookAt(controls.target);
    viewTransition = { start, end, startedAt: performance.now() };
  } else controls.enableDamping = true;
  if (assembly.running) syncAnimationAnnotations();
  document.querySelectorAll('[data-view]').forEach(button => button.classList.toggle('selected', button.dataset.view === name));
}
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
  if (button.dataset.view === currentView) return;
  setView(button.dataset.view, true);
}));
document.querySelector('#dimensions').addEventListener('change', event => {
  dimensions.visible = event.target.checked && ['overview', 'top', 'south', 'west'].includes(currentView);
  annotationTexts.forEach(object => { object.visible = event.target.checked; });
  document.querySelector('.orientation').hidden = !event.target.checked;
  updateCapLabels(currentView);
  localAnnotations.visible = event.target.checked && ['foot', 'water', 'gutter'].includes(currentView);
  syncAnimationAnnotations();
});

document.querySelector('#assembly-animation').addEventListener('change', event => {
  if (!event.target.checked) stopAssembly();
});
document.querySelector('#shadows').addEventListener('change', event => {
  const enabled = event.target.checked;
  renderer.shadowMap.enabled = enabled;
  sun.castShadow = enabled;
  renderer.shadowMap.needsUpdate = enabled;
  scene.traverse(object => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach(material => { material.needsUpdate = true; });
  });
});
const ribs = layout.columns.reduce((sum, c) => sum + c.ribCount, 0);
function switchStage(stage, fromMenu = false) {
  stopViewTransition();
  stopAssembly();
  renderer.shadowMap.needsUpdate = renderer.shadowMap.enabled;
  activeStage = stage;
  stageOne.group.visible = modelSource === 'three';
  if (blenderModel) blenderModel.group.visible = modelSource === 'blender';
  stageTwo.group.visible = modelSource === 'three' && stage >= 2;
  stageTwoDimensions.visible = stage >= 2;
  stageThree.group.visible = modelSource === 'three' && stage >= 3;
  stageThreeDimensions.visible = stage >= 3;
  stageFour.group.visible = modelSource === 'three' && stage >= 4;
  stageFourDimensions.visible = stage >= 4;
  stageFive.group.visible = modelSource === 'three' && stage === 5;
  selectable = [...stageOne.selectable, ...(stage >= 2 ? stageTwo.selectable : []), ...(stage >= 3 ? stageThree.selectable : []), ...(stage >= 4 ? stageFour.selectable : [])];
  resetSelection();
  if (stage === 5) selectable.push(...stageFive.selectable);
  if (modelSource === 'blender') {
    blenderModel.selectable.forEach(mesh => { mesh.visible = (mesh.userData.stage || 1) <= stage; });
    selectable = blenderModel.selectable.filter(mesh => mesh.visible);
  }
  const title = ['','立柱及柱脚','斜梁及支撑','檩条','水槽及天沟','组件'][stage];
  document.querySelector('#stage-eyebrow').textContent = `施工阶段预览 / 0${stage}`;
  document.querySelector('#stage-title').textContent = title;
  document.querySelector('#counts-title').textContent = `累计构件 / 阶段${stage}`;
  document.querySelector('#render-status').textContent = `阶段${stage} · ${title} · 已加载`;
  document.querySelector('#ridge-view').hidden = stage === 1;
  document.querySelector('#purlin-view').hidden = stage < 3;
  document.querySelector('#tube-view').hidden = stage < 3;
  document.querySelector('#water-view').hidden = stage < 4;
  document.querySelector('#gutter-view').hidden = stage < 4;
  document.querySelector('#module-view').hidden = stage < 5;
  document.querySelector('#approval').textContent = stage < 5 ? `第${stage}阶段已确认。可切换至第5阶段查看组件。` : '五个阶段均已确认，当前模型完成。可切换阶段与模型来源进行对比。';
  document.querySelectorAll('[data-stage-row]').forEach(row => row.classList.toggle('active', Number(row.dataset.stageRow) === stage));
  document.querySelectorAll('[data-stage]').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.stage) === stage)));
  const counts = [['立柱', `${layout.columns.length} 根`], ['柱脚底板', `${layout.columns.length} 块`], ['加劲肋', `${ribs} 块`]];
  if (stage >= 2) for (const type of ['斜梁', '屋脊连接板', '坡向斜撑', '腰梁', '八字撑']) counts.push([type, `${stageTwoPlan.parts.filter(p => p.type === type).length} ${type === '屋脊连接板' ? '块' : '根'}`]);
  if (stage >= 3) counts.push(['檩条', `${stageThreePlan.parts.length} 道`]);
  if (stage >= 4) for (const type of ['1#水槽','2#水槽','3#水槽','屋脊水槽','天沟','屋脊辅助梁','天沟辅助梁','天沟七字形方管托架','天沟端部封板']) counts.push([type, `${stageFourPlan.parts.filter(p => p.type === type).length} 件`]);
  counts.push(['柱网', `${layout.frameCount} 榀 × ${layout.rowCount} 排`]);
  if (stage === 5) counts.push(['光伏组件', '108 块']);
  document.querySelector('#counts').innerHTML = counts.map(([a, b]) => `<div class="count-row"><span>${a}</span><b>${b}</b></div>`).join('');
  const summary = stage === 1 ? [
    ['沿檩条榀间距', format(layout.frameSpacing), '≤3700 mm'],
    ['沿斜梁柱跨', format(layout.rowSpacing), '≤3600 mm'],
    ['最低 / 最高柱顶边', `3000 / ${format(Math.max(...layout.columns.map(c => c.highHeight)))}`, 'mm'],
    ['东西 / 南北内缩', '600 / 750', 'mm'],
  ] : stage === 2 ? [
    ['南坡 / 北坡', '5° / 5°', '坡面法向梁高100 mm'],
    ['屋脊梁顶高度', format(stageTwoPlan.ridgeTop), 'mm'],
    ['支撑中心线长度', format(stageTwoPlan.parts.find(p => p.type === '坡向斜撑').length), 'mm · 45°'],
    ['腰梁中心高度', '1200', 'mm · 躺放70×40'],
  ] : stage === 3 ? [
    ['檩条截面 / 长度', '40×70 / 23429', 'mm'],
    ['同排两道 / 相邻排间檩条中心距', '1400 / 989', 'mm · 沿坡距离'],
    ['斜梁支承交接', '12 × 8 = 96', '处'],
    ['东西端部悬挑', '545 / 545', 'mm · ≤650'],
  ] : stage === 5 ? [
    ['组件数量', '108', '南54 / 北54'],
    ['组件尺寸', '2384×1303×33', 'mm'],
    ['横向 / 沿坡净距', '5 / 5', 'mm'],
    ['双坡倾角', '5° / 5°', '底面贴合支承层'],
  ] : [
    ['1# / 2# / 3#水槽', '102 / 4 / 12', '段 / 道 / 道'],
    ['3#均分间距', format(stageFourPlan.drainSpacing), 'mm · ≤5232'],
    ['水槽 / 檩条法向高', '65 / 70', 'mm · 差5已保留'],
    ['天沟长度 / 方管壁厚', '23649 / 2', 'mm'],
  ];
  document.querySelector('#summary').innerHTML = summary.map(([title, value, limit]) => `<div class="summary-item"><span>${title}</span><b>${value}</b><small>${limit}</small></div>`).join('');
  document.querySelector('#check-status').textContent = `${checks.length + (stage >= 2 ? stageTwoChecks.length : 0) + (stage >= 3 ? stageThreeChecks.length : 0) + (stage >= 4 ? stageFourChecks.length : 0) + (stage === 5 ? stageFiveChecks.length : 0)}项几何约束通过`;
  document.querySelector('#stage-note').textContent = stage === 1 ? '虚线为组件阵列边界和屋脊参考；仅显示立柱及柱脚，后续结构隐藏。所有方管壁厚2 mm。' : stage === 2 ? '累计显示立柱、柱脚、双坡斜梁及支撑；全部方管为空心，壁厚2 mm；后续阶段未显示。' : stage === 3 ? '檩条顶面中心按组件背锁孔定位，底面贴合斜梁；12道是完整支承线，空心壁厚2 mm。水槽及组件未显示。' : '按确认保留65/70的5 mm差异；3#槽翼板位于檩条底面层、槽体下挂。檩条端部封堵并收于边槽外；斜梁收于天沟外。组件与落水管未生成。';
  if (stage === 5) document.querySelector('#stage-note').textContent = '108块组件，深蓝色面板、银色边框；组件底面贴支承层，保持5 mm净距。可切回阶段4检查遮蔽构件。';
  if (modelSource === 'blender') {
    document.querySelector('#render-status').textContent = `Blender · 阶段${stage} · 真实导出模型已加载`;
    document.querySelector('#approval').textContent = stage === 5 ? 'Blender五个阶段均已确认，当前模型完成。' : 'Blender当前阶段已确认，可切换第五阶段查看完整模型。';
    document.querySelector('#stage-note').textContent = stage === 5 ? 'Blender独立生成108块组件，2384×1303×33 mm，双向净距5 mm；深蓝面板、银色边框、背部空腔。可切回阶段4检查水槽。' : 'Blender独立生成，支持累计切换阶段1至5。水槽不透明灰色，方管空心壁厚2 mm，黑色塑料端盖厚2 mm；落水管未建模。';
  }
  if (!fromMenu) setView('overview');
  else {
    updateCapLabels(currentView);
    waterTypeLabels.visible = currentView === 'overview' && stage >= 4;
    if (stage < 4 && ['water', 'gutter'].includes(currentView)) setLocalAnnotations([]);
    syncAnimationAnnotations();
  }
  if (fromMenu && modelSource === 'three' && document.querySelector('#assembly-animation').checked) {
    assembly.start(stage, performance.now());
    syncAnimationAnnotations();
    document.querySelector('#render-status').textContent = `阶段${stage} · 组装示意中…`;
  }
}

async function loadBlenderModel() {
  if (!blenderLoad) blenderLoad = new GLTFLoader().loadAsync(new URL('../blender/stage-five.glb', import.meta.url).href, event => {
    if (event.lengthComputable && event.total > 0) {
      const percent = Math.min(100, Math.floor(event.loaded / event.total * 100));
      if (event.loaded >= event.total) showLoading('正在解析 Blender 模型…', null, 'GLB 下载完成，正在解析');
      else showLoading('正在下载 Blender 模型…', percent, `GLB 下载 · ${percent}%`);
    } else {
      showLoading('正在下载 Blender 模型…', null, `已下载 ${Math.round(event.loaded / 1024)} KB`);
    }
  }).then(gltf => {
    showLoading('正在解析 Blender 模型…', null, '文件已下载，正在处理构件');
    const group = gltf.scene;
    // glTF maps Blender north +Y to -Z; reflect it to match this project's north +Z.
    group.scale.z = -1;
    const meshes = [];
    group.traverse(mesh => {
      const modulePart = stageFivePlan.parts.find(p => p.id === mesh.name);
      if (modulePart) {
        mesh.userData = modulePart;
        meshes.push(mesh);
        return;
      }
      if (!mesh.isMesh) return;
      if (mesh.parent?.userData.stage === 5) return;
      const kind = mesh.userData.component_type;
      const waterPart = stageFourPlan.parts.find(p => p.id === mesh.name);
      if (waterPart) {
        mesh.userData = { ...waterPart, stage: 4 };
        if (!waterPart.outer) {
          mesh.material.polygonOffset = true;
          mesh.material.polygonOffsetFactor = -1;
          mesh.material.polygonOffsetUnits = -1;
        }
        meshes.push(mesh);
        return;
      }
      const purlin = stageThreePlan.parts.find(p => p.id === mesh.name || mesh.name.startsWith(`${p.id}-cap-`));
      if (purlin) {
        mesh.userData = { ...purlin, id: mesh.name, stage: 3,
          ...(kind === 'plastic_cap' ? { type: '塑料封堵', dimensions: '40×70 mm · 厚2 mm', details: '黑色塑料端盖 · 完整覆盖方管端面' } : {}) };
        meshes.push(mesh);
        return;
      }
      const structuralPart = stageTwoPlan.parts.find(p => p.id === mesh.name);
      if (structuralPart) {
        mesh.userData = { ...structuralPart, stage: 2 };
        meshes.push(mesh);
        return;
      }
      const column = layout.columns.find(c => mesh.name === c.id || mesh.name.startsWith(`${c.id}-`));
      if (!column) throw new Error(`未识别Blender构件：${mesh.name}`);
      mesh.userData = { ...column, id: mesh.name, type: { column: '立柱', plate: '柱脚底板', rib: '柱脚加劲肋' }[kind],
        dimensions: { column: '80×100 mm · 空心壁厚2 mm', plate: '250×250×2 mm', rib: '高100×外伸50×厚2 mm' }[kind] };
      meshes.push(mesh);
    });
    if (meshes.length !== 635) throw new Error(`Blender构件数异常：${meshes.length}`);
    enableModelShadows(group);
    group.visible = false; scene.add(group);
    blenderModel = { group, selectable: meshes };
  }).catch(error => { blenderLoad = null; throw error; });
  return blenderLoad;
}
document.querySelectorAll('[data-source]').forEach(button => button.addEventListener('click', async () => {
  const source = button.dataset.source;
  if (source === modelSource || sourceLoading) return;
  stopAssembly();
  if (source === 'blender') {
    sourceLoading = true;
    document.querySelectorAll('[data-source], [data-stage]').forEach(b => { b.disabled = true; });
    showLoading('正在下载 Blender 模型…', 0, 'GLB 下载 · 0%');
    document.querySelector('#render-status').textContent = '正在加载Blender交互模型…';
    try { await loadBlenderModel(); }
    catch (error) {
      loadingOverlay.hidden = true;
      document.querySelector('#render-status').textContent = `Blender加载失败：${error.message}`;
      return;
    } finally {
      sourceLoading = false;
      document.querySelectorAll('[data-source], [data-stage]').forEach(b => { b.disabled = false; });
    }
    savedThreeStage = activeStage;
  }
  modelSource = source;
  document.querySelector('#assembly-animation').disabled = source === 'blender';
  document.querySelector('#model-description').textContent = source === 'three'
    ? 'Three.js：用于网页三维展示的JavaScript库。本模型支持旋转、缩放、分阶段查看和结构标注。'
    : 'Blender：用于三维建模与渲染的开源软件。此处加载其独立建模后导出的模型，供交互查看和结构对比。';
  document.querySelectorAll('[data-source]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.source === source)));
  document.querySelectorAll('[data-stage]').forEach(b => { b.disabled = false; });
  switchStage(source === 'blender' ? 5 : savedThreeStage);
  if (source === 'blender') hideLoadingAfterRender = true;
}));
document.querySelectorAll('[data-stage]').forEach(button => button.addEventListener('click', () => {
  const stage = Number(button.dataset.stage);
  window.history.replaceState(null, '', `#stage-${stage}`);
  switchStage(stage, true);
}));
const initialStage = Number(window.location.hash.match(/^#stage-([12345])$/)?.[1] || 5);
switchStage(initialStage);

const resize = () => {
  const width = viewport.clientWidth; const height = viewport.clientHeight;
  renderer.setSize(width, height);
  labelRenderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
};
new ResizeObserver(resize).observe(viewport);
resize();
hideLoadingAfterRender = true;
renderer.setAnimationLoop(() => {
  if (viewTransition) {
    const { start, end, startedAt } = viewTransition;
    const progress = Math.min((performance.now() - startedAt) / 450, 1);
    const eased = progress * progress * (3 - 2 * progress);
    controls.target.lerpVectors(start.target, end.target, eased);
    const from = start.position.clone().sub(start.target);
    const to = end.position.clone().sub(end.target);
    const direction = from.clone().normalize().lerp(to.clone().normalize(), eased);
    if (direction.lengthSq() < 0.0001) direction.copy(to).normalize();
    const zoom = Math.sin(Math.PI * progress) ** 2 * Math.min(Math.max(from.length(), to.length()) * 0.08, 1.5);
    const distance = THREE.MathUtils.lerp(from.length(), to.length(), eased) + zoom;
    camera.position.copy(controls.target).add(direction.normalize().multiplyScalar(distance));
    camera.up.lerpVectors(start.up, end.up, eased).normalize();
    camera.lookAt(controls.target);
    if (progress === 1) {
      camera.position.copy(end.position);
      controls.target.copy(end.target);
      camera.up.copy(end.up);
      stopViewTransition();
    }
  }
  if (assembly.running) {
    assembly.update(performance.now());
    renderer.shadowMap.needsUpdate = renderer.shadowMap.enabled;
    if (!assembly.running) {
      syncAnimationAnnotations();
      document.querySelector('#render-status').textContent = `阶段${activeStage} · 组装示意完成`;
    }
  }
  controls.update();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  if (hideLoadingAfterRender) {
    loadingOverlay.hidden = true;
    hideLoadingAfterRender = false;
  }
});
}

start().catch(error => {
  document.querySelector('#loading-title').textContent = '模型加载失败';
  document.querySelector('#loading-progress').removeAttribute('value');
  document.querySelector('#loading-detail').textContent = error.message;
  document.querySelector('#render-status').textContent = '加载失败';
  console.error(error);
});
