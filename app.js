/* Oberfläche: Grundriss zeichnen, Wandpläne, Material, Datei, Druck. Rechnet nichts selbst, alles kommt aus engine.js. */
(function () {
  'use strict';
  const E = Engine, $ = id => document.getElementById(id), KEY = 'staenderwerk.v1';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v, d = 0) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
  const mm = v => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  const RED = '#c8321a', INK = '#1d2126';

  let model, D, view = 'plan', tool = 'sel', sel = null, wallKey = null, picked = null, snap = 100;
  let undo = [], redo = [], report = null, weg = [], cam = null, draft = null, mouse = null, drag = null, meas = null, ghost = null, hintT = 0;
  const DRAWN = ['plan', 'drei'];   // nur hier gibt es Werkzeuge und Tastenkürzel zum Zeichnen
  const defs = { window: { w: 1200, h: 1200, sill: 900 }, door: { w: 900, h: 2100, sill: 0, hinge: 0, side: 0 } };

  /* ---------- Zustand ---------- */
  let gespeichert = true, altText = null;   // gespeichert: Autospeichern klappt; altText: unlesbarer Stand, von dem es noch keine Kopie gibt
  const store = () => { if (altText !== null) return; try { localStorage.setItem(KEY, JSON.stringify(model)); if (!gespeichert) { gespeichert = true; merk(weg); } } catch (e) { gespeichert = false; } };   // die Fußzeile meldet es
  /* Was eine Datei oder der gespeicherte Stand enthielt und nicht übernommen wurde. Bleibt auch nach dem Neuladen stehen, bis „Gelesen“, „Neu“ oder eine andere Datei kommt. Klappt das Speichern nicht, liegt dort weiter das alte Haus, also bleibt auch dessen Meldung */
  const merk = w => { weg = w; if (altText !== null || !gespeichert) return; try { if (w.length) localStorage.setItem(KEY + '.weg', JSON.stringify(w)); else localStorage.removeItem(KEY + '.weg'); } catch (e) { /* ohne Speicher gilt die Meldung bis zum Neuladen */ } };
  const lies = text => { const w = [], m = E.sanitize(JSON.parse(text), w); return { m, w, fremd: Aufbau.fremde(m) }; };
  const istAlt = t => t.startsWith('Dein gespeicherter Stand');   // Meldung über den Stand, der sich beim Start nicht öffnen ließ. Sie bleibt bis „Gelesen“, auch nach „Neu“ und „Öffnen“
  const altStaende = () => { let k = null; try { k = localStorage.getItem(KEY + '.defekt'); } catch (e) { /* ohne Speicher keine Kopie */ } return [...new Set([altText, k])].filter(t => t !== null); };   // die Kopie bleibt erreichbar, solange es sie gibt, auch nach „Gelesen“
  const grund = err => err instanceof SyntaxError ? 'kein gültiges JSON' : err instanceof RangeError || err instanceof TypeError ? 'nicht zu berechnen' : err.message;
  const fussnote = () => { const t = altText !== null ? '<b>Autospeichern wartet</b>, siehe Reiter „Gebäude“' : !gespeichert ? '<b>Autospeichern geht nicht</b>, bitte Datei speichern' : weg.some(istAlt) ? '<b>Dein alter Stand ist nicht offen</b>, siehe Reiter „Gebäude“' : ''; return t && `<span style="color:var(--red)">${t}</span>`; };
  const wegText = w => w.some(istAlt) ? 'Dein gespeicherter Stand ließ sich nicht öffnen, siehe Reiter „Gebäude“' : `${w.length === 1 ? 'Eine Angabe' : w.length + ' Angaben'} nicht übernommen, siehe Reiter „Gebäude“`;
  function set(m, hist = true, w) {   // w: neue Meldung zu verworfenen Angaben. Erst rechnen, dann übernehmen: Scheitert die Rechnung, bleibt alles beim Alten
    const gross = E.zuGross(m); if (gross) { flash(gross); if (D) draw(); return false; } const d = E.derive(m);
    if (hist) { undo.push(JSON.stringify(model)); if (undo.length > 200) undo.shift(); redo = []; }
    report = null; model = m; D = d; store(); if (w) merk([...weg.filter(istAlt), ...w]); draw(); return true;
  }
  const ziehen = m => { const vor = drag.moved; drag.moved = true; if (set(m, false)) return true; drag.moved = vor; return false; };   // Abgelehnt heißt nicht bewegt, sonst entsteht ein leerer Rückgängig-Schritt
  function travel(from, to) {
    if (!from.length) return; const m = JSON.parse(from[from.length - 1]), d = E.derive(m); from.pop(); to.push(JSON.stringify(model)); model = m;
    sel = draft = picked = report = null; D = d; store(); draw();
  }
  const newId = () => 'o' + (Math.max(0, ...model.ops.map(o => +o.id.slice(1) || 0)) + 1);
  const selOp = () => sel && sel.op ? model.ops.find(o => o.id === sel.op) : null;
  const own = () => [...(model.beams || []), ...(model.posts || [])];
  const selOwn = () => sel && sel.own ? own().find(o => o.id === sel.own) : null, isBeam = o => o.x1 !== undefined;
  const ownId = k => k + (Math.max(0, ...own().map(o => +o.id.slice(1) || 0)) + 1);
  const putOwn = o => isBeam(o) ? { ...model, beams: model.beams.map(q => q.id === o.id ? o : q) } : { ...model, posts: model.posts.map(q => q.id === o.id ? o : q) };
  const beamSize = () => defs.beam || { w: model.rules.t, h: model.rules.h4 }, postSize = () => defs.post || { w: model.rules.intDepth, d: model.rules.intDepth };
  const selWall = () => sel && sel.wall ? D.walls.find(w => w.key === sel.wall) : null;
  function hint(t, bad) { const h = $('hint'); h.textContent = t || ''; h.className = bad ? 'bad' : ''; }
  function flash(t) { hint(t, true); clearTimeout(hintT); hintT = setTimeout(() => { hintT = 0; toolHint(); }, 2800); }

  /* ---------- Werkzeuge ---------- */
  const TOOLS = [
    ['sel', 'Auswahl', 'V', '<path d="M6 3l12 9-6 1.200L9 19z"/>', ''],
    ['room', 'Raum', 'R', '<path d="M4 5h16v14H4z"/><path d="M2.500 3.500h3v3h-3zM18.500 17.500h3v3h-3z" fill="currentColor"/>', 'Raum: Ecke anklicken, dann die gegenüberliegende Ecke, oder aufziehen'],
    ['wall', 'Wand', 'W', '<path d="M3 9h18v6H3zM8 9v6M13 9v6M18 9v6"/>', 'Wand: Anfang und Ende anklicken, sie läuft waagerecht oder senkrecht'],
    ['window', 'Fenster', 'F', '<path d="M5 4h14v16H5zM12 4v16M5 12h14"/>', 'Fenster: auf eine Wand klicken'],
    ['door', 'Tür', 'T', '<path d="M6 21V3h12v18M3 21h18M14.500 12v1"/>', 'Tür: auf eine Wand klicken'],
    ['beam', 'Pfette', 'P', '<path d="M2 10h20v4H2zM6 14v7M18 14v7M2 7l10-5 10 5"/>', 'Pfette: Anfang und Ende anklicken. Die Höhe ergibt sich aus dem Dach'],
    ['post', 'Pfosten', 'O', '<path d="M9 5h6v15H9zM4 5h16M5 20h14"/>', 'Pfosten: Stelle anklicken, am besten auf einer Pfette (gestrichelt = automatisch)'],
    ['meas', 'Messen', 'M', '<path d="M3 16 16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2"/>', 'Messen: zwei Punkte anklicken']];
  $('tools').innerHTML = TOOLS.map(t => `<button data-tool="${t[0]}" title="${t[1]} (${t[2]})"><svg viewBox="0 0 24 24">${t[3]}</svg>${t[1]}</button>`).join('');
  function toolHint() { if (!hintT) hint(DRAWN.includes(view) ? TOOLS.find(t => t[0] === tool)[4] : ''); }
  function setTool(t) { tool = t; draft = ghost = meas = null; if (t !== 'sel') sel = picked = null; if (view === 'drei' && !['sel', 'window', 'door'].includes(t)) setView('plan'); else draw(); }
  function setView(v) {
    view = v; draft = ghost = null; if (v === 'drei' && !['sel', 'window', 'door'].includes(tool)) tool = 'sel';
    draw();
    if (v === 'drei') View3D.init($('three'), d3).then(() => { if (view === 'drei') draw3(); });
  }

  /* ---------- Zeichnung Grundriss ---------- */
  const svg = $('plan'), X = (c, x) => (x - c.x) * c.k, Y = (c, y) => (y - c.y) * c.k;
  function fit() {
    const f = D.foot || [0, 0, 10000, 7000], W = svg.clientWidth || 900, H = svg.clientHeight || 600;
    const left = 95, k = Math.min((W - left - 95) / (f[2] - f[0]), (H - 170) / (f[3] - f[1]));
    cam = { k, x: f[0] - (left + (W - left - 60 - (f[2] - f[0]) * k) / 2) / k, y: f[1] - (H - (f[3] - f[1]) * k) / 2 / k };
  }
  const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.fs || 13}" text-anchor="middle" fill="${o.fill || INK}" ${o.rot ? `transform="rotate(-90 ${x} ${y})"` : ''} ${o.halo === false ? '' : 'stroke="#fff" stroke-width="4" paint-order="stroke"'}>${s}</text>`;
  function dim(x1, y1, x2, y2, label, col = INK, fs = 13) {
    const v = Math.abs(x1 - x2) < Math.abs(y1 - y2), mx = (x1 + x2) / 2, my = (y1 + y2) / 2, tick = (x, y) => `M${x - 4} ${y + 4}L${x + 4} ${y - 4}`;
    return `<path d="M${x1} ${y1}L${x2} ${y2}${tick(x1, y1)}${tick(x2, y2)}" stroke="${col}" fill="none"/>` + txt(v ? mx - 6 : mx, v ? my : my - 6, label, { rot: v, fill: col, fs });
  }
  function drawOp(c, w, o, col, bad) {
    const h = w.o === 'h', p = E.opPos(o), d = w.depth, a = p - o.w / 2, r = h ? [X(c, a), Y(c, w.c - d / 2), o.w * c.k, d * c.k] : [X(c, w.c - d / 2), Y(c, a), d * c.k, o.w * c.k];
    let s = `<rect x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" fill="${bad ? '#fbe6e1' : '#fff'}" stroke="${col}" stroke-width="1.5"/>`;
    if (o.kind === 'door') {
      const l = E.doorLeaf(w, o), P = q => [X(c, q[0]), Y(c, q[1])], [H, T, O] = [l.hinge, l.tip, l.other].map(P), q = o.w * c.k;
      const sweep = (T[0] - H[0]) * (O[1] - H[1]) - (T[1] - H[1]) * (O[0] - H[0]) > 0 ? 1 : 0;
      s += `<path d="M${H}L${T}A${q} ${q} 0 0 ${sweep} ${O}" fill="none" stroke="${col}"/>`;
    } else s += h ? `<path d="M${r[0]} ${r[1] + r[3] / 2}h${r[2]}" stroke="${col}"/>` : `<path d="M${r[0] + r[2] / 2} ${r[1]}v${r[3]}" stroke="${col}"/>`;
    return s;
  }
  function drawTimber(c, live) {   // Pfetten liegen über der Zeichenebene: gestrichelt, eigene kräftiger als automatische
    const rect = (b, col, fill, sw, dash) => `<rect x="${X(c, b[0])}" y="${Y(c, b[1])}" width="${(b[2] - b[0]) * c.k}" height="${(b[3] - b[1]) * c.k}" fill="${fill}" stroke="${col}" stroke-width="${sw}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`, flat = b => [b[0], b[1], b[3], b[4]];
    const aim = live && (tool === 'beam' || tool === 'post' || selOwn()); let s = '';
    for (const a of D.autos) if (a.role === 'Mittelpfette' || aim) s += rect(flat(a.box), '#a5722c', 'none', 1, '5 4');
    for (const b of D.beams) {
      const on = live && sel && sel.own === b.id, col = on ? RED : '#8a5a17', cuts = b.pieces.map(p => p.box || p.roof).map(q => Array.isArray(q) ? flat(q) : b.o === 'h' ? [q.c[0] - q.size[0] / 2, b.c - b.w / 2, q.c[0] + q.size[0] / 2, b.c + b.w / 2] : [b.c - b.w / 2, q.c[1] - q.size[0] / 2, b.c + b.w / 2, q.c[1] + q.size[0] / 2]);
      for (const q of cuts.length ? cuts : [b.o === 'h' ? [b.a0, b.c - b.w / 2, b.a1, b.c + b.w / 2] : [b.c - b.w / 2, b.a0, b.c + b.w / 2, b.a1]]) s += rect(q, col, on ? '#c8321a22' : '#d9a86855', 1.5, '9 3');
      const m = b.a0 + (b.a1 - b.a0) * .3; s += b.o === 'h' ? txt(X(c, m), Y(c, b.c - b.w / 2) - 5, b.name, { fill: col }) : txt(X(c, b.c + b.w / 2) + 13, Y(c, m) + 4, b.name, { fill: col });
    }
    for (const p of D.posts) {
      const on = live && sel && sel.own === p.id, col = on ? RED : p.box || p.stud ? '#5e3b0c' : '#c8321a', [x0, y0, x1, y1] = [X(c, p.rect[0]), Y(c, p.rect[1]), X(c, p.rect[2]), Y(c, p.rect[3])];
      s += rect(p.rect, col, p.box ? '#e2b477' : p.stud ? '#fff' : '#fbe6e1', 1.5) + `<path d="M${x0} ${y0}L${x1} ${y1}M${x1} ${y0}L${x0} ${y1}" stroke="${col}"/>` + txt(x1 + 11, y1 + 12, p.name, { fs: 12, fill: col });
    }
    return s;
  }
  function planMarkup(c, W, H, live) {
    let s = '';
    if (live) for (const [st, col] of [[c.k * 100 >= 7 ? 100 : 500, '#f1efea'], [1000, '#e2dfd7']]) {
      let p = '';
      for (let x = Math.ceil(c.x / st) * st; X(c, x) < W; x += st) p += `M${X(c, x).toFixed(1)} 0V${H}`;
      for (let y = Math.ceil(c.y / st) * st; Y(c, y) < H; y += st) p += `M0 ${Y(c, y).toFixed(1)}H${W}`;
      s += `<path d="${p}" stroke="${col}"/>`;
    }
    for (const r of D.rooms) for (const q of r.cells) s += `<rect x="${X(c, q[0])}" y="${Y(c, q[1])}" width="${(q[2] - q[0]) * c.k + .5}" height="${(q[3] - q[1]) * c.k + .5}" fill="#f6ead6"/>`;
    const sw = live ? selWall() : null;
    for (const w of D.walls) { const r = E.wallRect(w); s += `<rect x="${X(c, r[0])}" y="${Y(c, r[1])}" width="${(r[2] - r[0]) * c.k}" height="${(r[3] - r[1]) * c.k}" fill="${w === sw ? RED : w.cls === 'ext' ? INK : '#5b626b'}"/>`; }
    for (const w of D.walls) for (const o of w.ops) { const on = live && sel && sel.op === o.id; s += drawOp(c, w, o, on ? RED : INK, !w.good.includes(o)); }
    for (const r of D.rooms) s += txt(X(c, r.at[0]), Y(c, r.at[1]) + 5, num(r.area, 1) + ' m²', { fs: 15, halo: false });
    for (const w of D.walls) {
      if (w.len * c.k < 45) continue; const m = freeSpot(w), off = (w.depth / 2) * c.k + 12;
      s += w.o === 'h' ? txt(X(c, m), Y(c, w.c) + off + 5, w.id, { fs: 13, fill: '#7a4d14', halo: false }) : txt(X(c, w.c) + off + 3, Y(c, m) + 4, w.id, { fs: 13, fill: '#7a4d14', halo: false });
    }
    s += drawTimber(c, live);
    if (D.foot) {
      const f = D.foot, y = Y(c, f[3]) + 54, x = X(c, f[2]) + 58;
      s += dim(X(c, f[0]), y, X(c, f[2]), y, mm(f[2] - f[0])) + dim(x, Y(c, f[1]), x, Y(c, f[3]), mm(f[3] - f[1]));
    }
    return s;
  }
  function freeSpot(w) {   // Beschriftung neben die Öffnungen setzen
    let best = [0, (w.a0 + w.a1) / 2], a = w.a0;
    for (const o of [...w.ops].sort((p, q) => E.opPos(p) - E.opPos(q)).concat(null)) { const b = o ? E.opPos(o) - o.w / 2 : w.a1; if (b - a > best[0]) best = [b - a, (a + b) / 2]; if (o) a = E.opPos(o) + o.w / 2; }
    return best[1];
  }
  function drawPlan() {
    if (!cam) fit();
    const c = cam, W = svg.clientWidth, H = svg.clientHeight; let s = planMarkup(c, W, H, true);
    const w = selWall(), o = selOp();
    if (w) { const r = E.wallRect(w); s += w.o === 'h' ? dim(X(c, r[0]), Y(c, r[1]) - 14, X(c, r[2]), Y(c, r[1]) - 14, mm(w.len), RED) : dim(X(c, r[0]) - 14, Y(c, r[1]), X(c, r[0]) - 14, Y(c, r[3]), mm(w.len), RED); }
    if (o) { const q = E.findWall(D.walls, o); if (q) s += opDims(c, q, o); }
    if (ghost) s += `<g opacity=".8">${drawOp(c, ghost.w, ghost.o, RED, !!ghost.err)}</g>` + opDims(c, ghost.w, ghost.o);
    if (draft && mouse) {
      const m = end(draft, mouse), x = X(c, draft.x), y = Y(c, draft.y), x2 = X(c, m.x), y2 = Y(c, m.y);
      if (tool === 'room') s += `<rect x="${Math.min(x, x2)}" y="${Math.min(y, y2)}" width="${Math.abs(x - x2)}" height="${Math.abs(y - y2)}" fill="#c8321a18" stroke="${RED}" stroke-width="${Math.max(2, model.rules.extDepth * c.k)}" stroke-opacity=".75"/>` + dim(x, Math.min(y, y2) - 16, x2, Math.min(y, y2) - 16, mm(Math.abs(m.x - draft.x)), RED, 15) + dim(Math.min(x, x2) - 16, y, Math.min(x, x2) - 16, y2, mm(Math.abs(m.y - draft.y)), RED, 15);
      else s += `<path d="M${x} ${y}L${x2} ${y2}" stroke="${RED}" stroke-opacity=".75" stroke-width="${Math.max(2, (tool === 'beam' ? beamSize().w : model.rules.intDepth) * c.k)}"/>` + dim(x, y - (x === x2 ? 0 : 16), x2, y2 - (x === x2 ? 0 : 16), mm(Math.hypot(m.x - draft.x, m.y - draft.y)), RED, 15);
    } else if (mouse && (tool === 'room' || tool === 'wall' || tool === 'beam')) s += `<circle cx="${X(c, mouse.x)}" cy="${Y(c, mouse.y)}" r="5" fill="none" stroke="${RED}" stroke-width="2"/>`;
    if (tool === 'post' && mouse) { const z = postSize(); s += `<rect x="${X(c, mouse.x - z.w / 2)}" y="${Y(c, mouse.y - z.d / 2)}" width="${z.w * c.k}" height="${z.d * c.k}" fill="#c8321a44" stroke="${RED}" stroke-width="1.5"/>`; }
    const so = selOwn(); if (so && isBeam(so)) {
      const b = D.beams.find(q => q.id === so.id), e = b.o === 'h' ? [[b.a0, b.c], [b.a1, b.c]] : [[b.c, b.a0], [b.c, b.a1]];
      s += b.o === 'h' ? dim(X(c, b.a0), Y(c, b.c) - 20, X(c, b.a1), Y(c, b.c) - 20, mm(Math.round(b.a1 - b.a0)), RED) : dim(X(c, b.c) - 20, Y(c, b.a0), X(c, b.c) - 20, Y(c, b.a1), mm(Math.round(b.a1 - b.a0)), RED);
      for (const q of e) s += `<circle cx="${X(c, q[0])}" cy="${Y(c, q[1])}" r="5" fill="#fff" stroke="${RED}" stroke-width="2"/>`;
    }
    if (meas) {
      const b = meas.b || mouse || meas.a, dx = Math.abs(b.x - meas.a.x), dy = Math.abs(b.y - meas.a.y);
      s += dim(X(c, meas.a.x), Y(c, meas.a.y), X(c, b.x), Y(c, b.y), mm(Math.round(Math.hypot(dx, dy))) + (dx > 1 && dy > 1 ? ` (${mm(dx)} × ${mm(dy)})` : ''), RED, 15);
    }
    svg.innerHTML = s;
    svg.style.cursor = tool === 'sel' ? 'default' : 'crosshair';
  }
  function opDims(c, w, o) {
    const p = E.opPos(o), a = [w.a0, p - o.w / 2, p + o.w / 2, w.a1]; let s = '';
    for (let i = 0; i < 3; i++) { if ((a[i + 1] - a[i]) * c.k < 20) continue; s += w.o === 'h' ? dim(X(c, a[i]), Y(c, w.c - w.depth / 2) - 16, X(c, a[i + 1]), Y(c, w.c - w.depth / 2) - 16, mm(a[i + 1] - a[i]), RED) : dim(X(c, w.c - w.depth / 2) - 16, Y(c, a[i]), X(c, w.c - w.depth / 2) - 16, Y(c, a[i + 1]), mm(a[i + 1] - a[i]), RED); }
    return s;
  }

  /* ---------- Maus im Grundriss ---------- */
  const raw = e => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) / cam.k + cam.x, y: (e.clientY - r.top) / cam.k + cam.y }; };
  const sn = v => Math.round(v / snap) * snap;
  function snapPt(p) {   // erst vorhandene Wandachsen, dann Raster
    const lim = 9 / cam.k, near = (v, a) => { let b = null; for (const q of a) if (Math.abs(q - v) < lim && (b === null || Math.abs(q - v) < Math.abs(b - v))) b = q; return b === null ? sn(v) : b; };
    return { x: near(p.x, model.segs.flatMap(s => [s.x1, s.x2])), y: near(p.y, model.segs.flatMap(s => [s.y1, s.y2])) };
  }
  function snapFace(p) {
    const lim = 9 / cam.k, rs = D.walls.map(E.wallRect), f = (v, a) => { const b = a.filter(q => Math.abs(q - v) < lim).sort((m, n) => Math.abs(m - v) - Math.abs(n - v))[0]; return b === undefined ? Math.round(v / 10) * 10 : b; };
    return { x: f(p.x, rs.flatMap(r => [r[0], r[2]])), y: f(p.y, rs.flatMap(r => [r[1], r[3]])) };
  }
  // Pfosten rasten auf Pfettenachsen, Pfettenenden und -stößen ein, sonst wie Wände
  function snapPost(p) {
    const lim = 12 / cam.k, near = (v, a) => a.filter(q => Math.abs(q - v) < lim).sort((m, n) => Math.abs(m - v) - Math.abs(n - v))[0], base = snapPt(p);
    let best = null; const bars = [...D.beams.map(b => ({ o: b.o, c: b.c, a: b.a0, b: b.a1, j: b.pieces.map(q => q.roof ? q.roof.c[b.o === 'h' ? 0 : 1] + q.roof.size[0] / 2 : q.box[b.o === 'h' ? 3 : 4]) })), ...D.autos.map(q => q.o === 'h' ? { o: 'h', c: (q.box[1] + q.box[4]) / 2, a: q.box[0], b: q.box[3], j: [q.box[0], q.box[3]] } : { o: 'v', c: (q.box[0] + q.box[3]) / 2, a: q.box[1], b: q.box[4], j: [q.box[1], q.box[4]] })];
    for (const b of bars) { const [u, v] = b.o === 'h' ? [p.x, p.y] : [p.y, p.x], d = Math.abs(v - b.c); if (d < lim && u > b.a - lim && u < b.b + lim && (!best || d < best.d)) best = { d, b, u }; }
    if (!best) return base;
    const { b, u } = best, cross = bars.filter(q => q.o !== b.o && q.a <= b.c + 1 && q.b >= b.c - 1).map(q => q.c), wall = D.walls.filter(w => w.o !== b.o && w.a0 - 200 < b.c && w.a1 + 200 > b.c).map(w => w.c);
    const at = near(u, [...cross, ...wall, ...b.j.filter(j => j > b.a + 1 && j < b.b - 1)]) ?? sn(u);
    const r = v => Math.round(v * 10) / 10; return b.o === 'h' ? { x: r(at), y: r(b.c) } : { x: r(b.c), y: r(at) };
  }
  function ownAt(p) {   // Pfosten liegen über Pfetten
    const s = 5 / cam.k, q = [...D.posts].reverse().find(o => p.x > o.rect[0] - s && p.x < o.rect[2] + s && p.y > o.rect[1] - s && p.y < o.rect[3] + s); if (q) return q;
    return [...D.beams].reverse().find(b => { const [u, v] = b.o === 'h' ? [p.x, p.y] : [p.y, p.x]; return Math.abs(v - b.c) < b.w / 2 + s && u > b.a0 - 2 * s && u < b.a1 + 2 * s; });
  }
  const end = (a, b) => tool === 'wall' || tool === 'beam' ? (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? { x: b.x, y: a.y } : { x: a.x, y: b.y }) : b;
  function wallAt(p, slack = 7) {
    let best = null;
    for (const w of D.walls) { const r = E.wallRect(w), dx = Math.max(r[0] - p.x, 0, p.x - r[2]), dy = Math.max(r[1] - p.y, 0, p.y - r[3]), d = Math.hypot(dx, dy); if (d < slack / cam.k && (!best || d < best.d)) best = { w, d }; }
    return best && best.w;
  }
  const opAt = (w, p) => w.ops.find(o => Math.abs((w.o === 'h' ? p.x : p.y) - E.opPos(o)) <= o.w / 2);
  const place = (w, o, along) => ({ ...o, o: w.o, x: w.o === 'h' ? along : w.c, y: w.o === 'h' ? w.c : along });
  const snapAlong = (w, v) => { const lo = w.a0; return lo + Math.round((v - lo) / Math.min(snap, 50)) * Math.min(snap, 50); };

  function finish(a, b) {
    b = end(a, b);
    if (tool === 'room') { if (Math.abs(a.x - b.x) < 500 || Math.abs(a.y - b.y) < 500) return flash('Der Raum ist zu klein, mindestens 500 mm je Seite'); draft = null; set({ ...model, segs: E.addSegs(model.segs, E.roomSegs(a.x, a.y, b.x, b.y)) }); }
    else if (tool === 'beam') { if (Math.hypot(a.x - b.x, a.y - b.y) < 300) return flash('Die Pfette ist zu kurz, mindestens 300 mm'); draft = null; set({ ...model, beams: [...(model.beams || []), { id: ownId('b'), x1: Math.min(a.x, b.x), y1: Math.min(a.y, b.y), x2: Math.max(a.x, b.x), y2: Math.max(a.y, b.y), ...beamSize() }] }); }
    else { if (Math.hypot(a.x - b.x, a.y - b.y) < 300) return flash('Die Wand ist zu kurz, mindestens 300 mm'); draft = null; set({ ...model, segs: E.addSegs(model.segs, [{ x1: a.x, y1: a.y, x2: b.x, y2: b.y }]) }); }
  }
  function putOpening(g) { if (!g) return flash('Hier ist keine Wand'); if (g.err) return flash('Geht hier nicht: ' + g.err); const o = { ...g.o, id: newId() }; sel = { op: o.id }; ghost = null; tool = 'sel'; set({ ...model, ops: [...model.ops, o] }); }
  function makeGhost(w, along, sill) { const o = place(w, { id: '?', kind: tool, ...defs[tool] }, snapAlong(w, along)); if (sill !== undefined && tool === 'window') o.sill = sill; return { w, o, err: E.checkOpening(w, o, w.good, model.rules) }; }

  svg.addEventListener('pointerdown', e => {
    svg.focus({ preventScroll: true }); svg.setPointerCapture(e.pointerId);
    const p = raw(e);
    if (e.button === 1 || e.button === 2) { drag = { pan: true, sx: e.clientX, sy: e.clientY, c: { ...cam } }; return; }
    if (tool === 'post') { const q = snapPost(p); if ((model.posts || []).some(o => Math.hypot(o.x - q.x, o.y - q.y) < 40)) return flash('Hier steht schon ein Pfosten'); return set({ ...model, posts: [...(model.posts || []), { id: ownId('s'), ...q, ...postSize() }] }); }
    if (tool === 'room' || tool === 'wall' || tool === 'beam') { const q = snapPt(p); mouse = q; if (draft) finish(draft, q); else { draft = q; drag = { draw: true, sx: e.clientX, sy: e.clientY }; } return drawPlan(); }
    if (tool === 'meas') { const q = snapFace(p); if (meas && !meas.b) meas.b = q; else meas = { a: q }; return drawPlan(); }
    if (tool === 'window' || tool === 'door') { const w = wallAt(p, 16); return putOpening(w && makeGhost(w, w.o === 'h' ? p.x : p.y)); }
    picked = null; const t = ownAt(p);
    if (t) {
      const o = own().find(q => q.id === t.id), g = 9 / cam.k; sel = { own: o.id }; drag = { own: o, p, before: JSON.stringify(model) };
      if (isBeam(o)) { const u = t.o === 'h' ? p.x : p.y; if (Math.abs(u - t.a0) < g) drag.grip = 1; else if (Math.abs(u - t.a1) < g) drag.grip = 2; }
      return draw();
    }
    const w = wallAt(p), o = w && opAt(w, p);
    if (o) { sel = { op: o.id }; drag = { op: o, off: (w.o === 'h' ? p.x : p.y) - E.opPos(o), before: JSON.stringify(model) }; }
    else if (w) { sel = { wall: w.key }; wallKey = w.key; drag = { wall: w, p, before: JSON.stringify(model), base: model }; }
    else { sel = null; drag = { pan: true, sx: e.clientX, sy: e.clientY, c: { ...cam } }; }
    draw();
  });
  function dragOp(o, w, along, sill) {
    const n = place(w, o, snapAlong(w, along)); if (sill !== undefined && o.kind === 'window') n.sill = sill;
    const others = w.ops.filter(q => q.id !== o.id); if (E.checkOpening(w, n, others, model.rules)) return;
    const old = model.ops.find(q => q.id === o.id); if (old.x === n.x && old.y === n.y && old.sill === n.sill && old.o === n.o) return;
    ziehen({ ...model, ops: model.ops.map(q => q.id === o.id ? n : q) });
  }
  function dragOwn(p) {
    const o = drag.own, dx = p.x - drag.p.x, dy = p.y - drag.p.y; if (!drag.moved && Math.hypot(dx, dy) * cam.k < 5) return; let n;
    if (!isBeam(o)) n = { ...o, ...snapPost({ x: o.x + dx, y: o.y + dy }) };
    else {
      const h = o.y1 === o.y2, k = h ? 'x' : 'y', c = h ? 'y' : 'x';
      if (drag.grip) { const v = snapPt(p)[k]; if (drag.grip === 1 ? o[k + 2] - v < 300 : v - o[k + 1] < 300) return; n = { ...o, [k + drag.grip]: v }; }
      else { const q = snapPt({ x: o.x1 + dx, y: o.y1 + dy }), a = sn(h ? dx : dy); n = { ...o, [c + 1]: q[c], [c + 2]: q[c], [k + 1]: o[k + 1] + a, [k + 2]: o[k + 2] + a }; }
    }
    if (JSON.stringify(n) === JSON.stringify(selOwn())) return; ziehen(putOwn(n));
  }
  svg.addEventListener('pointermove', e => {
    const p = raw(e); mouse = tool === 'meas' ? snapFace(p) : tool === 'post' ? snapPost(p) : snapPt(p);
    if (drag && drag.own) return dragOwn(p);
    if (drag && drag.pan) { cam = { ...drag.c, x: drag.c.x - (e.clientX - drag.sx) / cam.k, y: drag.c.y - (e.clientY - drag.sy) / cam.k }; return drawPlan(); }
    if (drag && drag.op) { const w = wallAt(p, 60); if (w) dragOp(selOp(), w, (w.o === 'h' ? p.x : p.y) - (w.o === drag.op.o ? drag.off : 0)); return; }
    if (drag && drag.wall) {
      const w = drag.wall, d = w.o === 'h' ? p.y - drag.p.y : p.x - drag.p.x;
      if (!drag.moved && Math.abs(d) * cam.k < 5) return;
      const m = E.moveLine(drag.base, w.o, w.c, w.n0, w.n1, sn(w.c + d)), to = m.movedTo ?? w.c; delete m.movedTo;
      if (!ziehen(m)) return; const n = D.walls.find(q => q.o === w.o && Math.abs(q.c - to) < 1 && Math.abs(q.n0 - w.n0) < 1); sel = n ? { wall: n.key } : null; if (n) wallKey = n.key; return draw();
    }
    if (tool === 'window' || tool === 'door') { const w = wallAt(p, 16); ghost = w ? makeGhost(w, w.o === 'h' ? p.x : p.y) : null; if (!hintT) ghost && ghost.err ? hint('Geht hier nicht: ' + ghost.err, true) : toolHint(); return drawPlan(); }
    if (tool !== 'sel') drawPlan(); else svg.style.cursor = ownAt(p) || wallAt(p) ? 'move' : 'default';
  });
  const endDrag = () => { if (drag && drag.moved && drag.before) { undo.push(drag.before); redo = []; } drag = null; draw(); };
  svg.addEventListener('pointerup', e => { if (drag && drag.draw && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) finish(draft, snapPt(raw(e))); endDrag(); });
  svg.addEventListener('pointercancel', endDrag);
  svg.addEventListener('contextmenu', e => e.preventDefault());
  svg.addEventListener('wheel', e => { e.preventDefault(); const p = raw(e), k = Math.min(1, Math.max(.008, cam.k * Math.exp(-e.deltaY * .0013))); cam = { k, x: p.x - (p.x - cam.x) * cam.k / k, y: p.y - (p.y - cam.y) * cam.k / k }; drawPlan(); }, { passive: false });
  svg.addEventListener('dblclick', e => { if (tool === 'sel' && !wallAt(raw(e))) { fit(); drawPlan(); } });

  /* ---------- 3D: Öffnungen direkt an der Wand setzen und ziehen ---------- */
  const along = h => h.wall.o === 'h' ? h.x : h.y;
  const sillAt = z => Math.max(2 * model.rules.t, Math.round((z - defs.window.h / 2) / 50) * 50);
  const hitOp = h => h && opAt(h.wall, h) && [opAt(h.wall, h)].find(o => { const s = o.kind === 'door' ? 0 : o.sill; return h.z >= s && h.z <= s + o.h; });
  const d3 = {
    count(n) { $('count').innerHTML = `<b>${num(n)}</b>von ${num(D.pieces.length)} Hölzern`; },
    grab(h) { if (tool !== 'sel') return false; const o = hitOp(h); if (!o) return false; sel = { op: o.id }; picked = null; drag = { op: o, off: along(h) - E.opPos(o), offz: h.z - o.sill, before: JSON.stringify(model) }; panel(); draw3(); return true; },
    drag(h) { if (!drag || !drag.op) return; const o = selOp(), w = D.walls.find(q => q.key === h.wall.key); if (o && w) dragOp(o, w, along(h) - (w.o === drag.op.o ? drag.off : 0), Math.round((h.z - drag.offz) / 50) * 50); },
    drop: endDrag,
    hover(h) { if (tool === 'window' || tool === 'door') { const g = h && makeGhost(h.wall, along(h), sillAt(h.z)); if (!hintT) g && g.err ? hint('Geht hier nicht: ' + g.err, true) : toolHint(); } },
    click(h, piece) {
      if (tool === 'window' || tool === 'door') { putOpening(h && makeGhost(h.wall, along(h), sillAt(h.z))); return; }
      if (piece && piece.own) { sel = { own: piece.own }; picked = null; return draw(); }
      if (hitOp(h)) return; picked = piece; const w = h && D.walls.find(q => q.key === h.wall.key); sel = w && (!piece || !piece.roof) ? { wall: w.key } : null; if (w) wallKey = w.key; draw();
    }
  };
  function draw3() { if (!View3D.active) return; const an = k => $('show' + k).checked, show = p => p.wall === 'Boden' ? an('boden') : p.wall === 'Decke' ? an('decke') : an('roof') || !p.roof || !!p.own || p.role === 'Mittelpfette';
    $('showboden').parentElement.hidden = !D.boden; $('showdecke').parentElement.hidden = !D.decke; View3D.update(D, { show, beton: an('beton'), tafeln: an('platten') ? Aufbau.tafeln(model, platten()) : [], slab: model.rules.slab, u: D.boden ? D.boden.u : 0, height: model.rules.height, sel: sel && (sel.op || sel.own), selWall: sel && sel.wall }); d3.count(D.pieces.filter(show).length); }
  $('play').onclick = () => View3D.play(); $('home').onclick = () => View3D.home(); for (const k of ['roof', 'decke', 'boden', 'beton', 'platten']) $('show' + k).onchange = draw3;

  /* ---------- Wandplan ---------- */
  const TONE = { Schwelle: '#d6a567', Rähm: '#d6a567', Sturz: '#c98f4a', Querriegel: '#f0d6ae', Kurzstiel: '#ecca9a', Brüstungsriegel: '#dcae74', Sturzstiel: '#e0b67d' };
  function elevation(w) {
    const H = model.rules.height, L = w.len, fs = Math.max(78, Math.min(150, L / 72)), y = z => H - z, pad = fs * 5.5, W = Math.max(L, 3000);
    const line = (a, b, c, d, col = INK, sw = fs / 14) => `<path d="M${a} ${b}L${c} ${d}" stroke="${col}" stroke-width="${sw}" fill="none"/>`;
    const t = (x, yy, s, o = {}) => `<text x="${x}" y="${yy}" font-size="${(o.f || 1) * fs}" fill="${o.fill || INK}" text-anchor="${o.a || 'middle'}" ${o.rot ? `transform="rotate(-90 ${x} ${yy})"` : ''} ${o.halo ? 'stroke="#fff" stroke-width="' + fs / 3 + '" paint-order="stroke"' : ''}>${s}</text>`;
    const tick = (a, b) => line(a - fs / 3, b + fs / 3, a + fs / 3, b - fs / 3);
    let s = '';
    for (const p of w.pieces) if (!p.d0) s += `<rect x="${p.s0}" y="${y(p.z1)}" width="${p.s1 - p.s0}" height="${p.z1 - p.z0}" fill="${TONE[p.role] || '#e8c08a'}" stroke="${INK}" stroke-width="${fs / 16}"/>`;
    for (const o of w.good) {
      const a = E.opPos(o) - w.a0 - o.w / 2, b = o.kind === 'door' ? 0 : o.sill, m = a + o.w / 2;
      s += line(a, y(b), a + o.w, y(b + o.h), '#aaa', fs / 22) + line(a, y(b + o.h), a + o.w, y(b), '#aaa', fs / 22);
      s += t(m, y(b + o.h / 2) - fs * .2, `${o.kind === 'door' ? 'Tür' : 'Fenster'} ${mm(o.w)} × ${mm(o.h)}`, { halo: 1, f: Math.min(1, o.w / fs / 11) }) + (b ? t(m, y(b + o.h / 2) + fs, 'Brüstung ' + mm(b), { halo: 1, f: Math.min(1, o.w / fs / 11) }) : '');
    }
    // Positionsnummern wie in der Zuschnittliste
    const seen = [];
    for (const p of w.pieces) {
      if (p.d0) continue; const x = (p.s0 + p.s1) / 2, vert = /stiel/i.test(p.role), z = p.role === 'Kurzstiel' || !vert ? (p.z0 + p.z1) / 2 : p.role === 'Sturzstiel' ? p.z0 + (p.z1 - p.z0) * .22 : p.z0 + (p.z1 - p.z0) * .32;
      if (!vert && p.len < fs * 1.6) continue; const yy = y(z) + fs * .28;
      if (seen.some(q => Math.abs(q[0] - x) < fs * 1.15 && Math.abs(q[1] - yy) < fs * .9)) continue; seen.push([x, yy]); s += t(x, yy, p.pos, { f: .8, halo: 1 });
    }
    // Laufende Maße der durchgehenden Stiele ab linkem Wandende (linke Kante)
    const st = [...new Set(w.pieces.filter(p => p.role === 'Stiel').map(p => Math.round(p.s0 * 10) / 10))].sort((a, b) => a - b), y1 = H + fs * .5; let lastx = -1e9;
    for (const a of st) { s += line(a, y1, a, y1 + fs * .6); const lx = Math.max(a, lastx + fs * .95); s += line(a, y1 + fs * .6, lx, y1 + fs * 1.1) + t(lx + fs * .3, y1 + fs * 1.3, mm(a), { rot: 1, a: 'end', f: .85 }); lastx = lx; }
    const y2 = H + fs * 6; s += line(0, y2, L, y2) + tick(0, y2) + tick(L, y2) + t(L / 2, y2 - fs * .35, mm(L), { halo: 1 });
    let y3 = y2 + fs * 1.5; if (w.good.length) {
      const c = [0]; for (const o of [...w.good].sort((p, q) => E.opPos(p) - E.opPos(q))) c.push(E.opPos(o) - w.a0 - o.w / 2, E.opPos(o) - w.a0 + o.w / 2); c.push(L);
      s += line(0, y3, L, y3) + c.map(v => tick(v, y3)).join('') + c.slice(1).map((v, i) => t((v + c[i]) / 2, y3 - fs * .35, mm(v - c[i]), { halo: 1, f: .9 })).join('');
    } else y3 = y2;
    const x = -fs * 2; s += line(x, 0, x, H) + tick(x, 0) + tick(x, H) + t(x - fs * .4, H / 2, mm(H), { rot: 1, halo: 1 });
    return `<svg class="elev" xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-fs} ${W + pad + fs * 2} ${y3 + fs * 2}" font-family="Bahnschrift,'DIN Alternate','Segoe UI',sans-serif" role="img" aria-label="Wandplan ${w.id}">${s}</svg>`;
  }
  const wallHead = w => `${w.id}: ${w.cls === 'ext' ? 'Außenwand' : 'Innenwand'}, ${mm(w.len)} × ${mm(model.rules.height)} mm, Tiefe ${mm(w.depth)} mm`;
  const look = w => w.o === 'h' ? 'Blick von Süden (im Grundriss unten), links ist Westen.' : 'Blick von Westen (im Grundriss links), links ist Norden.';
  function wallTable(w) {
    const m = new Map(); for (const p of w.pieces) { const e = m.get(p.pos) || { p, n: 0 }; e.n++; m.set(p.pos, e); }
    return table(['Pos.', 'Bauteil', '>Querschnitt', '>Länge mm', '>Stück'], [...m.values()].sort((a, b) => a.p.pos - b.p.pos).map(({ p, n }) => [p.pos, p.role, E.secKey(p.sec).replace(/\./g, ','), mm(p.len), n]));
  }
  const table = (h, rows) => `<div class="x"><table><thead><tr>${h.map(c => `<th${c[0] === '>' ? ' class="r"' : ''}>${c.replace('>', '')}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${h[i][0] === '>' ? ' class="r"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  function drawWalls() {
    if (!D.walls.length) { $('v-wand').innerHTML = '<div class="sheet"><h2>Noch keine Wände</h2><p>Zeichne im Grundriss einen Raum, dann entstehen hier die Wandpläne.</p></div>'; return; }
    const w = D.walls.find(q => q.key === wallKey) || D.walls[0]; wallKey = w.key;
    $('v-wand').innerHTML = `<div class="sheet"><div class="wallnav">${D.walls.map(q => `<button data-wall="${q.key}" aria-pressed="${q === w}">${q.id}</button>`).join('')}</div><h2>${wallHead(w)}</h2><p>${look(w)} Die Nummern verweisen auf die Zuschnittliste, die Maße unter den Stielen laufen ab dem linken Wandende bis zur linken Stielkante.</p>${NOTE}${elevation(w)}<h3>Hölzer dieser Wand</h3>${wallTable(w)}</div>`;
  }

  /* ---------- Gebäude ---------- */
  function drawBau() {
    const b = model.bau, eff = D.bau, names = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.name || v])), none = { '': 'Nicht gewählt' };
    const start = `Startwert: ${E.FUNDAMENTE[eff.start.fundament]}`, alt = weg.filter(istAlt), neu = weg.filter(t => !istAlt(t)), sichern = altStaende().map((_, i) => `<button data-do="sichern" data-nr="${i}">${i ? 'Noch älteren' : 'Alten'} Stand als Datei sichern</button>`).join('');
    $('v-bau').innerHTML = `<div class="sheet"><h2>Gebäude</h2><p>Was du hier wählst, setzt nur Startwerte. Was du selbst eingestellt hast, bleibt immer erhalten.</p>${NOTE}<div class="form">`
      + choice('art', 'Gebäudeart', b.art, { ...none, ...names(E.ARTEN) }) + choice('land', 'Land', b.land, { ...none, ...E.LAENDER }) + choice('fundament', 'Fundament', b.fundament, { '': start, ...E.FUNDAMENTE })
      + `</div>${weg.length ? `<div class="issue">${alt.map(t => `<p>${esc(t)}.</p>`).join('')}${neu.length ? `${neu.length === 1 ? 'Eine Angabe' : neu.length + ' Angaben'} aus der zuletzt gelesenen Datei nicht übernommen, wo es Startwerte gibt, gelten diese: ${esc(neu.slice(0, 20).join('; '))}${neu.length > 20 ? ` und ${neu.length - 20} weitere` : ''}.` : ''}<div class="row">${alt.length ? sichern : ''}<button data-do="gelesen">${altText === null ? 'Gelesen' : 'Gelesen, alten Stand verwerfen'}</button></div></div>` : ''}${sichern && !alt.length ? `<p>Im Browser liegt noch die Kopie eines alten Stands, der sich nicht öffnen ließ.</p><div class="row">${sichern}<button data-do="loeschen">Kopie endgültig löschen</button></div>` : ''}${grundHTML()}${balkenHTML()}${['platte', 'boden', 'wand', 'innenwand', 'decke', 'dach'].map(t => schichtHTML(t)).join('')}${plattenHTML()}${stoffHTML()}${b.land ? landHTML(b.land) : ''}</div>`;
  }
  /* Fundament: Maße, Plan, Mengen und Vergleich mit der Frosttiefe des Landes */
  const frost = () => { const w = model.bau.land && Laender.WERTE[model.bau.land]; return w ? w.frost : null; };
  function grundHTML(druck) {   // druck: ohne Eingabefelder, alles aufgeklappt
    const F = D.fundament, g = Aufbau.gruendung(model, D, frost()), R = model.rules, land = model.bau.land ? E.LAENDER[model.bau.land] : '', titel = `<h3>Fundament: ${E.FUNDAMENTE[F.art]}</h3>`;
    if (g.leer) return titel + (D.walls.length ? '<p>Es gibt noch keinen geschlossenen Raum, deshalb liegt hier keine Bodenplatte.</p>' + D.fundament.issues.map(i => `<div class="issue">${esc(i.text)}.</div>`).join('') : '<p>Es gibt noch keine Wände, unter denen ein Fundament liegen könnte.</p>');
    const feld = (k, label) => `<label class="f"><span>${label} <small>mm</small></span><input data-g="${k}" id="g-${k}" inputmode="decimal" placeholder="${mm(g.masse[k])}" value="${model.grund[k] === undefined ? '' : String(model.grund[k]).replace('.', ',')}"></label>`;
    const tief = feld('tiefe', 'Tiefe unter Gelände'), kies = feld('kies', 'Kies unter der Bodenplatte'), einzeln = F.fuesse.length > 0, felder = F.art === 'platte' ? kies : F.art === 'streifen' ? feld('breite', 'Streifenbreite') + tief + (einzeln ? feld('seite', 'Einzelfundament, Seitenlänge') : '') + (D.boden ? feld('abstand', 'Größter Abstand der Einzelfundamente') : '') + (F.platte.length ? kies : '') : feld('seite', 'Seitenlänge') + feld('abstand', 'Größter Abstand') + tief;
    const m3 = v => num(v, 2) + '\u00a0m³', namen = { streifen: 'Streifen' + (einzeln ? ' und Einzelfundamente' : ''), punkt: `${F.fuesse.length} Punktfundamente` };
    const rows = [...(g.platte ? [['Bodenplatte, ' + mm(R.slab) + ' mm', m3(g.platte)]] : []), ...(g.gruendung > 1e-9 ? [[namen[F.art], m3(g.gruendung)]] : []), ['<b>Beton zusammen</b>', `<b>${m3(g.beton)}</b>`], ...(g.kies ? [['Kies', m3(g.kies)]] : []), ['Aushub unter Gelände', m3(g.aushub)]];
    const sag = (t, warn = true) => `<div class="issue${warn ? '' : ' soft'}">${esc(t)}.</div>`, tiefe = F.art === 'platte' ? sag('Eine Bodenplatte allein schützt nicht vor Frost. Frostschürze oder frostsicherer Unterbau sind hier nicht geprüft und nicht enthalten')
      : g.von === 'annahme' ? sag(`${land ? `Für ${land} ist keine Frosttiefe hinterlegt. ` : ''}Die Tiefe von ${mm(g.masse.tiefe)} mm ist nur eine Annahme ohne Quelle. Frag Bauamt oder Fachperson nach der Frosttiefe an deinem Ort`)
      : g.von === 'land' ? sag(`Die Tiefe von ${mm(g.masse.tiefe)} mm folgt dem größten hinterlegten Wert für ${land}. An deinem Ort kann ein anderer gelten`, false) : g.frost.length ? '' : sag(`${land ? `Für ${land}` : 'Ohne Land'} ist keine Frosttiefe hinterlegt, deine Tiefe ist deshalb nicht verglichen`);
    const vgl = g.frost.length ? table([`Frosttiefe ${land}, falls das zutrifft`, '>Angabe', '>Dein Fundament', 'Ergebnis'], g.frost.map(v => [esc(v.zeile.fuer || 'allgemein') + (v.zeile.hinweis ? `<small>${esc(v.zeile.hinweis)}</small>` : ''), (v.zeile.von === v.zeile.bis ? '' : mm(v.zeile.von) + ' bis ') + mm(v.zeile.bis) + ' mm', mm(g.masse.tiefe) + ' mm', v.ok ? 'tief genug' : g.masse.tiefe >= v.zeile.von ? 'nur für einen Teil der Lagen tief genug' : 'nicht tief genug'])) : '';
    return titel + `<p class="note"><b>Keine Bemessung.</b> Breite, Tiefe, Abstand und Kies sind Annahmen und keine statische Berechnung. Bewehrung, Tragfähigkeit des Bodens, Verankerung und Entwässerung fehlen. ${druck ? (!F.platte.length ? `Die Fundamente ragen ${mm(R.slab)} mm über das Gelände.` : '') + (F.fuesse.length ? ` Einzelfundamente ${mm(g.masse.seite)} × ${mm(g.masse.seite)} mm.` : '') + (F.streifen.length ? ` Streifen ${mm(g.masse.breite)} mm breit.` : '') + (F.art === 'platte' ? '' : ` Tiefe ${mm(g.masse.tiefe)} mm unter Gelände.`) : `Grau steht der Startwert. ${!F.platte.length ? `Die Fundamente ragen ${mm(R.slab)} mm über das Gelände, einstellbar in der Seitenleiste als Bodenplatte.` : 'Die Dicke der Bodenplatte stellst du in der Seitenleiste ein.'}`}</p>${druck ? '' : `<div class="form">${felder}</div>`}`
      + tiefe + D.fundament.issues.map(i => sag(i.text)).join('') + grundPlan(F, druck) + table(['Menge', '>Rauminhalt'], rows)
      + '<p class="note">Aushub ist das feste Volumen genau unter den Bauteilen, ohne Arbeitsraum, Böschung, Oberboden und Auflockerung. Überschneidungen an Ecken und Kreuzungen zählen einmal.</p>' + vgl;
  }
  function grundPlan(F, druck) {   // Draufsicht; Nullpunkt der Tabelle ist die linke obere Außenecke des Ständerwerks
    const rects = [...F.platte, ...F.streifen, ...F.fuesse.map(f => f.rect)], wände = D.walls.map(E.wallRect), all = [...rects, ...wände], x0 = Math.min(...all.map(r => r[0])), y0 = Math.min(...all.map(r => r[1])), x1 = Math.max(...all.map(r => r[2])), y1 = Math.max(...all.map(r => r[3]));
    const nx = Math.min(...wände.map(r => r[0])), ny = Math.min(...wände.map(r => r[1])), nX = Math.max(...wände.map(r => r[2])), nY = Math.max(...wände.map(r => r[3])), W = 900, k = Math.min((W - 90) / (x1 - x0), 560 / (y1 - y0)), X = v => 70 + (v - x0) * k, Y = v => 40 + (v - y0) * k, H = Y(y1) + 14;
    const kiste = (r, c) => `<rect x="${X(r[0])}" y="${Y(r[1])}" width="${(r[2] - r[0]) * k}" height="${(r[3] - r[1]) * k}" ${c}/>`;
    const svg = `<svg class="elev" viewBox="0 0 ${W} ${H}" role="img" aria-label="Fundamentplan von oben">${F.platte.map(r => kiste(r, 'fill="#e6e4de"')).join('')}${F.streifen.map(r => kiste(r, 'fill="#aaa79f"')).join('')}${F.fuesse.map(f => kiste(f.rect, `fill="#aaa79f" stroke="${INK}"`)).join('')}${wände.map(r => kiste(r, `fill="none" stroke="${INK}" stroke-dasharray="4 3"`)).join('')}${F.fuesse.map(f => `<text x="${X(f.x)}" y="${Y(f.y) + 4}" font-size="11" text-anchor="middle" fill="${INK}">${f.name}</text>`).join('')}${dim(X(nx), 18, X(nX), 18, mm(nX - nx))}${dim(30, Y(ny), 30, Y(nY), mm(nY - ny))}</svg>`;
    return `<h4>Fundamentplan</h4><p class="note">Von oben, Maße in mm. Dunkel: Fundament, ${F.platte.length ? 'hell: Bodenplatte, ' : ''}gestrichelt: Wände.</p>${svg}` + (F.fuesse.length ? `<details${druck ? ' open' : ''}><summary>Lage der ${F.fuesse.length === 1 ? 'Mitte des Fundaments' : F.fuesse.length + ' Fundamente'}, gemessen ab der linken oberen Außenecke der Wände</summary>${table(['Nr.', '>nach rechts', '>nach unten', 'trägt'], F.fuesse.map(f => [f.name, mm(f.x - nx), mm(f.y - ny), f.wer.join(', ')]))}</details>` : '');
  }
  $('v-bau').addEventListener('change', e => {   // Fundamentmaße: leer heißt Startwert
    const k = e.target.dataset.g; if (!k) return; const grund = { ...model.grund }, l = E.GRUND[k], id = e.target.id, v = parse(e.target.value);
    if (e.target.value.trim() === '') delete grund[k]; else if (!Number.isFinite(v) || v < l[0] || v > l[1]) { flash(`Erlaubt sind ${mm(l[0])} bis ${mm(l[1])}`); drawBau(); return $(id).focus(); } else grund[k] = v;
    set({ ...model, grund }); const f = $(id); if (f) f.focus();
  });
  /* Schichten eines Bauteils: Auswahl je Platz, Ergebnis, Hinweise und Vergleich mit den Werten des Landes */
  function schichtHTML(teil, druck) {   // druck: Text statt Eingabefelder
    const A = Aufbau, r = A.rechne(model, D, teil), titel = `<h3>${A.TEIL[teil]}: ${teil === 'innenwand' ? 'Dämmung' : 'Schichten ' + A.RICHTUNG[teil]}</h3>`; if (r.leer === '') return '';   // gibt es in diesem Gebäude nicht
    if (r.leer) return titel + `<p>${r.leer}</p>`;
    const box = (e, k, v, label) => druck ? (v === null ? 'fehlt' : String(Math.round(v * 1000) / 1000).replace('.', ',')) : `<input class="n" inputmode="decimal" data-s="${teil}.${e.platz}" data-k="${k}" id="s-${teil}-${e.platz}-${k}" aria-label="${A.TEIL[teil]}, ${A.platzName(teil, e.platz)}, ${label}" value="${v === null ? '' : String(Math.round(v * 1000) / 1000).replace('.', ',')}">`;
    const name = s => s === 'ohne' ? 'ohne' : A.STOFFE[s].name;
    const rows = r.liste.map(e => {
      const wahl = druck ? name(e.stoff) : `<select data-s="${teil}.${e.platz}" data-k="stoff" id="s-${teil}-${e.platz}-stoff" aria-label="${A.TEIL[teil]}, ${A.platzName(teil, e.platz)}, Baustoff"><option value="">Startwert: ${name(e.start)}</option>${[...(A.pflicht(teil, e.platz) ? [] : ['ohne']), ...A.wahl(teil, e.platz)].map(s => `<option value="${s}" ${e.eigen && s === e.stoff ? 'selected' : ''}>${name(s)}</option>`).join('')}</select>`;
      if (!e.m) return [A.platzName(teil, e.platz), wahl, '', '', '', ''];
      const hat = k => A.felder(e.m).includes(k), kenn = [hat('sd') ? `sd ${box(e, 'sd', e.sd, 'sd-Wert in m')} m` : '', hat('lam') ? `λ ${box(e, 'lam', e.lam, 'Wärmeleitfähigkeit in W/mK')}` : '',
        hat('kg') ? `${box(e, 'kg', e.mass, 'Gewicht in kg/m²')} kg/m²` : '', hat('rho') && !e.m.rho ? `${box(e, 'rho', e.rho, 'Rohdichte in kg/m³')} kg/m³` : ''].filter(Boolean).map(x => `<span class="k">${x}</span>`).join('');
      return [A.platzName(teil, e.platz), wahl, e.d === null ? '' : e.m.daemm || e.fest ? mm(e.d) : box(e, 'd', e.d, 'Dicke in mm'), kenn, num(e.flaeche, 1) + '\u00a0m²', e.m.folie ? '' : e.mass === null ? '<span class="none">fehlt</span>' : num(e.kg) + '\u00a0kg'];
    });
    const land = model.bau.land && Laender.WERTE[model.bau.land], ref = v => v === null ? 'keine Anforderung' : num(v, 2);
    const zeilen = land && land.u !== Laender.NICHT ? A.vergleich(r, land.u) : [];
    const vgl = r.U === null || teil === 'platte' ? '' : teil === 'decke' ? '<p class="note">Für die Decke sind keine Länderwerte hinterlegt.</p>' : !land ? '<p class="note">' + (druck ? 'Kein Land gewählt, deshalb kein Vergleich mit Vorgaben.' : 'Wähle oben ein Land, dann steht hier der Vergleich mit dessen Werten.') + '</p>' : land.u === Laender.NICHT ? `<p>Vergleich mit ${E.LAENDER[model.bau.land]}: <span class="none">${Laender.NICHT}</span></p>`
      : table([`Vergleich mit ${E.LAENDER[model.bau.land]}, falls das zutrifft`, '>Vorgabe', '>Dein Aufbau', 'Ergebnis'], zeilen.map(v => {
        const rc = v.zeile.art === 'rc', eh = rc ? ' m²K/W' : ' W/m²K', text = v.ok === null ? 'keine Anforderung' : v.zeile.art === 'ref' ? (v.ok ? 'mindestens so gut wie der Vergleichswert' : 'schlechter als der Vergleichswert, das ist kein Ausschluss') : v.ok ? 'erfüllt' : 'nicht erfüllt';
        return [esc(v.zeile.fuer), v.soll === null ? '' : (rc ? 'Rc mindestens ' : v.zeile.art === 'ref' ? 'U Vergleich ' : 'U höchstens ') + ref(v.soll) + eh, (rc ? 'Rc ' : 'U ') + num(v.ist, v.soll !== null && !v.ok && num(v.ist, 2) === num(v.soll, 2) ? 4 : 2) + eh, text];
      }));
    if (druck) for (let i = rows.length; i--;) if (!r.liste[i].m) rows.splice(i, 1);
    return titel + (rows.length ? table(['Schicht', 'Baustoff', '>Dicke mm', 'Kennwert', '>Fläche', '>Gewicht'], rows) : '')
      + `<div class="figs">${r.U === null ? '' : `<div><b>${num(r.U, 2)}</b>U-Wert, W/m²K</div>`}${teil === 'platte' ? '' : `<div><b>${num(r.f * 100)} %</b>Holzanteil im Gefach</div>`}<div><b>${r.gewicht.fehlt.length ? 'über ' : ''}${num(r.gewicht.summe)} kg</b>Gewicht, davon ${num(r.gewicht.holz)} kg Holz</div></div>`
      + r.hinweise.map(h => `<div class="issue${h.stufe === 'warn' ? '' : ' soft'}">${esc(h.text)}.</div>`).join('') + vgl;
  }
  const unten = () => D.boden ? 'dem Holzboden' : D.fundament.platte.length ? 'der Bodenplatte' : 'dem Fundament';   // worauf die Wände stehen, Höhe 0
  /* Holzboden und Deckenbalken: Auswahl und Maße. Leer heißt Startwert. */
  function balkenHTML() {
    const b = model.balken, g = D.balken, w = { holz: 'mit Balken', ohne: 'ohne' }, feld = (k, label) => `<label class="f"><span>${label} <small>mm</small></span><input data-b="${k}" id="b-${k}" inputmode="decimal" placeholder="${mm(g[k])}" value="${b[k] === undefined ? '' : String(b[k]).replace('.', ',')}"></label>`;
    const auswahl = (k, label, start) => `<label class="f wide"><span>${label}</span><select data-b="${k}" id="b-${k}"><option value="">Startwert: ${w[start]}</option>${Object.entries(w).map(([v, t]) => `<option value="${v}" ${b[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
    const n = (l, r) => l.filter(p => p.role === r).length, B = D.boden, K = D.decke;
    return `<h3>Holzboden und Deckenbalken</h3><p class="note"><b>Keine Bemessung.</b> Querschnitte, Abstände und Spannweiten sind Annahmen. Der Holzboden liegt unter den Wänden: Unter jeder Wand liegt ein Balken in ihrer Breite, dazwischen spannen Bodenbalken. Deckenbalken hängen zwischen den Wänden, ihre Oberkante liegt auf Wandhöhe, bei flachen Walmdächern knapp unter den Gratsparren.</p>
    <div class="form">${auswahl('boden', 'Holzboden', g.startBoden)}${auswahl('decke', 'Deckenbalken', 'ohne')}${B ? feld('bodenB', 'Bodenbalken, Breite') + feld('bodenH', 'Bodenbalken, Höhe') + feld('bodenCC', 'Bodenbalken, Abstand') + (D.fundament.platte.length ? '' : feld('spann', 'Größte Spannweite im Boden')) + feld('deck', 'Dicke der Platte darauf') : ''}${K ? feld('deckeB', 'Deckenbalken, Breite') + feld('deckeH', 'Deckenbalken, Höhe') + feld('deckeCC', 'Deckenbalken, Abstand') : ''}</div>`
      + (B ? `<p>Holzboden: ${n(B.holz, 'Randbalken')} Randbalken, ${n(B.holz, 'Bodenträger')} Bodenträger, ${n(B.holz, 'Bodenbalken')} Bodenbalken. Platte darauf ${num(B.flaeche, 1)} m². Gesamthöhe ${mm(B.u)} mm.</p>` : '') + (K ? `<p>Decke: ${K.holz.length} Deckenbalken. Lichte Höhe darunter ${mm(K.z0)} mm, ohne Bekleidung.</p>` + K.issues.map(i => `<div class="issue">${esc(i.text)}.</div>`).join('') : '');
  }
  $('v-bau').addEventListener('change', e => {   // Boden und Decke
    const k = e.target.dataset.b; if (!k) return; const balken = { ...model.balken }, id = e.target.id, l = E.BALKEN[k], t = e.target.value.trim();
    if (t === '') delete balken[k]; else if (!l) balken[k] = t; else { const v = parse(t); if (!Number.isFinite(v) || v < l[0] || v > l[1]) { flash(`Erlaubt sind ${mm(l[0])} bis ${mm(l[1])}`); drawBau(); return $(id).focus(); } balken[k] = v; }
    set({ ...model, balken }); const f = $(id); if (f) f.focus();
  });
  /* Plattenplan: Übersicht, je Platte Verlegung, Teile und Zuschnitt. Der Inhalt entsteht erst beim Aufklappen, im Druck immer. */
  let planVon = null, plan = null; const offen = new Set(), platten = () => { if (planVon !== D) { planVon = D; plan = Aufbau.plattenplan(model, D); } return plan; };
  function flaecheSVG(q) {   // eine belegte Fläche: Wand und Dach von unten nach oben, Boden und Decke wie im Grundriss
    const f = q.f, hoch = f.steht || f.auf, W = f.quer ? f.h : f.b, H = f.quer ? f.b : f.h, P = hoch ? (u, v) => [u, H - v] : f.quer ? (u, v) => [v, u] : (u, v) => [u, v], fs = Math.max(W, H * 1.4) / 30, r1 = v => Math.round(v * 10) / 10, pt = (u, v) => P(u, v).map(r1).join(' ');
    const s = q.teile.map(t => {
      const fill = t.voll && t.b * t.l > plan.W * plan.H - 1000 ? '#e8c08a' : '#f6e6cb'; let form, mitte = [(t.box[0] + t.box[2]) / 2, (t.box[1] + t.box[3]) / 2, t.box[2] - t.box[0], t.box[3] - t.box[1]];
      if (t.poly) { form = `<path d="M${t.poly.map(a => pt(...a)).join('L')}Z" fill="${fill}" stroke="${INK}" stroke-width="${r1(fs / 14)}"/>`; const n = t.poly.length; mitte = [t.poly.reduce((a, p) => a + p[0], 0) / n, t.poly.reduce((a, p) => a + p[1], 0) / n, mitte[2] / 2, mitte[3] / 2]; }
      else { let d = ''; E.edges(t.rects, [], (l, x, y, k) => { d += k.o === 'h' ? `M${pt(k.s0, k.c)}L${pt(k.s1, k.c)}` : `M${pt(k.c, k.s0)}L${pt(k.c, k.s1)}`; }); form = `<path d="${t.rects.map(r => `M${pt(r[0], r[1])}L${pt(r[2], r[1])}L${pt(r[2], r[3])}L${pt(r[0], r[3])}Z`).join('')}" fill="${fill}"/><path d="${d}" stroke="${INK}" stroke-width="${r1(fs / 14)}" fill="none"/>`; if (t.rects.length > 1) { const g = t.rects.reduce((a, r) => (r[2] - r[0]) * (r[3] - r[1]) > (a[2] - a[0]) * (a[3] - a[1]) ? r : a); mitte = [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2, g[2] - g[0], g[3] - g[1]]; } }
      const [x, y] = P(mitte[0], mitte[1]), bw = f.quer ? mitte[3] : mitte[2], bh = f.quer ? mitte[2] : mitte[3], g = Math.min(fs, bw / (t.pos.length * 0.62), bh * 0.95);
      return form + (g > fs * 0.3 ? `<text x="${r1(x)}" y="${r1(y + g * 0.36)}" font-size="${r1(g)}" text-anchor="middle" fill="${INK}">${t.pos}</text>` : '');
    }).join('');
    return `<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="${-r1(fs / 4)} ${-r1(fs / 4)} ${r1(W + fs / 2)} ${r1(H + fs / 2)}" role="img" aria-label="Plattenverlegung ${esc(f.name)}, ${f.blick}">${s}</svg><figcaption><b>${esc(f.name)}</b>, ${mm(Math.round(W))} × ${mm(Math.round(H))} mm, ${f.blick}</figcaption></figure>`;
  }
  function schnittSVG(b, n) {   // eine Platte liegend: Länge nach rechts, Breite nach unten
    const W = plan.H, H = plan.W, fs = W / 20;
    return `<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 ${W + 20} ${H + 20}" role="img" aria-label="Zuschnitt einer Platte"><rect width="${W}" height="${H}" fill="#dddbd5" stroke="${INK}" stroke-width="8"/>${b.map(({ t, x, y }) => { const g = Math.min(fs, t.l / (t.pos.length * 0.62), t.b * 0.95), lang = `${mm(Math.round(t.l))} × ${mm(Math.round(t.b))}`, zwei = t.b > g * 2.3 && t.l > lang.length * g * 0.45; return `<rect x="${y}" y="${x}" width="${t.l}" height="${t.b}" fill="#f6e6cb" stroke="${INK}" stroke-width="6"/>${t.voll ? '' : t.form.ecken ? `<path d="M${y} ${x}h${t.l}v${t.b}h${-t.l}ZM${t.form.ecken.map(p => (y + p[1]) + ' ' + (x + p[0])).join('L')}Z" fill="#dddbd5" fill-rule="evenodd" stroke="${INK}" stroke-width="6"/>` : t.form.aus.map(a => `<rect x="${y + a[1]}" y="${x + a[0]}" width="${a[3] - a[1]}" height="${a[2] - a[0]}" fill="#dddbd5" stroke="${INK}" stroke-width="6"/>`).join('')}<text x="${y + t.l / 2}" y="${x + t.b / 2 + (zwei ? -g * 0.1 : g * 0.36)}" font-size="${g}" text-anchor="middle" fill="${INK}">${t.pos}</text>${zwei ? `<text x="${y + t.l / 2}" y="${x + t.b / 2 + g * 0.85}" font-size="${g * 0.75}" text-anchor="middle" fill="${INK}">${lang}</text>` : ''}`; }).join('')}</svg><figcaption>${n} ×</figcaption></figure>`;
  }
  const ausschnitt = (p, trenn) => { const zahl = v => num(v, v % 1 ? 1 : 0); return p.voll ? '' : p.form.ecken ? 'schräg, Ecken bei ' + p.form.ecken.map(e => e.map(zahl).join(' / ')).join(', ') : p.form.genau ? p.form.aus.map(a => `Ausschnitt ${zahl(a[2] - a[0])} × ${zahl(a[3] - a[1])} bei ${zahl(a[0])} / ${zahl(a[1])}`).join(trenn) : 'mit Ausschnitt, Form siehe Verlegung'; };
  function plattenTeil(g) {
    const arten = new Map(); let aus = 0; for (const b of g.platten) { if (b.length === 1 && b[0].t.b * b[0].t.l > plan.W * plan.H - 1000) { if (!b[0].t.voll) aus++; continue; } const k = b.map(c => c.t.pos + '@' + Math.round(c.x) + ',' + Math.round(c.y)).join(); const a = arten.get(k) || { b, n: 0 }; a.n++; arten.set(k, a); }
    const zahl = v => num(v, v % 1 ? 1 : 0), ganze = g.stueck - aus - [...arten.values()].reduce((a, v) => a + v.n, 0);
    return `<h4>${g.zeichen}: Verlegung</h4>${g.orte.map(o => `<p class="vor"><b>${o.name}</b></p><div class="tafeln">${o.flaechen.map(flaecheSVG).join('')}</div>`).join('')}
      <h4>${g.zeichen}: Teile</h4><p class="note">Breite und Länge zählen wie auf der Platte. Ausschnitte und Ecken stehen als Breite × Länge; „bei“ zählt von der linken und der unteren Kante der stehenden Platte, gesehen wie in der Zeichnung.</p><div class="teile">${table(['Teil', '>Breite mm', '>Länge mm', '>Stück', ''], g.pos.map(p => [p.pos, zahl(p.b), zahl(p.l), p.n, ausschnitt(p, '<br>')]))}</div>
      <h4>${g.zeichen}: Zuschnitt</h4>${ganze ? `<p>${ganze} ${ganze === 1 ? 'Platte bleibt' : 'Platten bleiben'} ganz.${aus ? ` Aus ${aus} weiteren wird nur je ein Teil in voller Größe mit Ausschnitt.` : ''}</p>` : ''}${arten.size ? `<p class="note vor">Grau ist Rest. Sägeschnitt ${mm(model.rules.kerf)} mm.</p><div class="tafeln klein">${[...arten.values()].map(a => schnittSVG(a.b, a.n)).join('')}</div>` : ''}`;
  }
  function plattenHTML(alles) {
    const p = platten(), titel = '<h3>Plattenplan</h3>', fehlt = Aufbau.luecken(model, D).map(t => `<div class="issue">${esc(t)}.</div>`).join('');
    if (!p.gruppen.length) return titel + (fehlt ? '<p>Für die vorhandenen Flächen gibt es keinen Plattenplan.</p>' + fehlt : '<p>Dein Aufbau enthält noch keine Platten.' + (alles ? '' : ' Wähle sie oben bei den Schichten.') + '</p>');
    return titel + `<p class="note">Alle Platten sind ${mm(p.W)} × ${mm(p.H)} mm groß${alles ? '' : ', das stellst du in der Seitenleiste ein'}. An Wänden stehen sie, in Dach, Decke und Boden liegen sie in möglichst versetzten Reihen. Die Längsfugen zwischen diesen Reihen sind nicht geprüft, plane dort Nut und Feder oder Querhölzer ein. Reste werden in anderen Teilen derselben Platte verwendet, kein Teil wird gedreht. Innenwände bekommen auf beiden Seiten den Baustoff der Raumseite. Nicht enthalten: Giebel über dem Rähm, die Stirnseite von Boden und Decke und die Plattendicke an Ecken.</p>
      ${table(['', 'Platte', '>Fläche', '>Platten', '>Verschnitt'], p.gruppen.map(g => [g.zeichen, `${esc(g.name)}, ${mm(g.d)} mm<small>${g.orte.map(o => `${o.name}: ${num(o.netto, 1)} m²`).join('<br>')}</small>`, num(g.netto, 1) + '\u00a0m²', num(g.stueck), num(g.verschnitt / g.brutto * 100) + '\u00a0%']))}${fehlt}${p.hinweise.map(h => `<div class="issue soft">${esc(h)}.</div>`).join('')}`
      + p.gruppen.map(g => { const k = g.key, auf = alles || offen.has(k); return alles ? plattenTeil(g) : `<details data-platte="${k}" ${auf ? 'open' : ''}><summary>${g.zeichen}: ${esc(g.name)}, ${mm(g.d)} mm: Verlegung, Teile und Zuschnitt</summary><div>${auf ? plattenTeil(g) : ''}</div></details>`; }).join('');
  }
  $('v-bau').addEventListener('click', e => {
    if (e.target.dataset.do === 'gelesen') { altText = null; store(); merk([]); try { localStorage.setItem(KEY + '.gelesen', JSON.stringify(Aufbau.fremde(model))); } catch (e) { /* dann steht die Meldung beim nächsten Start noch einmal da */ } draw(); } if (e.target.dataset.do === 'sichern') { const t = altStaende()[+e.target.dataset.nr || 0]; if (t !== undefined) download('Ständerwerk alter Stand.json', t, 'application/json'); }
    if (e.target.dataset.do === 'loeschen') { try { localStorage.removeItem(KEY + '.defekt'); } catch (f) { flash('Der Browser lässt das Löschen nicht zu'); } draw(); }
  });
  $('v-bau').addEventListener('toggle', e => {
    const d = e.target, k = d.dataset && d.dataset.platte; if (!k) return; if (!d.open) { offen.delete(k); return; }
    offen.add(k); const g = platten().gruppen.find(g => g.key === k); if (g && !d.lastElementChild.innerHTML) d.lastElementChild.innerHTML = plattenTeil(g);
  }, true);
  function stoffHTML() {   // Quellen aller Baustoffe, damit jeder Wert nachlesbar ist
    const A = Aufbau, q = p => { const s = A.QUELLEN[p[1]]; return `<small><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>, ${esc(s.stand)}</small>`; }, none = '<span class="none">nicht hinterlegt</span>';
    const cell = (p, f) => p === undefined ? '' : p === null ? none : f(p[0]) + q(p);
    return `<p class="note"><b>Orientierung, kein Nachweis.</b> Der U-Wert folgt dem vereinfachten Verfahren mit oberem und unterem Grenzwert, der Holzanteil kommt aus den geplanten Hölzern. Nicht enthalten sind Fenster und Türen, Wärmebrücken an Ecken und Anschlüssen, Befestigungsmittel, die Lattung hinter Fassaden, das Gewicht der Dampfbremse, Schnee und Nutzlasten. Bei Dämmstoffen steht das ungünstige Ende der Spanne, der sd-Wert der Dampfbremse ist eine Annahme ohne Quelle: Trag die Werte aus dem Datenblatt deines Produkts ein. Die Dicke der Dämmung folgt aus Wandtiefe und Sparrenhöhe.</p>
    <details><summary>Baustoffwerte und Quellen, gelesen am ${A.GELESEN}</summary>${table(['Baustoff', 'λ in W/mK', 'Gewicht', 'µ (feucht / trocken oder Spanne)'], Object.values(A.STOFFE).map(m => m.folie ? [esc(m.name), '', 'nicht gerechnet', `sd ${mm(m.sd)} m<small>Annahme ohne Quelle</small>`] : [esc(m.name), m.flach ? '' : cell(m.lam, v => num(v, 3)), m.flach ? cell(m.kg, v => num(v) + ' kg/m²') : cell(m.rho, v => num(v) + ' kg/m³'), m.flach ? '' : cell(m.mu, v => v[0] === v[1] ? num(v[0]) : v.map(x => num(x)).join(' / '))]))}
    <p>Grenzen für die Feuchte-Hinweise: ${q(['', 'sd'])}</p></details>`;
  }
  $('v-bau').addEventListener('change', e => {   // Schichten: gespeichert wird nur, was hier eingegeben ist
    const { s, k } = e.target.dataset; if (!s) return; const [teil, platz] = s.split('.'), id = e.target.id, all = { ...model.aufbau[teil] }, eff = Aufbau.schichten(model, teil).find(q => q.platz === platz);
    if (k === 'stoff') { if (e.target.value) all[platz] = { stoff: e.target.value }; else delete all[platz]; }
    else {
      const n = { ...(eff.eigen ? all[platz] : {}), stoff: eff.stoff }, l = E.SCHICHT[k];   // ein eigener Wert hält auch den Baustoff fest
      if (e.target.value.trim() === '') delete n[k]; else { const t = e.target.value.trim(), v = k === 'd' || t.includes(',') ? parse(t) : Number(t);   // bei Kennwerten ist ein Punkt immer das Komma, nie ein Tausenderpunkt
        if (!Number.isFinite(v) || v < l[0] || v > l[1]) { flash(`Erlaubt sind ${String(l[0]).replace('.', ',')} bis ${mm(l[1])}`); drawBau(); return $(id).focus(); } n[k] = v; }
      all[platz] = n;
    }
    set({ ...model, aufbau: { ...model.aufbau, [teil]: all } }); const f = $(id); if (f) f.focus();
  });
  function landHTML(land) {   // Werte des Landes, jeder mit Quelle und Stand; fehlende stehen sichtbar als „nicht hinterlegt“
    const L = Laender, w = L.WERTE[land], none = `<span class="none">${L.NICHT}</span>`;
    const src = e => `<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.quelle)}</a><small>${esc(e.stand)}</small>`, what = e => esc(e.fuer) + (e.hinweis ? `<small>${esc(e.hinweis)}</small>` : '');
    const u = v => v === null ? 'keine Anforderung' : num(v, 2), m = v => num(v / 1000, v % 100 ? 2 : 1) + ' m', list = a => a.map(mm).join(', ');
    const more = (name, v, text) => v === L.NICHT ? [[name, none, '']] : v.map(e => [name, text(e) + `<small>${what(e)}</small>`, src(e)]);
    return `<h3>Werte für ${E.LAENDER[land]}</h3><p class="note">Nur zur Orientierung und meist nur für beheizte Gebäude. Verbindlich sind die geltenden Vorschriften, frag Bauamt oder Energieberatung. Den Vergleich mit deinem Aufbau findest du oben bei Fundament, Außenwand, Dach und Holzboden. Holz- und Plattenmaße gehen noch nicht in die Berechnung ein. Quellen gelesen am ${L.GELESEN}.</p>
    <h3>Wärmeschutz</h3>${w.u === L.NICHT ? `<p>${none}</p>` : table(['Gilt für', '>Außenwand', '>Dach', '>Boden auf Erdreich', '>Boden über Außenluft', 'Bedeutung', 'Quelle und Stand'], w.u.map(e => [what(e), u(e.wand), u(e.dach), u(e.boden), u(e.luft), `${L.ARTEN[e.art].name}<small>${L.ARTEN[e.art].einheit}</small>`, src(e)])) + (w.offen ? `<p>${none} für: ${esc(w.offen)}.</p>` : '')}
    <h3>Frosttiefe, Holz und Platten</h3>${table(['Thema', 'Angabe', 'Quelle und Stand'], [
      ...more('Frostfreie Gründung', w.frost, e => e.von === e.bis ? m(e.von) : `${m(e.von)} bis ${m(e.bis)}`),
      ...more('Übliche Holzmaße, mm', w.holz, e => Object.entries(e.querschnitte).map(([b, h]) => h ? `${b} × ${list(h)}` : `${b} breit`).join('<br>')),
      ...more('Übliche Plattenmaße, mm', w.platte, e => e.formate.map(f => f.map(mm).join(' × ')).join('<br>') + `<br>Dicke ${list(e.dicken)}`)])}`;
  }
  $('v-bau').addEventListener('change', e => { const k = e.target.dataset.k; if (!k || !(k in E.BAU)) return; set({ ...model, bau: { ...model.bau, [k]: e.target.value } }); $('f-' + k).focus(); });

  /* ---------- Material ---------- */
  const NOTE = '<div class="nostatic"><b>Keine statische Berechnung!</b> Querschnitte, Abstände, Stürze, Pfetten, Pfosten, Dach und Fundament sind nur Annahmen. Vor Einkauf und Bau durch Statiker oder Zimmerei prüfen lassen.</div>';
  const sec = s => s.replace(/\./g, ',');
  const bedarf = () => Aufbau.bedarf(model, D, frost(), platten()), euro = v => num(v, 2) + '\u00a0€';
  function kostenHTML(druck) {   // Mengen mit Preisfeld; im Druck nur Werte
    const b = bedarf(), ohne = b.ohne.length, fehlt = D.buy.tooLong.length, luecken = b.luecken.map(t => `<div class="issue">${esc(t)}.</div>`).join(''); if (!b.posten.length) return '<h3>Mengen und Kosten</h3><p>Noch nichts geplant.</p>' + luecken;
    const zeilen = b.posten.map(p => [
      (p.zeichen ? p.zeichen + ': ' : '') + esc(p.name) + (p.orte.length ? `<small>${p.orte.map(o => `${o.name}: ${num(o.netto, p.einheit === 'm²' ? 1 : 2)} ${p.einheit}`).join('<br>')}</small>` : ''), p.netto === null ? '' : num(p.netto, 1) + '\u00a0m²',
      p.stueck ? `${num(p.stueck)}\u00a0Platten<small>${num(p.menge, 1)} m²</small>` : num(p.menge, p.einheit === 'm²' ? 1 : 2) + '\u00a0' + p.einheit,
      druck ? (p.preis === null ? '–' : `${num(p.preis, 2)}\u00a0€/${p.einheit}`) : `<span class="k"><input class="n" inputmode="decimal" data-preis="${p.key}" id="p-${p.key}" aria-label="Preis ${esc(p.name)}, Euro je ${p.einheit}" value="${p.preis === null ? '' : String(p.preis).replace('.', ',')}"> €/${p.einheit}</span>${p.gemeinsam ? '<small>gemeinsamer Preis, bis du hier einen eigenen einträgst</small>' : ''}`, p.kosten === null ? '–' : euro(p.kosten)]);
    zeilen.push([`<b>${ohne ? 'Summe der Posten mit Preis' : 'Summe'}</b>`, '', '', '', `<b>${ohne === b.posten.length ? '–' : euro(b.summe)}</b>`]);
    return `<h3>Mengen und Kosten</h3><p class="note">Preise trägst du selbst ein, das Tool hinterlegt keine. Platten kommen aus dem Plattenplan mit ${mm(model.rules.panelW)} × ${mm(model.rules.panelH)} mm, bezahlt wird die ganze Platte. Dämmung, Bretter, Bahnen und Eindeckung zählen nach Fläche mit ${mm(model.rules.sheetWaste)} % Zuschlag, Bauholz nach ganzen Stangen.</p>
    ${table(['Material', '>Fläche', '>Bedarf', '>Preis', '>Kosten'], zeilen)}
    ${ohne ? `<p>Ohne Preis und nicht in der Summe: ${esc(b.ohne.join('; '))}.</p>` : ''}${fehlt ? `<div class="issue">${fehlt === 1 ? 'Ein Holz ist' : fehlt + ' Hölzer sind'} länger als die längste Lagerlänge und fehlen in Bedarf und Kosten.</div>` : ''}${luecken}${b.notizen.map(t => `<div class="issue soft">${esc(t)}.</div>`).join('')}
    <p class="note">Nicht enthalten: Fenster, Türen, Verbindungsmittel, Lattung hinter Fassaden, Giebel über dem Rähm, Bewehrung, Schalung, Dachrinnen, Lieferung und Arbeitszeit. Aushub ist das feste Volumen ohne Arbeitsraum und Auflockerung.</p>`;
  }
  $('v-mat').addEventListener('change', e => {   // Preise: leer heißt kein Preis
    const k = e.target.dataset.preis; if (!k) return; const t = e.target.value.trim(), v = t === '' ? null : parse(t), id = e.target.id, l = k === 'holz' ? LIM.price : E.PREIS;
    if (v !== null && (!Number.isFinite(v) || v < l[0] || v > l[1])) { flash(`Erlaubt sind ${mm(l[0])} bis ${mm(l[1])} €`); drawMat(); return $(id).focus(); }
    if (k === 'holz') set({ ...model, rules: { ...model.rules, price: v || 0 } }); else {
      const preise = { ...model.preise }, l = bedarf().posten, p = l.find(q => q.key === k);
      if (v !== null) preise[k] = v; else if (p && p.gemeinsam) {   // geleert wird der gemeinsame Preis, außer ein sichtbarer Posten trägt ihn selbst
        const b = l.find(q => q.key === p.basis); if (b) { flash(`Der Preis gilt gemeinsam mit „${b.name}“. Lösch ihn dort oder trag hier einen eigenen ein`); drawMat(); return $(id).focus(); }
        for (const q of l) if (q !== p && q.gemeinsam && q.basis === p.basis) preise[q.key] = preise[p.basis]; delete preise[p.basis];   // die anderen behalten ihn als eigenen
      } else delete preise[k];
      set({ ...model, preise });
    }
    const f = $(id); if (f) f.focus();
  });
  function materialHTML(druck) {
    const b = D.buy, R = model.rules;
    return `<h2>Material für ${esc(model.name)}</h2>
    <div class="figs"><div><b>${num(D.pieces.length)}</b>Hölzer</div><div><b>${num(b.net / 1000, 1)} m</b>Zuschnitt</div><div><b>${num(b.bought / 1000, 1)} m</b>Einkauf</div><div><b>${num(b.vol, 2)} m³</b>Holz</div><div><b>${b.bought ? num(b.waste / b.bought * 100, 1) : 0} %</b>Verschnitt</div>${R.price ? `<div><b>${num(b.vol * R.price)} €</b>Holz bei ${num(R.price)} €/m³</div>` : ''}</div>
    ${NOTE}
    ${D.issues.map(i => `<div class="issue${i.soft ? ' soft' : ''}">${esc(i.text)}</div>`).join('')}
    <h3>Einkauf Holz</h3>${table(['Querschnitt mm', '>Lagerlänge mm', '>Stangen', '>Summe m', '>m³'], b.list.map(l => [sec(l.sec), mm(l.stock), l.n, num(l.n * l.stock / 1000, 1), num(l.vol, 3)]))}
    <p class="note">Längen von Sparren und Schiftern gelten über alles, einschließlich Schrägschnitt.</p>
    ${kostenHTML(druck)}
    <h3>Zuschnittliste</h3>${table(['Pos.', 'Bauteil', '>Querschnitt', '>Länge mm', '>Stück', 'Wände'], D.cuts.map(c => [c.pos, c.role, sec(c.sec), mm(c.len), c.n, c.walls.join(', ')]))}
    <h3>Sägeplan</h3><p class="note">Jede Zeile ist eine Stange. Die Nummern sind Positionen aus der Zuschnittliste, schraffiert ist der Rest. Sägeschnitt ${mm(R.kerf)} mm.</p>
    <div class="x"><div class="saw">${b.plans.map(p => `<span>${p.n} × ${sec(p.sec)}, ${mm(p.stock)}</span><div class="bar">${p.cuts.map(c => `<i style="width:${c.len / p.stock * 100}%" title="Pos. ${c.pos}: ${mm(c.len)} mm">${c.pos}</i>`).join('')}</div><span class="r">Rest ${mm(Math.round(p.waste))}</span>`).join('')}</div></div>`;
  }
  function drawMat() { $('v-mat').innerHTML = `<div class="sheet"><div class="row" style="margin:0 0 16px"><button data-csv="cut">Zuschnittliste als CSV</button><button data-csv="buy">Einkaufsliste als CSV</button><button data-csv="platten">Plattenteile als CSV</button></div>${materialHTML()}</div>`; }

  function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  const fname = s => (model.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Projekt') + s;
  function csv(kind) {
    const c = v => typeof v === 'number' ? String(Math.round(v * 1000) / 1000).replace('.', ',') : '"' + String(v).replace(/"/g, '""') + '"', R = model.rules, p = platten(), rows = [];
    if (kind === 'cut') rows.push(['Pos', 'Bauteil', 'Querschnitt mm', 'Länge mm', 'Stück', 'Wände'], ...D.cuts.map(g => [g.pos, g.role, sec(g.sec), g.len, g.n, g.walls.join(' ')]));
    if (kind === 'platten') rows.push(['Teil', 'Platte', 'Dicke mm', 'Breite mm', 'Länge mm', 'Stück', 'Ausschnitt'], ...p.gruppen.flatMap(g => g.pos.map(t => [t.pos, g.name, g.d, t.b, t.l, t.n, ausschnitt(t, '; ')])), ...p.hinweise.map(t => ['Achtung: ' + t]));
    if (kind === 'buy') {   // Platten je Stück, sonst je Einheit; ohne Preis bleibt das Feld leer
      const b = bedarf(), leer = v => v === null ? '' : v, stk = R.panelW * R.panelH / 1e6;
      rows.push(['Artikel', 'Abmessung mm', 'Menge', 'Einheit', 'Preis je Einheit €', 'Kosten €'], ...D.buy.list.map(l => ['Bauholz ' + sec(l.sec), sec(l.sec) + '×' + mm(l.stock).replace(/\./g, ''), l.n, 'Stück', '', '']),
        ...b.posten.map(q => [q.key === 'holz' ? 'Bauholz gesamt, Stangen siehe oben' : q.name, q.stueck ? `${mm(R.panelW).replace(/\./g, '')}×${mm(R.panelH).replace(/\./g, '')}` : '', q.stueck || q.menge, q.stueck ? 'Stück' : q.einheit, leer(q.preis === null || !q.stueck ? q.preis : q.preis * stk), leer(q.kosten)]), ['Summe der Posten mit Preis', '', '', '', '', b.summe]);
      if (b.ohne.length) rows.push(['Ohne Preis, nicht in der Summe: ' + b.ohne.join('; ')]); rows.push(...b.notizen.map(t => ['Hinweis: ' + t]));
    }
    rows.push(...[...Aufbau.luecken(model, D), ...D.issues.map(i => i.text)].map(t => ['Achtung: ' + t]));
    rows.push(['Hinweis: Keine statische Berechnung, auch nicht für Fundamente. Vor Einkauf und Bau durch Statiker oder Zimmerei prüfen lassen.']);
    download(fname({ cut: ' Zuschnitt.csv', buy: ' Einkauf.csv', platten: ' Plattenteile.csv' }[kind]), '\ufeff' + rows.map(r => r.map(c).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  }
  function gebaeudeDruck(date) {   // Fundament, Schichten und Plattenplan, jeder Teil auf eigener Seite
    const b = model.bau, kopf = t => `<h2>${esc(model.name)}: ${t}</h2><p>${date}. ${[b.art && E.ARTEN[b.art].name, b.land && E.LAENDER[b.land]].filter(Boolean).join(', ') || 'Ohne Gebäudeart und Land'}.</p>${NOTE}`, s = (t, h) => `<div class="page sheet">${kopf(t)}${h}</div>`;
    if (!D.walls.length) return ''; const schicht = ['platte', 'boden', 'wand', 'innenwand', 'decke', 'dach'].map(t => schichtHTML(t, true)).join('');
    return s('Fundament', `<div class="grund">${grundHTML(true)}</div>`) + s('Schichten', schicht + '<p class="note"><b>Orientierung, kein Nachweis.</b> Baustoffwerte und Quellen stehen im Tool im Reiter „Gebäude“.</p>') + (platten().gruppen.length || Aufbau.luecken(model, D).length ? s('Plattenplan', plattenHTML(true)) : '');
  }
  function buildPrint() {
    const f = D.foot || [0, 0, 1000, 1000], W = 1100, H = 640, k = Math.min((W - 170) / (f[2] - f[0]), (H - 130) / (f[3] - f[1])), c = { k, x: f[0] - 60 / k, y: f[1] - 50 / k };
    const date = new Date().toLocaleDateString('de-DE');
    $('printout').innerHTML = `<div class="page sheet"><h2>${esc(model.name)}: Grundriss</h2><p>${date}. Maße in mm, außen über Ständerwerk.</p>${NOTE}<svg viewBox="0 0 ${W} ${H}">${planMarkup(c, W, H, false)}</svg></div>`
      + D.walls.map(w => `<div class="page sheet"><h2>${wallHead(w)}</h2><p>${esc(model.name)}, ${date}. ${look(w)}</p>${NOTE}${elevation(w)}${wallTable(w)}</div>`).join('') + `<div class="page sheet">${materialHTML(true)}</div>` + gebaeudeDruck(date);
  }

  /* ---------- Seitenleiste ---------- */
  const field = (k, label, v, unit = 'mm') => `<label class="f"><span>${label} <small>${unit}</small></span><input data-k="${k}" id="f-${k}" inputmode="decimal" value="${String(v).replace('.', ',')}"></label>`;
  const check = (k, label, v) => `<label class="f"><span>${label}</span><input type="checkbox" data-k="${k}" id="f-${k}" ${v ? 'checked' : ''}></label>`;
  const choice = (k, label, v, o) => `<label class="f wide"><span>${label}</span><select data-k="${k}" id="f-${k}">${Object.entries(o).map(([a, b]) => `<option value="${a}" ${a === v ? 'selected' : ''}>${b}</option>`).join('')}</select></label>`;
  let goal = 1;
  function cutBox() {
    const R = model.rules, cut = R.cut, unit = c => c === 1 ? 'volle Millimeter' : `volle ${c} mm`, r = report;
    let s = `<p>${D.odd ? `<b>${num(D.odd)}</b> von ${num(D.pieces.length)} Hölzern haben ${cut > 1 ? `keine Länge auf ${unit(cut)}` : 'eine Länge mit Nachkommastelle'}.` : `Alle ${num(D.pieces.length)} Hölzer haben Längen auf ${unit(cut || 1)}.`}</p>`
      + `<label class="f wide"><span>Längen möglichst auf</span><select id="goal">${[1, 5, 10].map(c => `<option value="${c}" ${c === goal ? 'selected' : ''}>${unit(c)}</option>`).join('')}</select></label>`
      + `<div class="row"><button data-do="opt" class="main">Optimieren</button>${cut ? '<button data-do="nocut">Glätten ausschalten</button>' : ''}</div>`;
    if (r) s += `<div class="done"><b>${num(r.before)} → ${num(r.after)}</b> Hölzer nicht auf ${unit(r.step)}<br>${r.changes.length ? 'Geändert:<ul>' + r.changes.map(c => `<li>${esc(c)}</li>`).join('') + '</ul>' : 'Dafür rückten nur Stiele und Stöße innerhalb der Wände.'}${r.left.length ? `<p>Übrig bleiben einzelne: ${r.left.join(', ')}. Dort widersprechen sich die Maße, meist wegen krummer Holzquerschnitte.</p>` : ''}</div>`;
    else if (cut) s += `<p>Glätten ist aktiv (${unit(cut)}): Stiele, Stöße und Dachüberstand rücken dafür minimal. Nach größeren Änderungen einfach erneut optimieren. Ausschalten löst nur das Glätten, bereits angepasste Wände und Öffnungen setzt Strg+Z zurück.</p>`;
    return s;
  }
  function optimize() {
    const r = E.optimize(model, goal); set(r.model); report = r; panel();
  }
  function ownPanel(o) {
    const btn = '<div class="row"><button data-do="del" class="del">Löschen</button></div>', r1 = v => Math.round(v * 10) / 10;
    if (isBeam(o)) {
      const b = D.beams.find(q => q.id === o.id), h = b.o === 'h';
      return `<h2>Pfette ${b.name}</h2>` + field('own.c', `Lage der Achse (${h ? 'y' : 'x'})`, h ? o.y1 : o.x1) + field('own.a', `Anfang (${h ? 'x' : 'y'})`, h ? o.x1 : o.y1) + field('own.e', `Ende (${h ? 'x' : 'y'})`, h ? o.x2 : o.y2) + field('own.w', 'Breite', o.w) + field('own.h', 'Höhe', o.h)
        + `<p>${b.pieces.length ? `Unterkante ${mm(r1(b.z))} mm, Oberkante ${mm(r1(b.top))} mm über ${unten()}. ${b.pieces.length > 1 ? `${b.pieces.length} Teile: ` : 'Holzlänge: '}${b.pieces.map(p => mm(p.len)).join(' + ')} mm.` : 'Entfällt, siehe Hinweise.'} Enden in einer Außenwand laufen bis zur Außenkante.</p>` + btn;
    }
    const p = D.posts.find(q => q.id === o.id);
    return `<h2>Pfosten ${p.name}</h2>` + field('own.x', 'Lage x (Mitte)', o.x) + field('own.y', 'Lage y (Mitte)', o.y) + field('own.w', 'Breite (x)', o.w) + field('own.d', 'Tiefe (y)', o.d)
      + `<p>${p.box ? `${mm(p.len)} mm lang, steht auf ${p.on ? 'Wand ' + p.on : unten()} und reicht bis ${p.bar ? 'unter die ' + (p.bar.b ? 'Pfette ' + p.bar.b.name : p.bar.role + ' (automatisch)') : 'zur Wandhöhe'}.${p.on ? ' Darunter steht ein Stiel in der Wand, außer über Öffnungen.' : ''}` : p.stud ? 'Keine Pfette darüber: Hier steht nur ein zusätzlicher Stiel in der Wand.' : 'Entfällt, siehe Hinweise.'}</p>` + btn;
  }
  function panel() {
    const R = model.rules, o = selOp(), w = selWall(); let s = '';
    if (picked) s += `<h2>${picked.role}</h2><p>Pos. ${picked.pos}, ${sec(E.secKey(picked.sec))} mm, ${mm(picked.len)} mm lang, ${picked.wall === 'Dach' ? 'Dach' : picked.wall === 'Innen' ? 'im Raum' : picked.wall === 'Boden' ? 'Holzboden' : picked.wall === 'Decke' ? 'Decke' : 'Wand ' + picked.wall}</p>`;
    if (o) {
      const q = E.findWall(D.walls, o);
      s += `<h2>${o.kind === 'door' ? 'Tür' : 'Fenster'}${q ? ' in ' + q.id : ''}</h2>` + field('op.w', 'Breite', o.w) + field('op.h', 'Höhe', o.h) + (o.kind === 'door' ? '' : field('op.sill', 'Brüstung', o.sill)) + (q ? field('op.pos', 'Abstand vom Wandanfang', Math.round((E.opPos(o) - o.w / 2 - q.a0) * 10) / 10) : '')
        + `<p>Alle Maße sind Rohbauöffnungen. Sturz: ${mm(E.headerH(o.w, R))} mm hoch.</p>${o.kind === 'door' && q ? `<p>Öffnet nach ${(q.o === 'h' ? ['Norden (im Plan oben)', 'Süden (im Plan unten)'] : ['Westen (im Plan links)', 'Osten (im Plan rechts)'])[o.side ? 1 : 0]}, DIN ${E.doorLeaf(q, o).din}.</p><div class="row"><button data-do="side" title="Leertaste">Andere Raumseite</button><button data-do="hinge" title="Umschalt + Leertaste">Anschlag wechseln</button></div>` : ''}<div class="row"><button data-do="copy">Kopieren</button><button data-do="del" class="del">Löschen</button></div>`;
    } else if (w) {
      s += `<h2>Wand ${w.id}</h2><p>${w.cls === 'ext' ? 'Außenwand' : 'Innenwand'}, ${mm(w.len)} mm lang, ${mm(w.depth)} mm tief, ${w.pieces.length} Hölzer</p>` + field('wall.c', w.o === 'h' ? 'Lage der Achse (y)' : 'Lage der Achse (x)', w.c)
        + `<div class="row"><button data-do="wallplan">Wandplan</button><button data-do="del" class="del">Löschen</button></div>`;
    } else if (selOwn()) s += ownPanel(selOwn());
    else if (tool === 'beam') { const z = beamSize(); s += '<h2>Neue Pfette</h2>' + field('beam.w', 'Breite', z.w) + field('beam.h', 'Höhe', z.h) + '<p>Parallel zur Traufe zeichnen. Die Oberkante legt sich von selbst unter die Sparren. Läuft sie unter allen Sparren einer Dachseite durch, stoßen zu lange Sparren auf ihr.</p>'; }
    else if (tool === 'post') { const z = postSize(); s += '<h2>Neuer Pfosten</h2>' + field('post.w', 'Breite (x)', z.w) + field('post.d', 'Tiefe (y)', z.d) + '<p>Auf eine Pfette klicken, auch auf eine gestrichelte. Die Länge ergibt sich von selbst.</p>'; }
    else if ((tool === 'window' || tool === 'door')) {
      const d = defs[tool]; s += `<h2>${tool === 'door' ? 'Neue Tür' : 'Neues Fenster'}</h2>` + field('def.w', 'Breite', d.w) + field('def.h', 'Höhe', d.h) + (tool === 'door' ? '' : field('def.sill', 'Brüstung', d.sill));
    }
    if (D.issues.length) s += (s ? '<h3>Hinweise</h3>' : '<h2>Hinweise</h2>') + D.issues.map(i => `<div class="issue${i.soft ? ' soft' : ''}">${esc(i.text)}${i.stock ? `<div class="row"><button data-do="stock" data-len="${i.stock}">Lagerlänge ${mm(i.stock)} ergänzen</button></div>` : ''}</div>`).join('');
    s += (s ? '<h3>Dach</h3>' : '<h2>Dach</h2>') + choice('roofType', 'Dachform', R.roofType, E.ROOFS)
      + (R.roofType === 'none' ? '' : (R.roofType === 'sattel' ? choice('ridgeDir', 'Firstrichtung', R.ridgeDir, { auto: 'Längs zum Haus', x: 'West nach Ost', y: 'Nord nach Süd' }) : '') + (R.roofType === 'pult' ? choice('eave', 'Tiefe Seite', R.eave, { S: 'Süden (im Plan unten)', N: 'Norden (im Plan oben)', W: 'Westen (im Plan links)', O: 'Osten (im Plan rechts)' }) : '')
        + (R.roofType === 'flach' ? '' : field('pitch', 'Neigung', R.pitch, 'Grad')) + field('overhang', 'Überstand', R.overhang) + field('roofCC', 'Sparrenabstand', R.roofCC) + field('rafterH', 'Sparrenhöhe', R.rafterH)
        + (D.roofInfo ? `<p>Oberkante Dachholz ${mm(Math.round(D.roofInfo.ridge))} mm über ${unten()}${Math.abs(D.roofInfo.overhang - R.overhang) > .05 ? `. Überstand für glatte Sparrenlängen: ${mm(Math.round(D.roofInfo.overhang * 10) / 10)} mm` : ''}.</p>` : ''));
    s += (s ? '<h3>' : '<h2>') + 'Zuschnitt vereinfachen' + (s ? '</h3>' : '</h2>') + cutBox();
    s += `${s ? '<h3>' : '<h2>'}Regeln${s ? '</h3>' : '</h2>'}<label class="f wide"><span>Vorgabe</span><select id="preset">${Object.entries(E.PRESETS).map(([k, p]) => `<option value="${k}" ${k === R.preset ? 'selected' : ''}>${p.name}</option>`).join('')}</select></label><p>Übliche Startwerte, kein Nachweis nach Norm. Alles lässt sich anpassen.</p>`
      + field('height', 'Wandhöhe', R.height) + field('cc', 'Stielabstand', R.cc) + field('t', 'Holzdicke', R.t) + field('extDepth', 'Tiefe Außenwand', R.extDepth) + field('intDepth', 'Tiefe Innenwand', R.intDepth) + field('topPlates', 'Rähmlagen', R.topPlates, 'Stück') + check('blocking', 'Querriegel', R.blocking)
      + '<h3>Sturzhöhe nach Öffnungsbreite</h3>' + field('h1', 'bis 1.200', R.h1) + field('h2', 'bis 1.800', R.h2) + field('h3', 'bis 2.400', R.h3) + field('h4', 'darüber', R.h4)
      + '<h3>Einkauf</h3>' + `<label class="f wide"><span>Lagerlängen <small>mm, mit Semikolon getrennt</small></span><input data-k="stock" id="f-stock" value="${R.stock.map(v => String(v).replace('.', ',')).join('; ')}"></label>` + field('kerf', 'Sägeschnitt', R.kerf) + field('panelW', 'Plattenbreite', R.panelW) + field('panelH', 'Plattenlänge', R.panelH) + field('sheetWaste', 'Zuschlag Dämmung, Bretter', R.sheetWaste, '%') + field('slab', 'Bodenplatte', R.slab) + field('price', 'Holzpreis', R.price, '€/m³');
    $('panel').innerHTML = s;
  }
  const LIM = E.REGELN;
  const parse = s => { s = s.trim().replace(/\s/g, ''); if (/,/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return s === '' ? NaN : Number(s); };
  $('panel').addEventListener('change', e => {
    const el = e.target; if (el.id === 'preset') return set({ ...model, rules: { ...E.PRESETS[el.value], preset: el.value, price: model.rules.price, cut: model.rules.cut, roofType: model.rules.roofType, ridgeDir: model.rules.ridgeDir, eave: model.rules.eave, pitch: model.rules.pitch } });
    if (el.id === 'goal') { goal = +el.value; return; }
    const k = el.dataset.k; if (!k) return; const bad = t => { flash(t); panel(); };
    if (el.tagName === 'SELECT') {
      const rules = { ...model.rules, [k]: el.value };   // Pultdächer sind flach, eine Satteldachneigung wäre dort ein Turm
      if (k === 'roofType' && el.value === 'pult' && rules.pitch > 20) rules.pitch = 10;
      if (k === 'roofType' && /sattel|walm/.test(el.value) && rules.pitch < 15) rules.pitch = E.PRESETS[rules.preset].pitch;
      return set({ ...model, rules });
    }
    if (el.type === 'checkbox') return set({ ...model, rules: { ...model.rules, [k]: el.checked } });
    if (k === 'stock') { const a = el.value.split(';').map(parse).filter(v => !Number.isNaN(v)); if (!a.length || a.some(v => v < E.STOCK[0] || v > E.STOCK[1])) return bad('Lagerlängen zwischen 500 und 20.000 mm angeben'); if (a.length > E.STOCKMAX) return bad(`Höchstens ${E.STOCKMAX} Lagerlängen`); return set({ ...model, rules: { ...model.rules, stock: [...new Set(a)].sort((p, q) => p - q) } }); }
    const v = parse(el.value); if (!Number.isFinite(v)) return bad('Bitte eine Zahl eingeben');
    if (/^(beam|post)\./.test(k)) { if (v < 20 || v > 600) return bad('Erlaubt sind 20 bis 600'); const [a, f] = k.split('.'); defs[a] = { ...(a === 'beam' ? beamSize() : postSize()), [f]: v }; return; }
    if (k.startsWith('own.')) {
      const o = selOwn(), f = k.slice(4), n = { ...o }; if (!o) return;
      if (/^[whd]$/.test(f)) { if (v < 20 || v > 600) return bad('Erlaubt sind 20 bis 600'); n[f] = v; }
      else if (Math.abs(v) > 1e5) return bad('Das liegt zu weit außerhalb');
      else if (!isBeam(o)) n[f] = v;
      else { const h = o.y1 === o.y2, [q, c] = h ? ['x', 'y'] : ['y', 'x']; if (f === 'c') n[c + 1] = n[c + 2] = v; else n[q + (f === 'a' ? 1 : 2)] = v; if (n[q + 2] - n[q + 1] < 300) return bad('Mindestens 300 mm lang'); }
      return set(putOwn(n));
    }
    if (k.startsWith('def.')) { defs[tool][k.slice(4)] = v; return; }
    if (k.startsWith('op.')) {
      const o = selOp(), w = E.findWall(D.walls, o), f = k.slice(3); let n = f === 'pos' ? place(w, o, w.a0 + v + o.w / 2) : { ...o, [f]: v };
      const err = w && E.checkOpening(w, n, w.ops, model.rules); if (err) return bad('Geht nicht: ' + err); return set({ ...model, ops: model.ops.map(q => q.id === o.id ? n : q) });
    }
    if (k === 'wall.c') { const w = selWall(), m = E.moveLine(model, w.o, w.c, w.n0, w.n1, v); delete m.movedTo; sel = null; return set(m); }
    const l = LIM[k]; if (!l || v < l[0] || v > l[1]) return bad(`Erlaubt sind ${mm(l[0])} bis ${mm(l[1])}`);
    set({ ...model, rules: { ...model.rules, [k]: k === 'topPlates' ? Math.round(v) : v } });
  });
  function del() {
    const o = selOp(), w = selWall(), t = selOwn(); sel = picked = null;
    if (t) set({ ...model, beams: (model.beams || []).filter(q => q.id !== t.id), posts: (model.posts || []).filter(q => q.id !== t.id) });
    else if (o) set({ ...model, ops: model.ops.filter(q => q.id !== o.id) });
    else if (w) { const ids = new Set(w.ops.map(q => q.id)); set({ ...model, segs: E.removeSpan(model.segs, w.o, w.c, w.n0, w.n1), ops: model.ops.filter(q => !ids.has(q.id)) }); }
  }
  function flip(k) {   // k: side = Raumseite, hinge = Bandseite; gilt auch für die nächste neue Tür
    const o = selOp(); if (!o || o.kind !== 'door') return;
    const v = o[k] ? 0 : 1; defs.door.side = k === 'side' ? v : o.side || 0; defs.door.hinge = k === 'hinge' ? v : o.hinge || 0;
    set({ ...model, ops: model.ops.map(q => q.id === o.id ? { ...q, [k]: v } : q) });
  }
  function copyOp() {
    const o = selOp(), w = o && E.findWall(D.walls, o); if (!w) return;
    for (let d = o.w; d < w.len; d += 50) for (const s of [1, -1]) { const n = { ...place(w, o, E.opPos(o) + s * d), id: newId() }; if (!E.checkOpening(w, n, w.ops, model.rules)) { sel = { op: n.id }; return set({ ...model, ops: [...model.ops, n] }); } }
    flash('In dieser Wand ist kein Platz mehr');
  }
  $('panel').addEventListener('click', e => { const a = e.target.dataset.do; if (a === 'opt') optimize(); if (a === 'side' || a === 'hinge') flip(a); if (a === 'nocut') set({ ...model, rules: { ...model.rules, cut: 0 } }); if (a === 'stock') set({ ...model, rules: { ...model.rules, stock: [...new Set([...model.rules.stock, +e.target.dataset.len])].sort((p, q) => p - q) } }); if (a === 'del') del(); if (a === 'copy') copyOp(); if (a === 'wallplan') setView('wand'); });

  /* ---------- Rahmen ---------- */
  function draw() {
    document.querySelectorAll('#views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view));
    for (const v of ['bau', 'plan', 'drei', 'wand', 'mat']) $('v-' + v).classList.toggle('on', v === view);
    $('tools').hidden = !DRAWN.includes(view);
    document.querySelectorAll('#tools button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === tool));
    $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
    if (document.activeElement !== $('name')) $('name').value = model.name;
    panel(); toolHint();
    if (view === 'bau') drawBau(); if (view === 'plan') drawPlan(); if (view === 'drei') draw3(); if (view === 'wand') drawWalls(); if (view === 'mat') drawMat();
    const op = k => model.ops.filter(o => o.kind === k).length;
    $('status').innerHTML = `${fussnote()}<span><b>${num(D.q.living, 1)} m²</b> Raumfläche</span><span><b>${D.walls.length}</b> Wände</span><span><b>${op('window')}</b> Fenster</span><span><b>${op("door")}</b> ${op("door") === 1 ? "Tür" : "Türen"}</span><span><b>${num(D.pieces.length)}</b> Hölzer</span><span><b>${num(D.buy.net / 1000, 1)} m</b> Holz</span><label>Raster <select id="snap">${[10, 50, 100, 250, 500].map(v => `<option ${v === snap ? 'selected' : ''}>${v}</option>`).join('')}</select> mm</label>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.view) setView(d.view); if (d.tool) setTool(d.tool); if (d.csv) csv(d.csv); if (d.wall) { wallKey = d.wall; drawWalls(); }
  });
  $('status').addEventListener('change', e => { if (e.target.id === 'snap') snap = +e.target.value; });
  $('undo').onclick = () => travel(undo, redo); $('redo').onclick = () => travel(redo, undo);
  $('name').addEventListener('change', e => set({ ...model, name: e.target.value.trim() || 'Ohne Namen' }));
  $('new').onclick = () => {
    if (altText !== null) { setView('bau'); return flash('Sichere zuerst den alten Stand oder drück „Gelesen“, sonst ist er verloren'); }
    sel = picked = null; View3D.reframe(); set(E.blank(model.rules), true, []); setView('plan'); fit(); setTool('room');
  };
  $('save').onclick = () => download(fname('.json'), JSON.stringify(model, null, 1), 'application/json');
  $('open').onclick = () => $('file').click();
  $('file').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const g = lies(await f.text()), w = [...g.w, ...g.fremd]; sel = picked = null; View3D.reframe(); set(g.m, true, w); if (w.length) flash(wegText(w)); if (view === 'plan') { fit(); drawPlan(); } } catch (err) { flash(`Datei nicht geöffnet: ${grund(err)}. Dein bisheriger Stand bleibt offen`); } });
  $('print').onclick = () => window.print();
  addEventListener('beforeprint', buildPrint);
  addEventListener('keydown', e => {
    if ($('warndlg').open) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox') return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) { if (k === 'z') { e.preventDefault(); e.shiftKey ? travel(redo, undo) : travel(undo, redo); } if (k === 'y') { e.preventDefault(); travel(redo, undo); } if (k === 's') { e.preventDefault(); $('save').click(); } return; }
    if (!DRAWN.includes(view)) return;
    if (k === 'escape') { if (draft || meas) { draft = meas = null; draw(); } else { sel = picked = null; setTool('sel'); } }
    if (k === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); flip(e.shiftKey ? 'hinge' : 'side'); }
    if (k === 'delete' || k === 'backspace') del();
    const t = TOOLS.find(q => q[2].toLowerCase() === k); if (t) setTool(t[0]);
  });
  new ResizeObserver(() => { if (view === 'plan' && svg.clientWidth) { if (!undo.length && !drag) fit(); drawPlan(); } }).observe(svg);

  // Statik-Hinweis: Leiste immer, großes Fenster beim ersten Start in diesem Browser
  const SEEN = 'staenderwerk.hinweis', dlg = $('warndlg'); $('warnmore').onclick = () => dlg.showModal();
  dlg.addEventListener('close', () => { try { localStorage.setItem(SEEN, '1'); } catch (e) { /* dann beim nächsten Mal wieder */ } });
  dlg.addEventListener('cancel', e => e.preventDefault());
  let seen = false; try { seen = !!localStorage.getItem(SEEN); } catch (e) { /* Hinweis zeigen */ }
  if (!seen) dlg.showModal();

  function beginn() {   // Gespeicherten Stand holen. Ist er unlesbar, bleibt eine Kopie im Browser, sonst überschriebe ihn die nächste Änderung
    let text = null, alt = []; try { text = localStorage.getItem(KEY); alt = JSON.parse(localStorage.getItem(KEY + '.weg')); } catch (e) { /* ohne Speicher oder ohne alte Meldung */ }
    alt = Array.isArray(alt) ? alt.filter(t => typeof t === 'string') : [];
    if (text) try { const { m, w, fremd } = lies(text); D = E.derive(m); model = m; let gelesen = [];   // unbekannte Baustoffe bleiben im Modell, deshalb nur melden, was noch nicht gelesen ist
      try { const g = JSON.parse(localStorage.getItem(KEY + '.gelesen')); if (Array.isArray(g)) gelesen = g; } catch (e) { /* dann noch einmal melden */ }
      merk([...new Set([...alt, ...w, ...fremd.filter(t => !gelesen.includes(t))])]); return; } catch (e) {
      let kopie = false; try { const da = localStorage.getItem(KEY + '.defekt'); if (da === null) localStorage.setItem(KEY + '.defekt', text); kopie = da === null || da === text; } catch (f) { /* kein Platz für die Kopie, die Meldung sagt es */ }
      if (!kopie) altText = text; merk([`Dein gespeicherter Stand ließ sich nicht öffnen (${grund(e)}), deshalb ist das Beispielhaus offen. ` + (kopie ? 'Eine Kopie bleibt im Browser, du kannst sie hier als Datei sichern' : 'Er ist die einzige Fassung: Sichere ihn als Datei, bevor du auf „Gelesen“ drückst. Bis dahin speichert das Tool nicht automatisch'), ...alt.filter(t => !istAlt(t))]);
    }
    model = E.example(); D = E.derive(model);
  }
  beginn(); draw(); if (weg.length) flash(wegText(weg));
})();
