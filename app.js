const viewport = document.querySelector("#viewport");
const canvas = document.createElement("canvas");
canvas.setAttribute("aria-label", "Lienzo de edición 3D");
canvas.tabIndex = 0;
viewport.appendChild(canvas);
const ctx = canvas.getContext("2d");
const models = [];
const names = { box: "Cubo", sphere: "Esfera", cylinder: "Cilindro", cone: "Cono", torus: "Torus", knot: "Nudo", capsule: "Cápsula", icosahedron: "Icosaedro" };
const icons = { box: "▣", sphere: "◉", cylinder: "⬭", cone: "△", torus: "◎", knot: "♧", capsule: "▯", icosahedron: "◇" };
let selected = null;
let shapeCount = 0;
let mode = "translate";
let cameraYaw = 0.72;
let cameraPitch = 0.48;
let zoom = 1;
let showGrid = true;
let rigVisible = false;
let laserVisible = false;
let laserTimer = null;
let toastTimer;
let lastPointer = null;
let dragTarget = null;
let frames = 0;
let fpsTime = performance.now();

function makeMesh(type) {
  const vertices = [];
  const faces = [];
  const addVertex = (x, y, z) => (vertices.push([x, y, z]), vertices.length - 1);
  const triangle = (a, b, c) => faces.push([a, b, c]);
  const gridSurface = (rows, cols, point) => {
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) vertices.push(point(i / rows, j / cols));
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j;
      const b = a + cols + 1;
      triangle(a, b, a + 1);
      triangle(a + 1, b, b + 1);
    }
  };
  if (type === "box") {
    vertices.push([-0.6,-0.6,-0.6],[0.6,-0.6,-0.6],[0.6,0.6,-0.6],[-0.6,0.6,-0.6],[-0.6,-0.6,0.6],[0.6,-0.6,0.6],[0.6,0.6,0.6],[-0.6,0.6,0.6]);
    [[0,2,1,3],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]].forEach(([a,b,c,d]) => { triangle(a,b,d); triangle(b,c,d); });
  } else if (type === "sphere" || type === "icosahedron" || type === "capsule") {
    const lat = type === "icosahedron" ? 9 : 18;
    const lon = type === "icosahedron" ? 16 : 28;
    gridSurface(lat, lon, (u, v) => {
      const phi = u * Math.PI;
      const theta = v * Math.PI * 2;
      const y = Math.cos(phi) * 0.72;
      return [Math.sin(phi) * Math.cos(theta) * 0.72, type === "capsule" ? y * 1.48 : y, Math.sin(phi) * Math.sin(theta) * 0.72];
    });
  } else if (type === "cylinder" || type === "cone") {
    const sides = 32;
    for (let j = 0; j < sides; j++) {
      const a = j / sides * Math.PI * 2;
      addVertex(Math.cos(a) * 0.58, -0.65, Math.sin(a) * 0.58);
      addVertex(Math.cos(a) * (type === "cone" ? 0.001 : 0.58), 0.65, Math.sin(a) * (type === "cone" ? 0.001 : 0.58));
    }
    const bottom = addVertex(0, -0.65, 0);
    if (type === "cylinder") {
      const top = addVertex(0, 0.65, 0);
      for (let j = 0; j < sides; j++) {
        const n = (j + 1) % sides;
        triangle(j * 2, n * 2, j * 2 + 1);
        triangle(n * 2, n * 2 + 1, j * 2 + 1);
        triangle(bottom, n * 2, j * 2);
        triangle(top, j * 2 + 1, n * 2 + 1);
      }
    } else {
      for (let j = 0; j < sides; j++) triangle(bottom, ((j + 1) % sides) * 2, j * 2);
    }
  } else if (type === "torus") {
    gridSurface(16, 44, (u, v) => {
      const a = u * Math.PI * 2;
      const b = v * Math.PI * 2;
      const r = 0.43 + 0.17 * Math.cos(b);
      return [r * Math.cos(a), 0.17 * Math.sin(b), r * Math.sin(a)];
    });
  } else {
    gridSurface(14, 52, (u, v) => {
      const t = u * Math.PI * 2;
      const q = v * Math.PI * 2;
      const p = [0.42 * Math.cos(2 * t), 0.42 * Math.sin(3 * t), 0.42 * Math.sin(2 * t)];
      const tangent = [-0.84 * Math.sin(2 * t), 1.26 * Math.cos(3 * t), 0.84 * Math.cos(2 * t)];
      const tl = Math.hypot(...tangent);
      const T = tangent.map((x) => x / tl);
      let N = [T[1], -T[0], 0];
      let nl = Math.hypot(...N);
      if (nl < 0.05) { N = [1, 0, 0]; nl = 1; }
      N = N.map((x) => x / nl);
      const B = [T[1]*N[2]-T[2]*N[1], T[2]*N[0]-T[0]*N[2], T[0]*N[1]-T[1]*N[0]];
      return p.map((x, i) => x + 0.12 * (Math.cos(q) * N[i] + Math.sin(q) * B[i]));
    });
  }
  return { vertices, faces };
}

