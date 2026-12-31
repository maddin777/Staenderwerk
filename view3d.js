/* 3D-Ansicht. Zeichnet genau die Teile, die der Rechenkern liefert.
   three.js wird erst beim ersten Öffnen aus dem Netz geladen. */
(function () {
  'use strict';
  let T, scene, cam, ctl, ren, sun, box, host, cb, mesh, tafel = null, items = [], hit = [], extra, anim = null, ready = null, framed = false, queued = false, data, dead = false;
  const M = 0.001, COL = { Sturz: 0xcf9550, Schwelle: 0xc99a62, Rähm: 0xdcae74, Querriegel: 0xe9c48f, Sparren: 0xd9a868, Firstbohle: 0xc68c48, Gratsparren: 0xc68c48, Schifter: 0xe0b47a, Dachbalken: 0xd9a868, Pfette: 0xc68c48, Unterzug: 0xc68c48, Pfosten: 0xb98246, Mittelpfette: 0xc68c48, Kehlbalken: 0xe2b77d, Randbalken: 0xb98246, Bodenträger: 0xb98246, Bodenbalken: 0xc99a62, Auflagerholz: 0xb98246, Deckenbalken: 0xdcae74 };

  const PLATTE = { gipskarton: 0xe8e6e0, osb: 0xd0a76a, sperrholz: 0xd9b987, spanplatte: 0xc9b08a, holzfaserplatte: 0xb58f5f, zementplatte: 0xb9b9b4, zementluft: 0xb9b9b4 };

  const render = () => { if (queued || !ren) return; queued = true; requestAnimationFrame(() => { queued = false; step(); }); };
  function step() {
    if (anim) tick();
    const moved = ctl.update();
    ren.render(scene, cam);
    if (anim || moved) render();
  }

  function init(el, callbacks) {
    host = el; cb = callbacks;
    if (ready) return ready;
    ready = Promise.all([import('three'), import('three/addons/controls/OrbitControls.js')]).then(([three, oc]) => {
      T = three;
      ren = new T.WebGLRenderer({ antialias: true }); ren.setPixelRatio(Math.min(2, devicePixelRatio));
      ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
      host.replaceChildren(ren.domElement);
      scene = new T.Scene(); scene.background = new T.Color(0xe9e7e1); scene.fog = new T.Fog(0xe9e7e1, 60, 160);
      cam = new T.PerspectiveCamera(38, 1, 0.1, 400);
      ctl = new oc.OrbitControls(cam, ren.domElement); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI / 2 - 0.02; ctl.addEventListener('change', render);
      scene.add(new T.HemisphereLight(0xffffff, 0xd8d2c8, 1.45));
      sun = new T.DirectionalLight(0xfff8ee, 1.75); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
      const g = new T.Mesh(new T.PlaneGeometry(600, 600), new T.MeshStandardMaterial({ color: 0xe9e7e1, roughness: 1 }));
      g.rotation.x = -Math.PI / 2; g.position.y = -0.5; g.receiveShadow = true; scene.add(g); scene.userData.ground = g;
      box = new T.BoxGeometry(1, 1, 1);
      extra = new T.Group(); scene.add(extra);
      new ResizeObserver(size).observe(host); size(); pointers();
    }).catch(e => { console.error(e); dead = true; host.innerHTML = '<p>Die 3D-Bibliothek konnte nicht geladen werden. Dafür ist eine Internetverbindung nötig. Grundriss, Wandpläne und Material funktionieren auch ohne.</p>'; });
    return ready;
  }
  function size() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; ren.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); render(); }

  function matrix(p) {
    const m = new T.Matrix4(), q = new T.Quaternion(), pos = new T.Vector3(), s = new T.Vector3();
    if (p.box) { const b = p.box; pos.set((b[0] + b[3]) / 2, (b[2] + b[5]) / 2, (b[1] + b[4]) / 2); s.set(b[3] - b[0], b[5] - b[2], b[4] - b[1]); }
    else {
      const { c, dir, ang, size: [l, w, h] } = p.roof, C = Math.cos(ang), S = Math.sin(ang);   // Länge entlang der Steigung
      const ex = new T.Vector3(dir[0] * C, S, dir[1] * C), ey = new T.Vector3(-dir[0] * S, C, -dir[1] * S), ez = new T.Vector3().crossVectors(ex, ey);
      pos.set(c[0], c[2], c[1]); s.set(l, h, w); q.setFromRotationMatrix(new T.Matrix4().makeBasis(ex, ey, ez));
    }
    return m.compose(pos.multiplyScalar(M), q, s.multiplyScalar(M));
  }

  function update(d, opt) {
    if (!ren || dead) return;
    data = d; anim = null;
    if (tafel) { scene.remove(tafel); tafel.material.dispose(); tafel.dispose(); tafel = null; }
    if (mesh) { scene.remove(mesh); mesh.material.dispose(); mesh.dispose(); }
    for (const c of [...extra.children]) { extra.remove(c); if (c.geometry !== box) c.geometry.dispose(); c.material.dispose(); }
    hit = [];
    items = d.pieces.filter(p => opt.show(p));
    mesh = new T.InstancedMesh(box, new T.MeshStandardMaterial({ roughness: 0.8 }), Math.max(1, items.length));
    mesh.count = items.length; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    const c = new T.Color();
    items.forEach((p, i) => {
      p.m = matrix(p); mesh.setMatrixAt(i, p.m);
      c.setHex(p.own && p.own === opt.sel ? 0xc8321a : COL[p.role] || 0xe3b57c); const v = ((i * 7919) % 17 - 8) / 150; c.offsetHSL(0, 0, v); mesh.setColorAt(i, c);
    });
    scene.add(mesh);
    if (opt.tafeln && opt.tafeln.length) {   // Wandplatten: nur zum Ansehen, Klicks gehen durch
      tafel = new T.InstancedMesh(box, new T.MeshStandardMaterial({ roughness: 0.95 }), opt.tafeln.length); tafel.castShadow = tafel.receiveShadow = true; tafel.frustumCulled = false;
      opt.tafeln.forEach((p, i) => { tafel.setMatrixAt(i, matrix(p)); c.setHex(PLATTE[p.stoff] || 0xd8c9a8); c.offsetHSL(0, 0, ((i * 7919) % 17 - 8) / 260); tafel.setColorAt(i, c); }); scene.add(tafel);
    }
    const slabH = opt.slab * M, u = (opt.u || 0) * M;   // u: Dicke des Holzbodens über dem Beton
    scene.userData.ground.position.y = -u - slabH - 0.002;
    const F = d.fundament, beton = [...F.platte, ...F.steg.filter(r => Engine.area([r], F.platte) > 1000), ...(F.platte.length ? [] : F.fuesse.map(f => f.rect))];   // sichtbar ist nur, was über dem Gelände liegt
    if (opt.beton !== false) for (const [i, r] of beton.entries()) {
      const m = new T.Mesh(box, new T.MeshStandardMaterial({ color: 0xbdbbb5, roughness: 1 }));
      m.scale.set((r[2] - r[0]) * M, slabH, (r[3] - r[1]) * M); m.position.set((r[0] + r[2]) / 2 * M, -u - slabH / 2 - i * 1e-5, (r[1] + r[3]) / 2 * M);
      m.receiveShadow = true; extra.add(m);
    }
    for (const w of d.walls) {   // unsichtbare Flächen zum Anklicken der Wände
      const r = Engine.wallRect(w), m = new T.Mesh(box, new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      m.scale.set((r[2] - r[0]) * M, opt.height * M, (r[3] - r[1]) * M); m.position.set((r[0] + r[2]) / 2 * M, opt.height / 2 * M, (r[1] + r[3]) / 2 * M);
      m.userData.wall = w; m.visible = false; hit.push(m); extra.add(m); m.updateMatrixWorld();
      for (const o of w.good) if (opt.sel === o.id) {
        const g = new T.Mesh(box, new T.MeshBasicMaterial({ color: 0xc8321a, transparent: true, opacity: 0.35 })), z = o.kind === 'door' ? 0 : o.sill, th = w.depth * 0.5;
        g.scale.set((w.o === 'h' ? o.w : th) * M, o.h * M, (w.o === 'h' ? th : o.w) * M); g.position.set((w.o === 'h' ? o.x : w.c) * M, (z + o.h / 2) * M, (w.o === 'h' ? w.c : o.y) * M); extra.add(g);
      }
      if (opt.selWall === w.key) m.visible = true, m.material.color.setHex(0xc8321a), m.material.opacity = 0.25;
    }
    if (!framed && d.foot) home(); else light();
    render();
  }
  function extent() { const f = (data && data.foot) || [0, 0, 8000, 6000]; return { x: (f[0] + f[2]) / 2 * M, z: (f[1] + f[3]) / 2 * M, r: Math.hypot(f[2] - f[0], f[3] - f[1]) / 2 * M + 1 }; }
  function light() {
    const e = extent(), k = e.r * 1.5; sun.target.position.set(e.x, 0, e.z); sun.position.set(e.x - k, k * 1.7, e.z + k * 0.75);
    Object.assign(sun.shadow.camera, { left: -k, right: k, top: k, bottom: -k, near: 0.1, far: k * 5 }); sun.shadow.camera.updateProjectionMatrix();
  }
  function home() {
    if (!ren) return;
    const e = extent(), d = e.r * (cam.aspect < 1 ? 5 : 3.1); framed = true;
    ctl.target.set(e.x, 1.6, e.z); cam.position.set(e.x + d * 0.5, d * 0.52 + 1, e.z + d * 0.78); light(); ctl.update(); render();
  }

  /* Aufbau: Hölzer fallen nacheinander an ihren Platz, von unten nach oben, Dach zuletzt */
  const ORD = ['Schwelle', 'Stiel', 'Sturzstiel', 'Brüstungsriegel', 'Kurzstiel', 'Sturz', 'Querriegel', 'Rähm', 'Pfosten', 'Unterzug', 'Dachstiel', 'Pfette', 'Mittelpfette', 'Firstbohle', 'Gratsparren', 'Sparren', 'Dachbalken', 'Schifter', 'Kehlbalken'];
  function play() {
    if (!mesh || !items.length) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const wi = new Map(data.walls.map((w, i) => [w.id, i]));
    const order = items.map((p, i) => ({ i, k: p.wall === 'Boden' ? -1e6 + ['Randbalken', 'Auflagerholz', 'Bodenträger', 'Bodenbalken'].indexOf(p.role) * 1e5 + p.box[0] + p.box[1] : p.wall === 'Decke' ? 8e5 + (p.box[0] + p.box[1]) / 100 : p.roof ? 1e6 + ORD.indexOf(p.role) * 1e4 + (p.roof.c[0] + p.roof.c[1]) / 10 : p.own ? 9e5 + ORD.indexOf(p.role) * 1e3 + (p.box[0] + p.box[1]) / 100 : (p.role === 'Schwelle' ? 0 : 1000) + (wi.get(p.wall) || 0) * 1000 + ORD.indexOf(p.role) * 50 + p.s0 / 1000 })).sort((a, b) => a.k - b.k);
    if (tafel) tafel.visible = false;
    anim = { order, t0: performance.now(), total: 6500, fall: 650, m: new T.Matrix4(), done: -1 };
    render();
  }
  function tick() {
    const a = anim, t = performance.now() - a.t0, n = a.order.length; let done = 0;
    a.order.forEach((o, k) => {
      const u = Math.min(1, Math.max(0, (t - k / n * a.total) / a.fall)), p = items[o.i];
      if (u >= 1) done++;
      a.m.copy(p.m); if (u <= 0) a.m.scale(new T.Vector3(0, 0, 0)); else a.m.elements[13] += Math.pow(1 - u, 3) * 5;
      mesh.setMatrixAt(o.i, a.m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (done !== a.done) { a.done = done; cb.count(done); }
    if (done === n) { anim = null; if (tafel) tafel.visible = true; }
  }

  function pointers() {
    const el = ren.domElement, ray = new T.Raycaster(), v = new T.Vector2(); let down = null;
    const cast = (e, objs) => { const r = el.getBoundingClientRect(); v.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(v, cam); return ray.intersectObjects(objs, false); };
    const wallAt = e => {
      const vis = hit.map(h => h.visible); hit.forEach(h => { h.visible = true; });
      const r = cast(e, hit)[0]; hit.forEach((h, i) => { h.visible = vis[i]; });
      return r && { wall: r.object.userData.wall, x: r.point.x / M, y: r.point.z / M, z: r.point.y / M };
    };
    el.addEventListener('pointerdown', e => {
      if (e.button) return; const w = wallAt(e);
      const f = mesh && cast(e, [mesh])[0], own = f && items[f.instanceId].own;   // Pfette oder Pfosten vor der Wand geht vor
      down = { x: e.clientX, y: e.clientY, w, drag: !own && w && cb.grab(w) };
      if (down.drag) { ctl.enabled = false; el.setPointerCapture(e.pointerId); }
    }, true);
    el.addEventListener('pointermove', e => {
      if (down && down.drag) { const w = wallAt(e); if (w) cb.drag(w); }
      else if (!e.buttons) cb.hover(wallAt(e));
    });
    const up = e => {
      if (!down) return; const click = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5, d = down; down = null; ctl.enabled = true;
      if (d.drag) cb.drop();
      if (click && e.type === 'pointerup') { const p = mesh && cast(e, [mesh])[0]; cb.click(d.w, p ? items[p.instanceId] : null); }
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  window.View3D = { init, update, home, play, get active() { return !!ren; }, reframe() { framed = false; } };
})();
