/* =========================================================
   body3d.js — 3D human body for "Site of wound" (Three.js, bundled in vendor/)
   Drag to turn the body, click a part to mark it (red), click again to clear it.
   The page sets App.Body3D.get() (current region ids) and App.Body3D.toggle(id).
   ========================================================= */
(function (A) {
  'use strict';
  const B = A.Body3D = { get: () => [], toggle: () => {} };
  const BASE = 0xcfd5ee, RED = 0xe53935, HOVER = 0xaab3e6;

  A.mountFactories.body3d = function () {
    const wrap = document.createElement('div');
    wrap.className = 'body3d';
    if (!window.THREE || !hasGL()) {
      wrap.innerHTML = '<p class="small muted" style="margin:0">3D view is not available in this browser. Pick the parts below.</p>';
      wrap._onMount = () => {};
      return wrap;
    }
    const T = window.THREE;
    const canvasBox = document.createElement('div'); canvasBox.className = 'body3d-canvas';
    const tip = document.createElement('div'); tip.className = 'body3d-tip'; tip.hidden = true;
    const bar = document.createElement('div'); bar.className = 'body3d-bar';
    bar.innerHTML = ['Front', 'Back', 'Left side', 'Right side'].map((v, i) => '<button type="button" class="btn btn-ghost btn-sm" data-view="' + i + '">' + v + '</button>').join('') + '<span class="small muted">Drag to turn. Click a part to mark it.</span>';
    canvasBox.appendChild(tip); wrap.appendChild(canvasBox); wrap.appendChild(bar);

    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    canvasBox.appendChild(renderer.domElement);
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.set(0, 0.95, 3.6); camera.lookAt(0, 0.92, 0);
    scene.add(new T.HemisphereLight(0xffffff, 0x9aa0c0, 2.4));
    const key = new T.DirectionalLight(0xffffff, 2.2); key.position.set(1.5, 3, 4); scene.add(key);
    const rim = new T.DirectionalLight(0xffffff, 1.0); rim.position.set(-2, 2, -3); scene.add(rim);
    const body = new T.Group(); scene.add(body);
    const parts = [];

    function add(id, geo, x, y, z, rot, scale) {
      const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: BASE, roughness: 0.75, metalness: 0.02 }));
      m.position.set(x, y, z || 0);
      if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      if (scale) m.scale.set(scale[0], scale[1], scale[2]);
      m.userData.id = id; body.add(m); parts.push(m); return m;
    }
    const PI = Math.PI;
    const half = (r, h, front, rt) => new T.CylinderGeometry(r, rt || r, h, 32, 1, false, front ? -PI / 2 : PI / 2, PI);
    const cap = (r, len) => new T.CapsuleGeometry(r, len, 6, 16);
    // head: back half = scalp, front half = face
    add('head', new T.SphereGeometry(0.11, 32, 20, PI, PI), 0, 1.62, 0, null, [1, 1.12, 1]);
    add('face', new T.SphereGeometry(0.11, 32, 20, 0, PI), 0, 1.62, 0, null, [1, 1.12, 1]);
    add('neck', new T.CylinderGeometry(0.05, 0.055, 0.12, 20), 0, 1.47, 0);
    // trunk, split front / back
    add('chest', half(0.17, 0.27, true, 0.15), 0, 1.30, 0, null, [1, 1, 0.62]);
    add('upperback', half(0.17, 0.27, false, 0.15), 0, 1.30, 0, null, [1, 1, 0.62]);
    add('abdomen', half(0.15, 0.2, true, 0.155), 0, 1.065, 0, null, [1, 1, 0.62]);
    add('lowerback', half(0.15, 0.2, false, 0.155), 0, 1.065, 0, null, [1, 1, 0.62]);
    add('genital', half(0.155, 0.14, true, 0.14), 0, 0.895, 0, null, [1, 1, 0.66]);
    add('buttocks', half(0.155, 0.14, false, 0.14), 0, 0.895, 0, null, [1, 1, 0.66]);
    // arms and legs. The patient's left is on the viewer's right when facing the front.
    [['l', 1], ['r', -1]].forEach(([s, k]) => {
      add('shoulder_' + s, new T.SphereGeometry(0.065, 24, 16), k * 0.215, 1.405, 0);
      add('upperarm_' + s, cap(0.048, 0.2), k * 0.245, 1.235, 0, [0, 0, k * 0.12]);
      add('forearm_' + s, cap(0.042, 0.19), k * 0.272, 1.0, 0.01, [0, 0, k * 0.06]);
      add('hand_' + s, new T.SphereGeometry(0.05, 20, 14), k * 0.282, 0.835, 0.012, null, [0.8, 1.6, 0.55]);
      add('thigh_' + s, cap(0.072, 0.26), k * 0.088, 0.67, 0);
      add('knee_' + s, new T.SphereGeometry(0.062, 20, 14), k * 0.088, 0.5, 0.008);
      add('leg_' + s, cap(0.052, 0.27), k * 0.088, 0.3, 0);
      add('foot_' + s, new T.BoxGeometry(0.085, 0.055, 0.2), k * 0.09, 0.1, 0.04);
    });

    let rotY = 0, rotX = 0, hover = null, w = 300, h = 420;
    const ray = new T.Raycaster(), ptr = new T.Vector2();
    function paint() {
      const sel = B.get() || [];
      parts.forEach(m => m.material.color.setHex(sel.indexOf(m.userData.id) >= 0 ? RED : m === hover ? HOVER : BASE));
      body.rotation.set(rotX, rotY, 0);
      renderer.render(scene, camera);
    }
    function size(ph) {
      const cw = (ph && ph.clientWidth) || canvasBox.clientWidth || 300;
      w = Math.max(200, Math.min(520, cw));
      h = Math.round(Math.min(420, Math.max(280, w * 1.15)));
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    function pick(ev) {
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const hit = ray.intersectObjects(parts, false)[0];
      return hit ? hit.object : null;
    }
    let down = null, moved = false;
    const el = renderer.domElement;
    el.style.touchAction = 'none'; el.setAttribute('role', 'img'); el.setAttribute('aria-label', '3D body. Use the list of parts below if you cannot use the 3D view.');
    el.addEventListener('pointerdown', ev => { down = { x: ev.clientX, y: ev.clientY, ry: rotY, rx: rotX }; moved = false; el.setPointerCapture(ev.pointerId); });
    el.addEventListener('pointermove', ev => {
      if (down) {
        const dx = ev.clientX - down.x, dy = ev.clientY - down.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        rotY = down.ry + dx * 0.012; rotX = Math.max(-0.5, Math.min(0.5, down.rx + dy * 0.006)); paint(); return;
      }
      const m = pick(ev);
      if (m !== hover) { hover = m; paint(); }
      if (m) { tip.hidden = false; tip.textContent = A.region(m.userData.id).label; const r = canvasBox.getBoundingClientRect(); tip.style.left = (ev.clientX - r.left + 12) + 'px'; tip.style.top = (ev.clientY - r.top + 12) + 'px'; }
      else tip.hidden = true;
    });
    el.addEventListener('pointerup', ev => {
      const wasDown = down; down = null;
      if (!wasDown || moved) return;
      const m = pick(ev);
      if (m) B.toggle(m.userData.id);
    });
    el.addEventListener('pointerleave', () => { if (!down) { hover = null; tip.hidden = true; paint(); } });
    bar.addEventListener('click', ev => {
      const b = ev.target.closest('[data-view]'); if (!b) return;
      rotY = [0, PI, -PI / 2, PI / 2][+b.dataset.view]; rotX = 0; paint();
    });
    const onResize = () => { if (canvasBox.clientWidth > 0) { size(); paint(); } };
    if (window.ResizeObserver) new ResizeObserver(onResize).observe(canvasBox);
    else window.addEventListener('resize', onResize);
    wrap._onMount = ph => { size(ph); paint(); };
    return wrap;
  };
  function hasGL() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (x) { return false; } }
})(window.App);