function addShape(type, options = {}) {
  shapeCount += 1;
  const hue = (shapeCount * 0.137 + 0.68) % 1;
  const color = options.color ?? `hsl(${Math.round(hue * 360)} 75% 68%)`;
  const mesh = {
    type,
    name: options.name ?? `${names[type]} ${shapeCount}`,
    geometry: makeMesh(type),
    position: options.position ? [...options.position] : [0, 0.75, 0],
    rotation: options.rotation ? [...options.rotation] : [0, 0, 0],
    scale: options.scale ? [...options.scale] : [1, 1, 1],
    color,
    roughness: options.roughness ?? 0.38,
    metalness: options.metalness ?? 0.12,
    edges: false,
  };
  models.push(mesh);
  selectObject(mesh);
  updateCount();
  return mesh;
}

function rotatePoint(p, r) {
  let [x, y, z] = p;
  let c = Math.cos(r[0]), s = Math.sin(r[0]);
  [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(r[1]); s = Math.sin(r[1]);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(r[2]); s = Math.sin(r[2]);
  [x, y] = [x * c - y * s, x * s + y * c];
  return [x, y, z];
}

function worldPoint(mesh, point) {
  const scaled = point.map((x, i) => x * mesh.scale[i]);
  const rotated = rotatePoint(scaled, mesh.rotation);
  return rotated.map((x, i) => x + mesh.position[i]);
}

function project(point) {
  const [x, y, z] = point.map((n, i) => n - [0, 0.65, 0][i]);
  const cy = Math.cos(cameraYaw), sy = Math.sin(cameraYaw);
  const x1 = x * cy - z * sy;
  const z1 = x * sy + z * cy;
  const cp = Math.cos(cameraPitch), sp = Math.sin(cameraPitch);
  const y1 = y * cp - z1 * sp;
  const depth = y * sp + z1 * cp;
  const perspective = 1 / Math.max(0.35, 1 + depth * 0.055);
  const scale = Math.min(canvas.clientWidth, canvas.clientHeight) * 0.115 * zoom * perspective;
  return { x: canvas.clientWidth * 0.5 + x1 * scale, y: canvas.clientHeight * 0.53 - y1 * scale, depth, scale };
}

function colorParts(color) {
  const match = color.match(/^#([0-9a-f]{6})$/i);
  if (match) {
    const num = Number.parseInt(match[1], 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }
  const hsl = color.match(/^hsl\((\d+)\s+([\d.]+)%\s+([\d.]+)%\)$/);
  if (!hsl) return [139, 120, 255];
  const h = Number(hsl[1]) / 360, s = Number(hsl[2]) / 100, l = Number(hsl[3]) / 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h * 12) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

function meshBounds(mesh) {
  const points = mesh.geometry.vertices.map((point) => worldPoint(mesh, point));
  return {
    min: [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i]))),
    max: [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i]))),
    points,
  };
}

