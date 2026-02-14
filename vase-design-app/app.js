// ============================================================
// MakerLab - Make My Vase
// A web-based parametric vase designer with 3D preview
// ============================================================

(function () {
  'use strict';

  // ---- State ----
  const state = {
    // Profile points (normalized 0..1 for x=radius, 0..1 for y=bottom..top)
    profilePoints: [],
    params: {
      height: 120,
      topDiameter: 80,
      bottomDiameter: 60,
      thickness: 2,
      segments: 64,
      hSegments: 60,
      twist: 0,
      scallop: 0,
      scallopCount: 8,
      spiral: false,
      showBottom: true,
      smooth: true,
    },
    color: '#E8E8E8',
    material: 'silk',
    currentTool: 'select',
    selectedPoint: -1,
    dragging: false,
    undoStack: [],
    redoStack: [],
  };

  // ---- Preset Profiles ----
  const PRESETS = {
    classic: [
      { x: 0.50, y: 0.00 },
      { x: 0.38, y: 0.15 },
      { x: 0.30, y: 0.35 },
      { x: 0.28, y: 0.50 },
      { x: 0.32, y: 0.65 },
      { x: 0.42, y: 0.80 },
      { x: 0.55, y: 0.92 },
      { x: 0.60, y: 1.00 },
    ],
    modern: [
      { x: 0.40, y: 0.00 },
      { x: 0.40, y: 0.20 },
      { x: 0.40, y: 0.40 },
      { x: 0.40, y: 0.60 },
      { x: 0.40, y: 0.80 },
      { x: 0.40, y: 1.00 },
    ],
    bulb: [
      { x: 0.30, y: 0.00 },
      { x: 0.55, y: 0.15 },
      { x: 0.65, y: 0.35 },
      { x: 0.55, y: 0.55 },
      { x: 0.35, y: 0.70 },
      { x: 0.28, y: 0.85 },
      { x: 0.30, y: 1.00 },
    ],
    hourglass: [
      { x: 0.55, y: 0.00 },
      { x: 0.40, y: 0.15 },
      { x: 0.28, y: 0.35 },
      { x: 0.25, y: 0.50 },
      { x: 0.28, y: 0.65 },
      { x: 0.40, y: 0.85 },
      { x: 0.55, y: 1.00 },
    ],
    trumpet: [
      { x: 0.20, y: 0.00 },
      { x: 0.18, y: 0.20 },
      { x: 0.20, y: 0.40 },
      { x: 0.25, y: 0.55 },
      { x: 0.35, y: 0.70 },
      { x: 0.50, y: 0.85 },
      { x: 0.70, y: 1.00 },
    ],
    wave: [
      { x: 0.35, y: 0.00 },
      { x: 0.50, y: 0.12 },
      { x: 0.30, y: 0.28 },
      { x: 0.50, y: 0.42 },
      { x: 0.30, y: 0.58 },
      { x: 0.50, y: 0.75 },
      { x: 0.35, y: 0.88 },
      { x: 0.45, y: 1.00 },
    ],
  };

  // ---- Three.js Setup ----
  let scene, camera, renderer, controls, vaseMesh, vaseInnerMesh, bottomMesh, gridHelper;
  let animationId;

  function initThree() {
    const container = document.getElementById('viewport-3d');
    const w = container.clientWidth;
    const h = container.clientHeight;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1117);

    camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 2000);
    camera.position.set(0, 80, 200);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 50, 0);
    controls.update();

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(100, 200, 150);
    dirLight.castShadow = true;
    scene.add(dirLight);

    const dirLight2 = new THREE.DirectionalLight(0xffffff, 0.3);
    dirLight2.position.set(-100, 100, -100);
    scene.add(dirLight2);

    const rimLight = new THREE.DirectionalLight(0x4488ff, 0.2);
    rimLight.position.set(0, 50, -200);
    scene.add(rimLight);

    // Grid
    gridHelper = new THREE.GridHelper(200, 20, 0x263859, 0x1a2744);
    scene.add(gridHelper);

    // Floor
    const floorGeo = new THREE.PlaneGeometry(400, 400);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0d1117, roughness: 1 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.5;
    floor.receiveShadow = true;
    scene.add(floor);

    window.addEventListener('resize', onResize);
    animate();
  }

  function onResize() {
    const container = document.getElementById('viewport-3d');
    const w = container.clientWidth;
    const h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  function animate() {
    animationId = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }

  // ---- Material Factory ----
  function createVaseMaterial() {
    const color = new THREE.Color(state.color);
    const matType = state.material;
    const props = { color };

    switch (matType) {
      case 'matte':
        props.roughness = 0.9;
        props.metalness = 0.0;
        break;
      case 'glossy':
        props.roughness = 0.15;
        props.metalness = 0.05;
        break;
      case 'silk':
        props.roughness = 0.3;
        props.metalness = 0.3;
        break;
      case 'transparent':
        props.roughness = 0.1;
        props.metalness = 0.0;
        props.transparent = true;
        props.opacity = 0.5;
        break;
      case 'wood':
        props.roughness = 0.85;
        props.metalness = 0.0;
        props.color = new THREE.Color(state.color).lerp(new THREE.Color(0x8B6914), 0.5);
        break;
      case 'marble':
        props.roughness = 0.2;
        props.metalness = 0.1;
        props.color = new THREE.Color(state.color).lerp(new THREE.Color(0xEEEEEE), 0.4);
        break;
    }

    return new THREE.MeshStandardMaterial(props);
  }

  // ---- Catmull-Rom Spline Interpolation ----
  function catmullRom(points, numSamples) {
    if (points.length < 2) return points.slice();
    const result = [];
    // Pad ends
    const pts = [points[0], ...points, points[points.length - 1]];

    const totalSegments = pts.length - 3;
    for (let i = 0; i < numSamples; i++) {
      const t = (i / (numSamples - 1)) * totalSegments;
      const seg = Math.min(Math.floor(t), totalSegments - 1);
      const local = t - seg;

      const p0 = pts[seg];
      const p1 = pts[seg + 1];
      const p2 = pts[seg + 2];
      const p3 = pts[seg + 3];

      const tt = local;
      const tt2 = tt * tt;
      const tt3 = tt2 * tt;

      const x = 0.5 * ((2 * p1.x) +
        (-p0.x + p2.x) * tt +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * tt2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * tt3);

      const y = 0.5 * ((2 * p1.y) +
        (-p0.y + p2.y) * tt +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * tt2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * tt3);

      result.push({ x: Math.max(0.01, x), y });
    }
    return result;
  }

  // ---- Vase Geometry Generation ----
  function generateVaseGeometry() {
    const p = state.params;
    const profilePts = state.profilePoints.slice().sort((a, b) => a.y - b.y);

    if (profilePts.length < 2) return null;

    const smoothProfile = catmullRom(profilePts, p.hSegments + 1);
    const radialSegs = p.segments;
    const heightSegs = smoothProfile.length;

    const vertices = [];
    const indices = [];
    const normals = [];

    const twistRad = (p.twist * Math.PI) / 180;

    for (let j = 0; j < heightSegs; j++) {
      const pt = smoothProfile[j];
      const t = pt.y; // 0..1
      const baseRadius = pt.x * ((1 - t) * p.bottomDiameter + t * p.topDiameter) / 2;
      const y = t * p.height;

      for (let i = 0; i <= radialSegs; i++) {
        const theta = (i / radialSegs) * Math.PI * 2;
        const twistedTheta = theta + twistRad * t;

        let r = baseRadius;
        // Scallop
        if (p.scallop > 0) {
          r += Math.cos(twistedTheta * p.scallopCount) * p.scallop;
        }
        r = Math.max(0.1, r);

        const vx = Math.cos(twistedTheta) * r;
        const vz = Math.sin(twistedTheta) * r;
        vertices.push(vx, y, vz);

        // Approximate normals
        const nx = Math.cos(twistedTheta);
        const nz = Math.sin(twistedTheta);
        normals.push(nx, 0, nz);
      }
    }

    // Indices
    for (let j = 0; j < heightSegs - 1; j++) {
      for (let i = 0; i < radialSegs; i++) {
        const a = j * (radialSegs + 1) + i;
        const b = a + 1;
        const c = a + (radialSegs + 1);
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    return { geometry, smoothProfile };
  }

  function generateInnerGeometry(smoothProfile) {
    const p = state.params;
    if (p.spiral) return null; // Solid in spiral mode

    const radialSegs = p.segments;
    const heightSegs = smoothProfile.length;
    const twistRad = (p.twist * Math.PI) / 180;
    const vertices = [];
    const indices = [];

    for (let j = 0; j < heightSegs; j++) {
      const pt = smoothProfile[j];
      const t = pt.y;
      const baseRadius = pt.x * ((1 - t) * p.bottomDiameter + t * p.topDiameter) / 2 - p.thickness;
      const y = t * p.height;

      for (let i = 0; i <= radialSegs; i++) {
        const theta = (i / radialSegs) * Math.PI * 2;
        const twistedTheta = theta + twistRad * t;
        let r = baseRadius;
        if (p.scallop > 0) {
          r += Math.cos(twistedTheta * p.scallopCount) * p.scallop;
        }
        r = Math.max(0.1, r);
        vertices.push(Math.cos(twistedTheta) * r, y, Math.sin(twistedTheta) * r);
      }
    }

    for (let j = 0; j < heightSegs - 1; j++) {
      for (let i = 0; i < radialSegs; i++) {
        const a = j * (radialSegs + 1) + i;
        const b = a + 1;
        const c = a + (radialSegs + 1);
        const d = c + 1;
        // Reverse winding for inner surface
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  function generateBottomGeometry(smoothProfile) {
    const p = state.params;
    if (!p.showBottom) return null;

    const radialSegs = p.segments;
    const twistRad = (p.twist * Math.PI) / 180;
    const pt = smoothProfile[0];
    const outerR = pt.x * p.bottomDiameter / 2;
    const innerR = p.spiral ? 0 : Math.max(0.1, outerR - p.thickness);

    const vertices = [];
    const indices = [];

    // Center vertex
    vertices.push(0, 0, 0);

    for (let i = 0; i <= radialSegs; i++) {
      const theta = (i / radialSegs) * Math.PI * 2;
      let r = outerR;
      if (p.scallop > 0) {
        r += Math.cos(theta * p.scallopCount) * p.scallop;
      }
      vertices.push(Math.cos(theta) * r, 0, Math.sin(theta) * r);
    }

    if (!p.spiral) {
      for (let i = 0; i <= radialSegs; i++) {
        const theta = (i / radialSegs) * Math.PI * 2;
        let r = innerR;
        if (p.scallop > 0) {
          r += Math.cos(theta * p.scallopCount) * p.scallop;
        }
        r = Math.max(0.1, r);
        vertices.push(Math.cos(theta) * r, 0, Math.sin(theta) * r);
      }

      // Bottom ring (outer to inner)
      for (let i = 0; i < radialSegs; i++) {
        const o1 = 1 + i;
        const o2 = 1 + i + 1;
        const i1 = 1 + (radialSegs + 1) + i;
        const i2 = 1 + (radialSegs + 1) + i + 1;
        indices.push(o1, o2, i1);
        indices.push(o2, i2, i1);
      }
    } else {
      // Solid bottom
      for (let i = 0; i < radialSegs; i++) {
        indices.push(0, 1 + i, 1 + i + 1);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  function updateVase() {
    // Remove old meshes
    if (vaseMesh) { scene.remove(vaseMesh); vaseMesh.geometry.dispose(); }
    if (vaseInnerMesh) { scene.remove(vaseInnerMesh); vaseInnerMesh.geometry.dispose(); }
    if (bottomMesh) { scene.remove(bottomMesh); bottomMesh.geometry.dispose(); }

    const result = generateVaseGeometry();
    if (!result) return;

    const mat = createVaseMaterial();
    mat.side = THREE.DoubleSide;

    vaseMesh = new THREE.Mesh(result.geometry, mat);
    if (state.params.smooth) {
      // Already computed vertex normals above
    } else {
      result.geometry.computeFlatVertexNormals
        ? result.geometry.computeFlatVertexNormals()
        : result.geometry.computeVertexNormals();
    }
    scene.add(vaseMesh);

    // Inner wall
    if (!state.params.spiral) {
      const innerGeo = generateInnerGeometry(result.smoothProfile);
      if (innerGeo) {
        const innerMat = createVaseMaterial();
        innerMat.side = THREE.DoubleSide;
        vaseInnerMesh = new THREE.Mesh(innerGeo, innerMat);
        scene.add(vaseInnerMesh);
      }
    }

    // Bottom
    const bottomGeo = generateBottomGeometry(result.smoothProfile);
    if (bottomGeo) {
      const bottomMat = createVaseMaterial();
      bottomMat.side = THREE.DoubleSide;
      bottomMesh = new THREE.Mesh(bottomGeo, bottomMat);
      scene.add(bottomMesh);
    }

    // Update info
    const vCount = result.geometry.attributes.position.count;
    const fCount = result.geometry.index ? result.geometry.index.count / 3 : 0;
    document.getElementById('info-vertices').textContent = `Vertices: ${vCount}`;
    document.getElementById('info-faces').textContent = `Faces: ${Math.round(fCount)}`;
  }

  // ---- Profile Canvas ----
  const canvas = document.getElementById('profile-canvas');
  const ctx = canvas.getContext('2d');

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width - 20;
    canvas.height = 340;
    drawProfile();
  }

  function profileToCanvas(pt) {
    const padding = 20;
    const w = canvas.width - 2 * padding;
    const h = canvas.height - 2 * padding;
    return {
      cx: padding + pt.x * w,
      cy: padding + (1 - pt.y) * h, // flip Y
    };
  }

  function canvasToProfile(cx, cy) {
    const padding = 20;
    const w = canvas.width - 2 * padding;
    const h = canvas.height - 2 * padding;
    return {
      x: Math.max(0.01, Math.min(1, (cx - padding) / w)),
      y: Math.max(0, Math.min(1, 1 - (cy - padding) / h)),
    };
  }

  function drawProfile() {
    const w = canvas.width;
    const h = canvas.height;
    const padding = 20;

    ctx.clearRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = '#1c2a4a';
    ctx.lineWidth = 1;
    const gridStep = 10;
    for (let i = 0; i <= gridStep; i++) {
      const x = padding + (i / gridStep) * (w - 2 * padding);
      const y = padding + (i / gridStep) * (h - 2 * padding);
      ctx.beginPath();
      ctx.moveTo(x, padding);
      ctx.lineTo(x, h - padding);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(padding, y);
      ctx.lineTo(w - padding, y);
      ctx.stroke();
    }

    // Center axis
    ctx.strokeStyle = '#263859';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(padding, h - padding);
    ctx.stroke();
    ctx.setLineDash([]);

    const pts = state.profilePoints.slice().sort((a, b) => a.y - b.y);
    if (pts.length < 2) {
      // Draw hint
      ctx.fillStyle = '#90a4ae';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Select a preset or click to add points', w / 2, h / 2);
      return;
    }

    // Smooth curve
    const smooth = catmullRom(pts, 100);

    // Draw filled profile area (mirror)
    ctx.beginPath();
    const first = profileToCanvas(smooth[0]);
    const mirrorFirst = { cx: 2 * padding - first.cx + 2 * padding, cy: first.cy };
    ctx.moveTo(first.cx, first.cy);
    for (let i = 1; i < smooth.length; i++) {
      const p = profileToCanvas(smooth[i]);
      ctx.lineTo(p.cx, p.cy);
    }
    // Mirror back
    for (let i = smooth.length - 1; i >= 0; i--) {
      const p = profileToCanvas(smooth[i]);
      ctx.lineTo(2 * padding - p.cx + 2 * padding, p.cy);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 200, 83, 0.08)';
    ctx.fill();

    // Draw curve
    ctx.beginPath();
    ctx.moveTo(first.cx, first.cy);
    for (let i = 1; i < smooth.length; i++) {
      const p = profileToCanvas(smooth[i]);
      ctx.lineTo(p.cx, p.cy);
    }
    ctx.strokeStyle = '#00C853';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Mirror curve
    ctx.beginPath();
    const mFirst = profileToCanvas(smooth[0]);
    ctx.moveTo(2 * padding - mFirst.cx + 2 * padding, mFirst.cy);
    for (let i = 1; i < smooth.length; i++) {
      const p = profileToCanvas(smooth[i]);
      ctx.lineTo(2 * padding - p.cx + 2 * padding, p.cy);
    }
    ctx.strokeStyle = 'rgba(0, 200, 83, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw points
    pts.forEach((pt, idx) => {
      const { cx, cy } = profileToCanvas(pt);
      const isSelected = idx === state.selectedPoint;

      ctx.beginPath();
      ctx.arc(cx, cy, isSelected ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? '#00E676' : '#00C853';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.stroke();
    });
  }

  // ---- Profile Canvas Interaction ----
  function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function findPointAt(cx, cy) {
    const pts = state.profilePoints;
    for (let i = 0; i < pts.length; i++) {
      const p = profileToCanvas(pts[i]);
      const dx = p.cx - cx;
      const dy = p.cy - cy;
      if (Math.sqrt(dx * dx + dy * dy) < 12) return i;
    }
    return -1;
  }

  canvas.addEventListener('mousedown', (e) => {
    const pos = getCanvasPos(e);
    const idx = findPointAt(pos.x, pos.y);

    if (e.button === 2) {
      // Right click: delete
      e.preventDefault();
      if (idx >= 0) {
        pushUndo();
        state.profilePoints.splice(idx, 1);
        state.selectedPoint = -1;
        drawProfile();
        updateVase();
      }
      return;
    }

    if (state.currentTool === 'select') {
      if (idx >= 0) {
        state.selectedPoint = idx;
        state.dragging = true;
      } else {
        state.selectedPoint = -1;
      }
    } else if (state.currentTool === 'add') {
      pushUndo();
      const profile = canvasToProfile(pos.x, pos.y);
      state.profilePoints.push(profile);
      state.selectedPoint = state.profilePoints.length - 1;
      state.dragging = true;
      updateVase();
    } else if (state.currentTool === 'delete') {
      if (idx >= 0) {
        pushUndo();
        state.profilePoints.splice(idx, 1);
        state.selectedPoint = -1;
        updateVase();
      }
    }
    drawProfile();
  });

  canvas.addEventListener('mousemove', (e) => {
    if (!state.dragging || state.selectedPoint < 0) return;
    const pos = getCanvasPos(e);
    const profile = canvasToProfile(pos.x, pos.y);
    state.profilePoints[state.selectedPoint] = profile;
    drawProfile();
    updateVase();
  });

  canvas.addEventListener('mouseup', () => {
    if (state.dragging && state.selectedPoint >= 0) {
      pushUndo();
    }
    state.dragging = false;
  });

  canvas.addEventListener('mouseleave', () => {
    state.dragging = false;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---- Undo / Redo ----
  function pushUndo() {
    state.undoStack.push(JSON.parse(JSON.stringify(state.profilePoints)));
    if (state.undoStack.length > 50) state.undoStack.shift();
    state.redoStack = [];
  }

  document.getElementById('btn-undo').addEventListener('click', () => {
    if (state.undoStack.length === 0) return;
    state.redoStack.push(JSON.parse(JSON.stringify(state.profilePoints)));
    state.profilePoints = state.undoStack.pop();
    drawProfile();
    updateVase();
  });

  document.getElementById('btn-redo').addEventListener('click', () => {
    if (state.redoStack.length === 0) return;
    state.undoStack.push(JSON.parse(JSON.stringify(state.profilePoints)));
    state.profilePoints = state.redoStack.pop();
    drawProfile();
    updateVase();
  });

  // ---- Tool Buttons ----
  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.currentTool = btn.id.replace('tool-', '');
    });
  });

  // ---- Preset Buttons ----
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      pushUndo();
      const name = btn.dataset.preset;
      state.profilePoints = JSON.parse(JSON.stringify(PRESETS[name]));
      drawProfile();
      updateVase();
    });
  });

  // ---- Parameter Controls ----
  function setupParam(id, prop, isFloat) {
    const range = document.getElementById(`param-${id}`);
    const num = document.getElementById(`param-${id}-val`);

    if (!range || !num) return;

    range.addEventListener('input', () => {
      const val = isFloat ? parseFloat(range.value) : parseInt(range.value);
      num.value = val;
      state.params[prop] = val;
      updateVase();
    });

    num.addEventListener('change', () => {
      const val = isFloat ? parseFloat(num.value) : parseInt(num.value);
      range.value = val;
      state.params[prop] = val;
      updateVase();
    });
  }

  setupParam('height', 'height', false);
  setupParam('top-diameter', 'topDiameter', false);
  setupParam('bottom-diameter', 'bottomDiameter', false);
  setupParam('thickness', 'thickness', true);
  setupParam('segments', 'segments', false);
  setupParam('h-segments', 'hSegments', false);
  setupParam('twist', 'twist', false);
  setupParam('scallop', 'scallop', true);
  setupParam('scallop-count', 'scallopCount', false);

  // Toggles
  document.getElementById('param-spiral').addEventListener('change', (e) => {
    state.params.spiral = e.target.checked;
    updateVase();
  });
  document.getElementById('param-bottom').addEventListener('change', (e) => {
    state.params.showBottom = e.target.checked;
    updateVase();
  });
  document.getElementById('param-smooth').addEventListener('change', (e) => {
    state.params.smooth = e.target.checked;
    updateVase();
  });

  // ---- Color & Material ----
  document.querySelectorAll('.color-swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
      document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
      swatch.classList.add('active');
      state.color = swatch.dataset.color;
      updateVase();
    });
  });

  document.getElementById('param-material').addEventListener('change', (e) => {
    state.material = e.target.value;
    updateVase();
  });

  // ---- View Buttons ----
  document.getElementById('view-front').addEventListener('click', () => {
    camera.position.set(0, state.params.height / 2, 200);
    controls.target.set(0, state.params.height / 2, 0);
    controls.update();
  });
  document.getElementById('view-side').addEventListener('click', () => {
    camera.position.set(200, state.params.height / 2, 0);
    controls.target.set(0, state.params.height / 2, 0);
    controls.update();
  });
  document.getElementById('view-top').addEventListener('click', () => {
    camera.position.set(0, 250, 0.1);
    controls.target.set(0, 0, 0);
    controls.update();
  });
  document.getElementById('view-reset').addEventListener('click', () => {
    camera.position.set(0, 80, 200);
    controls.target.set(0, 50, 0);
    controls.update();
  });

  // ---- STL Export ----
  function geometryToSTL(geometry) {
    const positions = geometry.attributes.position;
    const index = geometry.index;

    let triangles = '';
    let triCount = 0;

    function addTriangle(ax, ay, az, bx, by, bz, cx, cy, cz) {
      // Compute normal
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len; ny /= len; nz /= len;

      triangles += `facet normal ${nx} ${ny} ${nz}\n`;
      triangles += `  outer loop\n`;
      triangles += `    vertex ${ax} ${ay} ${az}\n`;
      triangles += `    vertex ${bx} ${by} ${bz}\n`;
      triangles += `    vertex ${cx} ${cy} ${cz}\n`;
      triangles += `  endloop\n`;
      triangles += `endfacet\n`;
      triCount++;
    }

    if (index) {
      for (let i = 0; i < index.count; i += 3) {
        const ia = index.getX(i), ib = index.getX(i + 1), ic = index.getX(i + 2);
        addTriangle(
          positions.getX(ia), positions.getY(ia), positions.getZ(ia),
          positions.getX(ib), positions.getY(ib), positions.getZ(ib),
          positions.getX(ic), positions.getY(ic), positions.getZ(ic)
        );
      }
    } else {
      for (let i = 0; i < positions.count; i += 3) {
        addTriangle(
          positions.getX(i), positions.getY(i), positions.getZ(i),
          positions.getX(i + 1), positions.getY(i + 1), positions.getZ(i + 1),
          positions.getX(i + 2), positions.getY(i + 2), positions.getZ(i + 2)
        );
      }
    }

    return `solid vase\n${triangles}endsolid vase\n`;
  }

  function exportSTL() {
    const geometries = [];
    if (vaseMesh) geometries.push(vaseMesh.geometry);
    if (vaseInnerMesh) geometries.push(vaseInnerMesh.geometry);
    if (bottomMesh) geometries.push(bottomMesh.geometry);

    if (geometries.length === 0) return;

    let stl = 'solid vase\n';
    geometries.forEach(geo => {
      const partial = geometryToSTL(geo);
      // Strip solid/endsolid lines
      const lines = partial.split('\n').filter(l => !l.startsWith('solid') && !l.startsWith('endsolid'));
      stl += lines.join('\n') + '\n';
    });
    stl += 'endsolid vase\n';

    const blob = new Blob([stl], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my-vase.stl';
    a.click();
    URL.revokeObjectURL(url);
  }

  document.getElementById('btn-export-stl').addEventListener('click', exportSTL);

  // ---- OBJ Export ----
  function exportOBJ() {
    const geometries = [];
    if (vaseMesh) geometries.push(vaseMesh.geometry);
    if (vaseInnerMesh) geometries.push(vaseInnerMesh.geometry);
    if (bottomMesh) geometries.push(bottomMesh.geometry);

    if (geometries.length === 0) return;

    let obj = '# Make My Vase - OBJ Export\n';
    let vertexOffset = 0;

    geometries.forEach((geo, gi) => {
      const positions = geo.attributes.position;
      const index = geo.index;

      obj += `g part_${gi}\n`;

      for (let i = 0; i < positions.count; i++) {
        obj += `v ${positions.getX(i).toFixed(4)} ${positions.getY(i).toFixed(4)} ${positions.getZ(i).toFixed(4)}\n`;
      }

      if (index) {
        for (let i = 0; i < index.count; i += 3) {
          const a = index.getX(i) + 1 + vertexOffset;
          const b = index.getX(i + 1) + 1 + vertexOffset;
          const c = index.getX(i + 2) + 1 + vertexOffset;
          obj += `f ${a} ${b} ${c}\n`;
        }
      }

      vertexOffset += positions.count;
    });

    const blob = new Blob([obj], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my-vase.obj';
    a.click();
    URL.revokeObjectURL(url);
  }

  document.getElementById('btn-export-obj').addEventListener('click', exportOBJ);

  // ---- Keyboard Shortcuts ----
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'z') {
      e.preventDefault();
      document.getElementById('btn-undo').click();
    }
    if (e.ctrlKey && e.key === 'y') {
      e.preventDefault();
      document.getElementById('btn-redo').click();
    }
  });

  // ---- Init ----
  function init() {
    initThree();
    // Load classic preset by default
    state.profilePoints = JSON.parse(JSON.stringify(PRESETS.classic));
    resizeCanvas();
    updateVase();

    window.addEventListener('resize', () => {
      resizeCanvas();
    });
  }

  init();
})();
