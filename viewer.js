/* Esquadro · visualizador 3D (three.js) */
(function () {
  'use strict';
  var TEX_MM = 700;
  var texCache = {};
  var hasGL = false, renderer, scene, camera, controls, hemi, sun, ground, grid;
  var host, cotasEl, group = null, model = null, parts = {}, pickables = [], labels = [], dimGroup = null;
  var st = { explode: 0, open: 0, xray: false, cotas: true };
  var sel = {};
  var needs = true, tween = null, raf = 0, inkColor = '#15221d', edgeLight = false, size = { w: 1, h: 1 };
  var center = new THREE.Vector3(), radius = 1000, aspectCache = 1;
  var api = { onPick: null };

  function rng(seed) { var s = seed >>> 0 || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  function makeTexture(key, fin) {
    if (texCache[key]) return texCache[key];
    var c = document.createElement('canvas'); c.width = c.height = 512;
    var g = c.getContext('2d'), r = rng(key.length * 977 + key.charCodeAt(0));
    g.fillStyle = fin.cor; g.fillRect(0, 0, 512, 512);
    var i;
    if (fin.madeira) {
      for (i = 0; i < 170; i++) {
        var y = r() * 512, amp = 1 + r() * 6, ph = r() * 6.283, k = 1 + Math.floor(r() * 4), a = 0.04 + r() * 0.11;
        g.strokeStyle = r() < 0.58 ? 'rgba(52,26,8,' + a + ')' : 'rgba(255,236,205,' + (a * 0.8) + ')';
        g.lineWidth = 0.6 + r() * 2.4;
        g.beginPath();
        for (var x = 0; x <= 512; x += 8) {
          var yy = y + Math.sin(x * 6.283 * k / 512 + ph) * amp;
          if (x) g.lineTo(x, yy); else g.moveTo(x, yy);
        }
        g.stroke();
      }
      for (i = 0; i < 1400; i++) { g.fillStyle = 'rgba(40,20,5,' + (r() * 0.08) + ')'; g.fillRect(r() * 512, r() * 512, 2 + r() * 12, 1); }
    } else {
      for (i = 0; i < 6000; i++) { var v = r() < 0.5 ? 0 : 255; g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (r() * 0.04) + ')'; g.fillRect(r() * 512, r() * 512, 1.6, 1.6); }
    }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    texCache[key] = t;
    return t;
  }

  function lum(hex) {
    var n = parseInt(hex.slice(1), 16);
    return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  }

  function setUV(geo, p, off) {
    var pos = geo.attributes.position, nor = geo.attributes.normal;
    var uv = new Float32Array(pos.count * 2), la = p.lAxis;
    for (var i = 0; i < pos.count; i++) {
      var ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
      var na = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
      var o = [0, 1, 2].filter(function (a) { return a !== na; });
      var ua, va;
      if (o.indexOf(la) >= 0) { ua = la; va = o[0] === la ? o[1] : o[0]; } else { ua = o[0]; va = o[1]; }
      var v = [pos.getX(i) + off[0], pos.getY(i) + off[1], pos.getZ(i) + off[2]];
      uv[2 * i] = v[ua] / TEX_MM; uv[2 * i + 1] = v[va] / TEX_MM;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }

  function partGeometry(p, c) {
    var ex = p.ext, geo;
    if (p.shape && p.shape.tipo === 'recorte4') {
      var a = ex[0] / 2, b = ex[2] / 2, s = p.shape.s, sh = new THREE.Shape();
      sh.moveTo(-a + s, -b); sh.lineTo(a - s, -b); sh.lineTo(a - s, -b + s); sh.lineTo(a, -b + s); sh.lineTo(a, b - s);
      sh.lineTo(a - s, b - s); sh.lineTo(a - s, b); sh.lineTo(-a + s, b); sh.lineTo(-a + s, b - s); sh.lineTo(-a, b - s);
      sh.lineTo(-a, -b + s); sh.lineTo(-a + s, -b + s); sh.closePath();
      geo = new THREE.ExtrudeGeometry(sh, { depth: ex[1], bevelEnabled: false });
      geo.rotateX(-Math.PI / 2); geo.translate(0, -ex[1] / 2, 0);
    } else geo = new THREE.BoxGeometry(ex[0], ex[1], ex[2]);
    setUV(geo, p, c);
    return geo;
  }

  function cssVar(n, d) { var v = getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return v || d; }

  function theme() {
    if (!hasGL) return;
    inkColor = cssVar('--ink', '#15221d');
    if (grid) {
      scene.remove(grid); grid.geometry.dispose(); grid.material.dispose();
    }
    grid = new THREE.GridHelper(8000, 80, new THREE.Color(cssVar('--line-2', '#b9c2b8')), new THREE.Color(cssVar('--line', '#d3d9d1')));
    grid.position.y = -0.5;
    grid.material.transparent = true; grid.material.opacity = 0.7;
    scene.add(grid);
    if (dimGroup) buildDims();
    needs = true;
  }

  function init(h, cEl) {
    host = h; cotasEl = cEl;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      if (!renderer.getContext()) return false;
    } catch (e) { return false; }
    hasGL = true;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);
    host.insertBefore(renderer.domElement, host.firstChild);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, 1, 20, 40000);
    camera.position.set(1800, 1200, 2400);
    hemi = new THREE.HemisphereLight(0xffffff, 0xb4bcc4, 0.95); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xffffff, 0.85);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 1.2;
    scene.add(sun); scene.add(sun.target);
    var fill = new THREE.DirectionalLight(0xffffff, 0.25); fill.position.set(-2000, 800, -1500); scene.add(fill);
    ground = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000), new THREE.ShadowMaterial({ opacity: 0.2 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.12; controls.screenSpacePanning = true;
    controls.maxPolarAngle = Math.PI * 0.5 + 0.02;
    controls.addEventListener('change', function () { needs = true; });
    theme();

    var down = null;
    renderer.domElement.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY, t: Date.now() }; });
    renderer.domElement.addEventListener('pointerup', function (e) {
      if (!down) return;
      var moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = Date.now() - down.t;
      down = null;
      if (moved < 6 && dt < 600) pick(e);
    });
    if (window.ResizeObserver) new ResizeObserver(resize).observe(host); else window.addEventListener('resize', resize);
    try {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener.bind(mq))(theme);
      new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    } catch (e) { /* tema fixo */ }
    resize();
    loop();
    return true;
  }

  function resize() {
    if (!hasGL) return;
    var w = host.clientWidth, h = host.clientHeight;
    if (w < 2 || h < 2) return;
    size = { w: w, h: h };
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    needs = true;
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!host.clientWidth) return;
    if (size.w !== host.clientWidth || size.h !== host.clientHeight) resize();
    if (tween) {
      var t = Math.min(1, (performance.now() - tween.t0) / tween.dur), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      camera.position.lerpVectors(tween.p0, tween.p1, e);
      controls.target.lerpVectors(tween.c0, tween.c1, e);
      if (t >= 1) tween = null;
      needs = true;
    }
    if (controls.update()) needs = true;
    if (needs) { needs = false; render(); }
  }

  function render() {
    renderer.render(scene, camera);
    var show = st.cotas && st.explode < 0.02;
    for (var i = 0; i < labels.length; i++) {
      var l = labels[i];
      if (!show) { l.el.style.display = 'none'; continue; }
      var v = l.pos.clone().project(camera);
      if (v.z > 1) { l.el.style.display = 'none'; continue; }
      l.el.style.display = '';
      l.el.style.left = ((v.x * 0.5 + 0.5) * size.w).toFixed(1) + 'px';
      l.el.style.top = ((-v.y * 0.5 + 0.5) * size.h).toFixed(1) + 'px';
    }
  }

  function dispose(obj) {
    obj.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { m.dispose(); }); }
    });
  }

  function setModel(m) {
    model = m;
    if (!hasGL) return;
    if (group) { scene.remove(group); dispose(group); }
    group = new THREE.Group(); scene.add(group);
    parts = {}; pickables = [];
    var fin = Engine.ACABAMENTOS[m.params.acabamento];
    var tex = makeTexture(m.params.acabamento, fin);
    edgeLight = lum(fin.cor) < 0.3;
    var b = m.bounds;
    var C = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
    var metal = new THREE.MeshStandardMaterial({ color: 0xb4bac0, metalness: 0.7, roughness: 0.3 });
    m.parts.forEach(function (p) {
      var c = [(p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2];
      var geo = partGeometry(p, c);
      var mat = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.78, metalness: 0, emissive: 0x000000 });
      var mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      var em = new THREE.LineBasicMaterial({ color: edgeLight ? 0xffffff : 0x1a1a1a, transparent: true, opacity: edgeLight ? 0.3 : 0.5 });
      var edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), em);
      mesh.add(edges);
      var pivot = p.anim && p.anim.tipo === 'porta' ? p.anim.pivot : c;
      var node = new THREE.Group();
      node.position.set(pivot[0], pivot[1], pivot[2]);
      mesh.position.set(c[0] - pivot[0], c[1] - pivot[1], c[2] - pivot[2]);
      mesh.userData.pid = p.id;
      node.add(mesh); group.add(node); pickables.push(mesh);
      var f = p.grupo === 'frente' ? b.D * 0.3 : 0;
      parts[p.id] = {
        p: p, node: node, mesh: mesh, mat: mat, em: em, base: pivot,
        off: [(c[0] - C[0]) * 0.75, (c[1] - C[1]) * 1.0, (c[2] - C[2]) * 0.9 + f],
        anim: p.anim
      };
    });
    (m.deco || []).forEach(function (d) {
      var q = parts[d.pid]; if (!q) return;
      var g = new THREE.Group();
      var rot = d.orient === 'h' ? Math.PI / 2 : 0;
      if (d.tipo === 'barra') {
        var bar = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, d.len, 14), metal); bar.position.z = 24; bar.rotation.z = rot; g.add(bar);
        [-64, 64].forEach(function (o) {
          var post = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 24, 10), metal);
          post.rotation.x = Math.PI / 2; post.position.z = 12;
          if (d.orient === 'h') post.position.x = o; else post.position.y = o;
          g.add(post);
        });
      } else {
        var kn = new THREE.Mesh(new THREE.CylinderGeometry(13, 15, 24, 20), metal); kn.rotation.x = Math.PI / 2; kn.position.z = 12; g.add(kn);
      }
      g.position.set(d.pos[0] - q.base[0], d.pos[1] - q.base[1], d.pos[2] - q.base[2]);
      g.traverse(function (o) { if (o.isMesh) { o.userData.pid = d.pid; o.castShadow = true; pickables.push(o); } });
      q.node.add(g);
    });
    var dx = b.W, dy = b.H, dz = b.D;
    center.set(C[0], C[1], C[2]);
    radius = 0.5 * Math.sqrt(dx * dx + dy * dy + dz * dz);
    var R = radius;
    sun.position.set(C[0] + R * 1.1, C[1] + R * 2.2, C[2] + R * 1.6);
    sun.target.position.set(C[0], 0, C[2]);
    var sc = sun.shadow.camera; sc.left = -R * 1.7; sc.right = R * 1.7; sc.top = R * 1.7; sc.bottom = -R * 1.7; sc.near = R * 0.2; sc.far = R * 6; sc.updateProjectionMatrix();
    sel = {};
    buildDims();
    apply();
    updateSel();
  }

  function buildDims() {
    if (!hasGL) return;
    if (dimGroup) { scene.remove(dimGroup); dispose(dimGroup); dimGroup = null; }
    labels.forEach(function (l) { l.el.remove(); }); labels = [];
    if (!model) return;
    var b = model.bounds, off = Math.max(b.W, b.H, b.D) * 0.07, tk = off * 0.35;
    dimGroup = new THREE.Group();
    var mat = new THREE.LineBasicMaterial({ color: new THREE.Color(inkColor) });
    function line(a, c) {
      var g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(c[0], c[1], c[2])]);
      dimGroup.add(new THREE.Line(g, mat));
    }
    function dim(a, c, tick, txt) {
      line(a, c);
      line([a[0] - tick[0], a[1] - tick[1], a[2] - tick[2]], [a[0] + tick[0], a[1] + tick[1], a[2] + tick[2]]);
      line([c[0] - tick[0], c[1] - tick[1], c[2] - tick[2]], [c[0] + tick[0], c[1] + tick[1], c[2] + tick[2]]);
      var el = document.createElement('div'); el.className = 'cota'; el.textContent = txt; cotasEl.appendChild(el);
      labels.push({ el: el, pos: new THREE.Vector3((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2) });
    }
    var zf = b.max[2] + off, xr = b.max[0] + off;
    dim([b.min[0], 0, zf], [b.max[0], 0, zf], [0, 0, tk], String(Math.round(b.W)));
    dim([xr, 0, b.max[2]], [xr, b.H, b.max[2]], [tk, 0, 0], String(Math.round(b.H)));
    dim([xr, 0, b.min[2]], [xr, 0, b.max[2]], [tk, 0, 0], String(Math.round(b.D)));
    scene.add(dimGroup);
    needs = true;
  }

  function apply() {
    var e = st.explode, o = st.open;
    for (var id in parts) {
      var q = parts[id], n = q.node;
      n.position.set(q.base[0] + q.off[0] * e, q.base[1] + q.off[1] * e, q.base[2] + q.off[2] * e);
      n.rotation.set(0, 0, 0);
      if (q.anim) {
        if (q.anim.tipo === 'porta') n.rotation.y = (q.anim.lado === 'esq' ? -1 : 1) * o * (104 * Math.PI / 180);
        else if (q.anim.tipo === 'gaveta') n.position.z += q.anim.curso * o;
      }
    }
    if (dimGroup) dimGroup.visible = st.cotas && e < 0.02;
    needs = true;
  }

  function updateSel() {
    var any = Object.keys(sel).length > 0;
    for (var id in parts) {
      var q = parts[id], on = !!sel[id];
      q.mat.emissive.set(on ? 0xf1c232 : 0x000000);
      q.mat.emissiveIntensity = on ? 0.32 : 0;
      q.mat.transparent = st.xray && !on;
      q.mat.opacity = st.xray && !on ? 0.2 : 1;
      q.mat.depthWrite = !(st.xray && !on);
      q.mat.needsUpdate = true;
      q.em.color.set(on ? 0xf1c232 : (edgeLight ? 0xffffff : 0x1a1a1a));
      q.em.opacity = on ? 1 : st.xray ? 0.85 : (edgeLight ? 0.3 : 0.5);
      q.mesh.renderOrder = st.xray && !on ? 0 : 1;
    }
    needs = true;
    return any;
  }

  function pick(e) {
    var r = renderer.domElement.getBoundingClientRect();
    var ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    var rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera);
    var hits = rc.intersectObjects(pickables, false);
    var pid = null;
    for (var i = 0; i < hits.length; i++) {
      var q = parts[hits[i].object.userData.pid];
      if (!q) continue;
      if (st.xray && q.mat.transparent && hits.length > 1 && i < hits.length - 1) continue;
      pid = hits[i].object.userData.pid; break;
    }
    if (api.onPick) api.onPick(pid);
  }

  function corners() {
    var b = model.bounds, off = Math.max(b.W, b.H, b.D) * 0.12, pts = [];
    for (var x = 0; x < 2; x++) for (var y = 0; y < 2; y++) for (var z = 0; z < 2; z++) {
      pts.push(new THREE.Vector3(x ? b.max[0] + off : b.min[0], y ? b.max[1] : 0, z ? b.max[2] + off : b.min[2]));
    }
    return pts;
  }

  function fit(kind) {
    var dir = { persp: [0.78, 0.5, 1.0], front: [0, 0.0001, 1], side: [1, 0.0001, 0], top: [0.0001, 1, 0.0001] }[kind] || [0.78, 0.5, 1];
    var v = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
    var T0 = center.clone(); if (kind === 'persp') T0.y = center.y * 0.92;
    var pts = corners(), d = radius * 3, t = Math.tan(camera.fov * Math.PI / 360);
    var limX = 0.88, limY = 0.62, saved = camera.position.clone(), savedQ = camera.quaternion.clone();
    for (var it = 0; it < 16; it++) {
      camera.position.copy(T0).addScaledVector(v, d);
      camera.up.set(0, kind === 'top' ? 0 : 1, kind === 'top' ? -1 : 0);
      camera.lookAt(T0); camera.updateMatrixWorld(true);
      var mx = 0, my = 0;
      for (var i = 0; i < pts.length; i++) { var q = pts[i].clone().project(camera); mx = Math.max(mx, Math.abs(q.x)); my = Math.max(my, Math.abs(q.y)); }
      var k = Math.max(mx / limX, my / limY);
      if (Math.abs(k - 1) < 0.01) break;
      d *= k;
    }
    var up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    var tgt = T0.clone().addScaledVector(up, -0.11 * d * t);
    camera.position.copy(saved); camera.quaternion.copy(savedQ); camera.up.set(0, 1, 0);
    return { d: d, v: v, tgt: tgt };
  }

  function view(kind, instant) {
    if (!hasGL || !model) return;
    var f = fit(kind);
    var p1 = f.tgt.clone().add(f.v.clone().multiplyScalar(f.d));
    controls.minDistance = radius * 0.4; controls.maxDistance = radius * 9;
    camera.near = Math.max(10, f.d / 80); camera.far = f.d * 30; camera.updateProjectionMatrix();
    if (instant) { camera.position.copy(p1); controls.target.copy(f.tgt); camera.up.set(0, 1, 0); controls.update(); needs = true; return; }
    tween = { p0: camera.position.clone(), p1: p1, c0: controls.target.clone(), c1: f.tgt, t0: performance.now(), dur: 420 };
  }

  api.init = init;
  api.hasGL = function () { return hasGL; };
  api.setModel = setModel;
  api.resize = resize;
  api.view = view;
  api.frame = function () { view('persp', true); };
  api.set = function (k, v) {
    st[k] = v;
    if (k === 'explode' || k === 'open') apply();
    if (k === 'xray') updateSel();
    if (k === 'cotas' && dimGroup) dimGroup.visible = v && st.explode < 0.02;
    needs = true;
  };
  api.select = function (ids) {
    sel = {};
    (ids || []).forEach(function (id) { sel[id] = true; });
    updateSel();
  };
  api.theme = theme;
  api.snapshot = function () { render(); return renderer.domElement.toDataURL('image/png'); };
  api.stop = function () { cancelAnimationFrame(raf); };
  window.Viewer = api;
})();