function drawGrid() {
  if (!showGrid) return;
  ctx.lineWidth = 1;
  for (let i = -8; i <= 8; i++) {
    const alpha = i === 0 ? 0.44 : 0.18;
    ctx.strokeStyle = i === 0 ? `rgba(138,120,255,${alpha})` : `rgba(132,132,153,${alpha})`;
    for (const axis of [0, 1]) {
      const a = axis === 0 ? [-8, -0.02, i] : [i, -0.02, -8];
      const b = axis === 0 ? [8, -0.02, i] : [i, -0.02, 8];
      const pa = project(a), pb = project(b);
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    }
  }
}

function drawModels() {
  const triangles = [];
  for (const mesh of models) {
    const world = mesh.geometry.vertices.map((v) => worldPoint(mesh, v));
    const projected = world.map(project);
    const [r, g, b] = colorParts(mesh.color);
    mesh.geometry.faces.forEach((face) => {
      const a = world[face[0]], b0 = world[face[1]], c = world[face[2]];
      const u = b0.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]);
      const normal = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
      const nl = Math.hypot(...normal) || 1;
      const light = Math.max(0, (normal[0] * 0.45 + normal[1] * 0.78 + normal[2] * 0.48) / nl);
      const shade = Math.min(1.14, 0.48 + light * 0.64 + mesh.metalness * 0.06);
      triangles.push({
        mesh,
        pts: face.map((i) => projected[i]),
        depth: face.reduce((sum, i) => sum + projected[i].depth, 0) / 3,
        color: `rgb(${Math.round(r * shade)},${Math.round(g * shade)},${Math.round(b * shade)})`,
      });
    });
  }
  triangles.sort((a, b) => b.depth - a.depth);
  for (const tri of triangles) {
    ctx.beginPath();
    ctx.moveTo(tri.pts[0].x, tri.pts[0].y);
    ctx.lineTo(tri.pts[1].x, tri.pts[1].y);
    ctx.lineTo(tri.pts[2].x, tri.pts[2].y);
    ctx.closePath();
    ctx.fillStyle = tri.color;
    ctx.fill();
    if (tri.mesh.edges) {
      ctx.strokeStyle = "rgba(244,239,255,.55)";
      ctx.lineWidth = 0.65;
      ctx.stroke();
    }
  }
}

function drawRig() {
  if (!rigVisible || !selected) return;
  const bounds = meshBounds(selected);
  const centerX = (bounds.min[0] + bounds.max[0]) / 2;
  const centerZ = (bounds.min[2] + bounds.max[2]) / 2;
  const h = bounds.max[1] - bounds.min[1];
  const points = [
    [centerX, bounds.min[1] + h * 0.12, centerZ],
    [centerX, bounds.min[1] + h * 0.48, centerZ],
    [centerX, bounds.max[1] - h * 0.12, centerZ],
    [bounds.min[0] + (bounds.max[0]-bounds.min[0]) * 0.1, bounds.min[1] + h * 0.62, centerZ],
    [bounds.max[0] - (bounds.max[0]-bounds.min[0]) * 0.1, bounds.min[1] + h * 0.62, centerZ],
  ].map(project);
  ctx.strokeStyle = "#ff9dbe"; ctx.lineWidth = 2;
  [[0,1],[1,2],[1,3],[1,4]].forEach(([a,b]) => {
    ctx.beginPath(); ctx.moveTo(points[a].x, points[a].y); ctx.lineTo(points[b].x, points[b].y); ctx.stroke();
  });
  points.forEach((p) => {
    ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#bba5ff"; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1; ctx.stroke();
  });
}

function drawLaser() {
  if (!laserVisible || !selected) return;
  const bounds = meshBounds(selected);
  const pct = Number(document.querySelector("#layer-slider").value) / 100;
  const y = bounds.min[1] + (bounds.max[1] - bounds.min[1]) * pct;
  const margin = 0.12;
  const corners = [
    [bounds.min[0]-margin,y,bounds.min[2]-margin], [bounds.max[0]+margin,y,bounds.min[2]-margin],
    [bounds.max[0]+margin,y,bounds.max[2]+margin], [bounds.min[0]-margin,y,bounds.max[2]+margin],
  ].map(project);
  ctx.beginPath(); corners.forEach((p, i) => i ? ctx.lineTo(p.x,p.y) : ctx.moveTo(p.x,p.y)); ctx.closePath();
  ctx.fillStyle = "rgba(255,83,115,.08)"; ctx.fill();
  ctx.strokeStyle = "#ff667f"; ctx.lineWidth = 2; ctx.setLineDash([5,4]); ctx.stroke(); ctx.setLineDash([]);
  const marker = corners[0];
  ctx.beginPath(); ctx.arc(marker.x, marker.y, 4, 0, Math.PI * 2); ctx.fillStyle = "#ffbac5"; ctx.fill();
}

function drawSelection() {
  if (!selected) return;
  const bounds = meshBounds(selected);
  const projected = bounds.points.map(project);
  const minX = Math.min(...projected.map((p) => p.x)), maxX = Math.max(...projected.map((p) => p.x));
  const minY = Math.min(...projected.map((p) => p.y)), maxY = Math.max(...projected.map((p) => p.y));
  ctx.strokeStyle = "rgba(178,157,255,.55)"; ctx.lineWidth = 1; ctx.setLineDash([4,4]);
  ctx.strokeRect(minX - 5, minY - 5, maxX - minX + 10, maxY - minY + 10); ctx.setLineDash([]);
  const center = project(selected.position);
  const axes = [
    { key: 0, color: "#f18690", point: [0.8,0,0] },
    { key: 1, color: "#7dd7a9", point: [0,0.8,0] },
    { key: 2, color: "#83b9ff", point: [0,0,0.8] },
  ];
  axes.forEach((axis) => {
    const tip = project(worldPoint(selected, axis.point));
    ctx.beginPath(); ctx.moveTo(center.x, center.y); ctx.lineTo(tip.x, tip.y);
    ctx.strokeStyle = axis.color; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(tip.x, tip.y, 3.2, 0, Math.PI*2); ctx.fillStyle = axis.color; ctx.fill();
  });
}

function render(now) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * devicePixelRatio) || canvas.height !== Math.round(h * devicePixelRatio)) {
    canvas.width = Math.round(w * devicePixelRatio);
    canvas.height = Math.round(h * devicePixelRatio);
  }
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  drawGrid();
  drawModels();
  drawLaser();
  drawRig();
  drawSelection();
  frames++;
  if (now - fpsTime > 1000) {
    document.querySelector("#fps-counter").textContent = String(Math.round(frames * 1000 / (now - fpsTime)));
    frames = 0; fpsTime = now;
  }
  requestAnimationFrame(render);
}

function updateCount() {
  document.querySelector("#object-count").textContent = String(models.length);
}

function updateTree() {
  const tree = document.querySelector("#scene-tree");
  tree.replaceChildren();
  models.forEach((mesh) => {
    const item = document.createElement("button");
    item.className = `tree-item${mesh === selected ? " active" : ""}`;
    item.innerHTML = `<span class="tree-shape">${icons[mesh.type]}</span><span></span><span class="tree-visibility">◉</span>`;
    item.children[1].textContent = mesh.name;
    item.addEventListener("click", () => selectObject(mesh));
    tree.appendChild(item);
  });
}

function updateProperties() {
  if (!selected) return;
  document.querySelector("#property-name").textContent = selected.name;
  document.querySelector("#selection-name").textContent = selected.name;
  document.querySelector("#material-color").value = selected.color.startsWith("#") ? selected.color : "#8b78ff";
  document.querySelector("#material-swatch").style.background = selected.color;
  document.querySelector("#roughness-slider").value = Math.round(selected.roughness * 100);
  document.querySelector("#roughness-value").textContent = selected.roughness.toFixed(2);
  document.querySelector("#metalness-slider").value = Math.round(selected.metalness * 100);
  document.querySelector("#metalness-value").textContent = selected.metalness.toFixed(2);
  document.querySelector("#edges-toggle").checked = selected.edges;
  document.querySelectorAll("[data-transform]").forEach((input) => {
    const value = selected[input.dataset.transform][["x","y","z"].indexOf(input.dataset.axis)];
    input.value = (input.dataset.transform === "rotation" ? value * 180 / Math.PI : value).toFixed(2);
  });
  const bounds = meshBounds(selected);
  const size = bounds.max.map((v, i) => (v - bounds.min[i]).toFixed(1));
  document.querySelector("#selection-dimensions").textContent = size.join(" × ");
  document.querySelector("#rig-state").textContent = `Figura seleccionada: ${selected.name}`;
}

function selectObject(mesh) {
  selected = mesh;
  document.querySelector("#property-content").classList.toggle("hidden", !mesh);
  document.querySelector("#empty-properties").classList.toggle("hidden", Boolean(mesh));
  document.querySelector("#selection-chip").classList.toggle("hidden", !mesh);
  if (mesh) updateProperties();
  updateTree();
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 1900);
}

function serialize() {
  return models.map((mesh) => ({
    type: mesh.type,
    name: mesh.name,
    position: mesh.position,
    rotation: mesh.rotation,
    scale: mesh.scale,
    color: mesh.color,
    roughness: mesh.roughness,
    metalness: mesh.metalness,
  }));
}

function saveScene() {
  localStorage.setItem("visualizer58-scene", JSON.stringify(serialize()));
  document.querySelector("#save-state").textContent = "Guardado localmente";
  showToast("Proyecto guardado en este navegador");
}

function deleteSelected() {
  if (!selected) return;
  models.splice(models.indexOf(selected), 1);
  selectObject(models.at(-1) ?? null);
  updateCount();
  showToast("Figura eliminada");
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return [event.clientX - rect.left, event.clientY - rect.top];
}

canvas.addEventListener("pointerdown", (event) => {
  const [x, y] = canvasPoint(event);
  const candidates = models.map((mesh) => {
    const projected = meshBounds(mesh).points.map(project);
    const minX = Math.min(...projected.map((p) => p.x)) - 10;
    const maxX = Math.max(...projected.map((p) => p.x)) + 10;
    const minY = Math.min(...projected.map((p) => p.y)) - 10;
    const maxY = Math.max(...projected.map((p) => p.y)) + 10;
    const center = project(mesh.position);
    return { mesh, hit: x >= minX && x <= maxX && y >= minY && y <= maxY, distance: Math.hypot(x-center.x, y-center.y) };
  }).filter((item) => item.hit).sort((a,b) => a.distance - b.distance);
  if (candidates.length) {
    selectObject(candidates[0].mesh);
    dragTarget = selected;
    canvas.setPointerCapture(event.pointerId);
  } else {
    dragTarget = null;
  }
  lastPointer = [x,y];
});
canvas.addEventListener("pointermove", (event) => {
  if (!lastPointer) return;
  const [x,y] = canvasPoint(event);
  const dx = x-lastPointer[0], dy = y-lastPointer[1];
  if (event.buttons && dragTarget) {
    if (mode === "translate") {
      dragTarget.position[0] += dx * 0.012 / zoom;
      dragTarget.position[2] += dy * 0.012 / zoom;
    } else if (mode === "rotate") {
      dragTarget.rotation[1] += dx * 0.012;
      dragTarget.rotation[0] += dy * 0.012;
    } else {
      const factor = Math.max(0.1, 1 + (dx-dy) * 0.005);
      dragTarget.scale = dragTarget.scale.map((v) => Math.max(0.08, v * factor));
    }
    updateProperties();
  } else if (event.buttons) {
    cameraYaw += dx * 0.007;
    cameraPitch = Math.max(-0.2, Math.min(1.25, cameraPitch + dy * 0.005));
  }
  lastPointer = [x,y];
});
canvas.addEventListener("pointerup", () => { lastPointer = null; dragTarget = null; });
canvas.addEventListener("pointercancel", () => { lastPointer = null; dragTarget = null; });
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  zoom = Math.max(0.45, Math.min(2.4, zoom * (event.deltaY > 0 ? 0.92 : 1.08)));
}, { passive: false });

document.querySelectorAll(".shape-button").forEach((button) => button.addEventListener("click", () => addShape(button.dataset.shape)));
document.querySelector("#add-cube").addEventListener("click", () => addShape("box"));
document.querySelectorAll("[data-mode]").forEach((button) => button.addEventListener("click", () => {
  mode = button.dataset.mode;
  document.querySelectorAll("[data-mode]").forEach((tool) => tool.classList.toggle("active", tool === button));
}));
document.querySelector("#duplicate-object").addEventListener("click", () => {
  if (!selected) return;
  const copy = addShape(selected.type, { name: `${selected.name} copia`, color: selected.color, roughness: selected.roughness, metalness: selected.metalness, position: [selected.position[0]+0.4, selected.position[1]+0.15, selected.position[2]+0.4], rotation: [...selected.rotation], scale: [...selected.scale] });
  showToast(`${copy.name} creada`);
});
document.querySelector("#delete-object").addEventListener("click", deleteSelected);
document.querySelector("#reset-camera").addEventListener("click", () => { cameraYaw = 0.72; cameraPitch = 0.48; zoom = 1; });
document.querySelector("#toggle-grid").addEventListener("click", (event) => {
  showGrid = !showGrid;
  event.currentTarget.classList.toggle("active", showGrid);
});
document.querySelector("#save-project").addEventListener("click", saveScene);
document.querySelector("#export-project").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ app: "visualizer58", version: "0.5.8", objects: serialize() }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = "visualizer58-escena.json"; anchor.click();
  URL.revokeObjectURL(url);
  showToast("Escena exportada como JSON");
});
document.querySelector("#rename-object").addEventListener("click", () => {
  if (!selected) return;
  const name = window.prompt("Nuevo nombre para la figura:", selected.name);
  if (name?.trim()) { selected.name = name.trim(); updateProperties(); updateTree(); }
});
document.querySelector("#reset-transform").addEventListener("click", () => {
  if (!selected) return;
  selected.position = [0,0.75,0]; selected.rotation = [0,0,0]; selected.scale = [1,1,1]; updateProperties();
});
document.querySelectorAll("[data-transform]").forEach((input) => input.addEventListener("change", () => {
  if (!selected) return;
  const axis = ["x","y","z"].indexOf(input.dataset.axis);
  let value = Number(input.value) || 0;
  if (input.dataset.transform === "rotation") value *= Math.PI / 180;
  selected[input.dataset.transform][axis] = value;
  updateProperties();
}));
document.querySelector("#material-color").addEventListener("input", (event) => {
  if (!selected) return;
  selected.color = event.target.value;
  document.querySelector("#material-swatch").style.background = selected.color;
});
document.querySelector("#roughness-slider").addEventListener("input", (event) => {
  if (!selected) return;
  selected.roughness = Number(event.target.value)/100;
  document.querySelector("#roughness-value").textContent = selected.roughness.toFixed(2);
});
document.querySelector("#metalness-slider").addEventListener("input", (event) => {
  if (!selected) return;
  selected.metalness = Number(event.target.value)/100;
  document.querySelector("#metalness-value").textContent = selected.metalness.toFixed(2);
});
document.querySelector("#edges-toggle").addEventListener("change", (event) => { if (selected) selected.edges = event.target.checked; });

document.querySelector("#rigging-toggle").addEventListener("click", () => {
  rigVisible = !rigVisible;
  document.querySelector("#rig-panel").classList.toggle("hidden", !rigVisible);
  document.querySelector("#rigging-toggle").classList.toggle("active", rigVisible);
});
document.querySelector("#close-rig").addEventListener("click", () => {
  rigVisible = false; document.querySelector("#rig-panel").classList.add("hidden"); document.querySelector("#rigging-toggle").classList.remove("active");
});
document.querySelector("#auto-rig").addEventListener("click", () => {
  if (!selected) { document.querySelector("#rig-state").textContent = "Añade o selecciona una figura primero."; return; }
  document.querySelector("#rig-state").textContent = `Esqueleto de prueba: ${selected.name} · 5 articulaciones`;
  showToast("Esqueleto de prueba creado");
});
document.querySelector("#laser-toggle").addEventListener("click", () => {
  laserVisible = !laserVisible;
  document.querySelector("#laser-panel").classList.toggle("hidden", !laserVisible);
  document.querySelector("#laser-toggle").classList.toggle("active", laserVisible);
});
document.querySelector("#close-laser").addEventListener("click", () => {
  laserVisible = false; document.querySelector("#laser-panel").classList.add("hidden"); document.querySelector("#laser-toggle").classList.remove("active");
  clearInterval(laserTimer); laserTimer = null;
  document.querySelector("#preview-status").textContent = "Vista previa";
  document.querySelector("#laser-preview").textContent = "▶  Previsualizar recorrido";
});
document.querySelector("#layer-slider").addEventListener("input", (event) => { document.querySelector("#layer-value").textContent = `${event.target.value}%`; });
document.querySelector("#laser-preview").addEventListener("click", (event) => {
  if (!selected) { showToast("Selecciona una figura para ver el recorrido"); return; }
  if (laserTimer) {
    clearInterval(laserTimer); laserTimer = null;
    event.currentTarget.textContent = "▶  Previsualizar recorrido";
    document.querySelector("#preview-status").textContent = "Vista previa";
    return;
  }
  let value = 0;
  event.currentTarget.textContent = "Ⅱ  Detener recorrido";
  document.querySelector("#preview-status").textContent = "Simulando…";
  laserTimer = setInterval(() => {
    value = (value + 2) % 102;
    document.querySelector("#layer-slider").value = String(Math.min(value,100));
    document.querySelector("#layer-value").textContent = `${Math.min(value,100)}%`;
  }, 50);
});

window.addEventListener("keydown", (event) => {
  if (["INPUT","TEXTAREA"].includes(document.activeElement.tagName)) return;
  const modes = { w: "translate", e: "rotate", r: "scale" };
  if (modes[event.key.toLowerCase()]) {
    mode = modes[event.key.toLowerCase()];
    document.querySelectorAll("[data-mode]").forEach((button) => button.classList.toggle("active", button.dataset.mode === mode));
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d") { event.preventDefault(); document.querySelector("#duplicate-object").click(); }
  if (event.key === "Delete" || event.key === "Backspace") deleteSelected();
});

const resizeObserver = new ResizeObserver(() => {
  const rect = viewport.getBoundingClientRect();
  canvas.style.width = `${rect.width}px`;
  canvas.style.height = `${rect.height}px`;
});
resizeObserver.observe(viewport);
function loadScene() {
  try {
    const saved = JSON.parse(localStorage.getItem("visualizer58-scene") ?? "null");
    if (!Array.isArray(saved) || !saved.length) return false;
    saved.forEach((item) => addShape(item.type in names ? item.type : "box", item));
    return true;
  } catch (error) {
    console.warn("No se pudo cargar el proyecto guardado:", error);
    return false;
  }
}
if (!loadScene()) addShape("box", { name: "Cubo 1" });
requestAnimationFrame(render);
