/* Esquadro · motor paramétrico de móveis em MDF
   Gera peças, lista de corte, furação, ferragens e plano de corte.
   Eixos: x = largura, y = altura, z = profundidade (frente = +z). Unidade: mm. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var EPS = 0.6;
  var GAP = 3;
  var rd = Math.round;

  var ACABAMENTOS = {
    cru:      { nome: 'MDF cru',        cor: '#c39b6c', madeira: false },
    branco:   { nome: 'Branco TX',      cor: '#f0efea', madeira: false },
    carvalho: { nome: 'Carvalho',       cor: '#c8945a', madeira: true },
    nogueira: { nome: 'Nogueira',       cor: '#6e4934', madeira: true },
    preto:    { nome: 'Preto',          cor: '#2a2c2f', madeira: false },
    cinza:    { nome: 'Cinza',          cor: '#8e959b', madeira: false },
    verde:    { nome: 'Verde sálvia',   cor: '#7f967c', madeira: false },
    azul:     { nome: 'Azul petróleo',  cor: '#2f5560', madeira: false }
  };

  var DIR = { '0+': 'direita', '0-': 'esquerda', '1+': 'topo', '1-': 'base', '2+': 'frente', '2-': 'trás' };
  function dirNome(ax, sg) { return DIR[ax + (sg > 0 ? '+' : '-')]; }

  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function clamp(v, a, b, d) { v = num(v, d); return v < a ? a : v > b ? b : v; }
  function pick(v, opts, d) {
    v = Number(v);
    if (!isFinite(v)) return d;
    var best = opts[0];
    for (var i = 0; i < opts.length; i++) if (Math.abs(opts[i] - v) < Math.abs(best - v)) best = opts[i];
    return best;
  }
  function bool(v, d) { return v === undefined || v === null ? d : (v === true || v === 'true' || v === 1); }

  /* ---------- parâmetros ---------- */
  function normalize(raw) {
    raw = raw || {};
    var fam = raw.familia === 'mesa' ? 'mesa' : 'armario';
    var T = pick(raw.T, [15, 18, 25], 18);
    var q = {
      familia: fam,
      nome: String(raw.nome || (fam === 'mesa' ? 'Mesa' : 'Armário')).replace(/[<>&"]/g, '').slice(0, 60),
      W: rd(clamp(raw.W, fam === 'mesa' ? 300 : 250, 3000, fam === 'mesa' ? 1200 : 1000)),
      D: rd(clamp(raw.D, fam === 'mesa' ? 250 : 200, 1000, fam === 'mesa' ? 600 : 400)),
      H: rd(clamp(raw.H, 200, 2400, fam === 'mesa' ? 750 : 800)),
      T: T,
      Tt: pick(raw.Tt, [15, 18, 25], fam === 'mesa' ? 25 : T),
      acabamento: ACABAMENTOS[raw.acabamento] ? raw.acabamento : 'branco',
      puxador: ['nenhum', 'barra', 'botao', 'cava'].indexOf(raw.puxador) >= 0 ? raw.puxador : 'barra'
    };
    if (fam === 'mesa') {
      q.pernas = raw.pernas === 'paineis' ? 'paineis' : 'pes';
      q.peCamadas = rd(clamp(raw.peCamadas, 2, 3, 2));
      q.saia = rd(clamp(raw.saia, 40, 220, 80));
      q.balanco = rd(clamp(raw.balanco, 0, 150, 30));
      q.balanco = Math.min(q.balanco, Math.floor(q.D / 4), Math.floor(q.W / 6));
      var sLeg = q.peCamadas * q.T;
      if (q.D - 2 * q.balanco - 2 * sLeg < 60 || q.W - 2 * q.balanco - 2 * sLeg < 60) q.peCamadas = 2;
      sLeg = q.peCamadas * q.T;
      if (q.D - 2 * q.balanco - 2 * sLeg < 60) q.balanco = 0;
      q.prateleiraInf = bool(raw.prateleiraInf, false);
      var maxSh = q.H - q.Tt - q.saia - q.T - 60;
      q.alturaPrateleira = rd(clamp(raw.alturaPrateleira, 90, Math.max(90, maxSh), Math.round(q.H * 0.25)));
    } else {
      q.base = ['rodape', 'pes', 'nenhuma'].indexOf(raw.base) >= 0 ? raw.base : 'rodape';
      var dbase = q.base === 'pes' ? 120 : 70;
      var maxP = Math.min(q.base === 'pes' ? 300 : 200, q.H - q.Tt - q.T - 120);
      if (q.base !== 'nenhuma' && maxP < (q.base === 'pes' ? 80 : 40)) q.base = 'nenhuma';
      q.alturaBase = q.base === 'nenhuma' ? 0 : rd(clamp(raw.alturaBase, q.base === 'pes' ? 80 : 40, maxP, Math.min(dbase, maxP)));
      q.balanco = rd(clamp(raw.balanco, 0, Math.min(60, Math.floor(q.D / 6)), 0));
      q.alturaGaveta = rd(clamp(raw.alturaGaveta, 100, 300, 160));
      q.prateleirasFixas = bool(raw.prateleirasFixas, false);
      var cols = Array.isArray(raw.colunas) && raw.colunas.length ? raw.colunas : [{ resto: 'portas', prateleiras: 1 }];
      var maxCols = Math.max(1, Math.min(6, Math.floor((q.W - 2 * q.balanco - q.T) / (150 + q.T))));
      var semGaveta = q.D - 2 * q.balanco - q.T - 50 < 150;
      q.colunas = cols.slice(0, maxCols).map(function (c) {
        c = c || {};
        var g = semGaveta ? 0 : rd(clamp(c.gavetas, 0, 6, 0));
        var resto = ['portas', 'aberto', 'nenhum'].indexOf(c.resto) >= 0 ? c.resto : (g > 0 ? 'nenhum' : 'aberto');
        if (g === 0 && resto === 'nenhum') resto = 'aberto';
        return {
          peso: Math.round(clamp(c.peso, 0.4, 3, 1) * 100) / 100,
          gavetas: g,
          resto: resto,
          prateleiras: resto === 'portas' || resto === 'aberto' ? rd(clamp(c.prateleiras, 0, 8, 0)) : 0
        };
      });
    }
    return q;
  }

  /* ---------- peças ---------- */
  function makePart(id, rotulo, tipo, grupo, min, max, opt) {
    opt = opt || {};
    var ext = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    var t = opt.tAxis != null ? opt.tAxis : ext.indexOf(Math.min(ext[0], ext[1], ext[2]));
    var oth = [0, 1, 2].filter(function (a) { return a !== t; }).sort(function (a, b) { return ext[b] - ext[a] || a - b; });
    var part = {
      id: id, rotulo: rotulo, tipo: tipo, grupo: grupo,
      min: min.slice(), max: max.slice(), ext: ext,
      tAxis: t, lAxis: oth[0], wAxis: oth[1],
      L: ext[oth[0]], W: ext[oth[1]], T: ext[t],
      qtdCorte: 1, shape: null, movel: false, solido: false, anim: null, nota: '', veio: true,
      fita: { L: [false, false], W: [false, false] }
    };
    for (var k in opt) part[k] = opt[k];
    if (opt.corte) { part.L = opt.corte.L; part.W = opt.corte.W; part.T = opt.corte.T; part.qtdCorte = opt.corte.qtd; }
    return part;
  }

  function Builder(p) {
    this.p = p; this.parts = []; this.holes = []; this.deco = []; this.n = 0; this.gav = 0;
    this.hw = { dobradicas: 0, corredicas: {}, puxadores: 0, pinos: 0, cavilhas: 0 };
    this.notas = [];
  }
  Builder.prototype.add = function (rotulo, tipo, grupo, min, max, opt) {
    var part = makePart('p' + (++this.n), rotulo, tipo, grupo, min, max, opt);
    this.parts.push(part);
    return part;
  };
  Builder.prototype.hole = function (part, ax, sg, pos, dia, prof, tipo) {
    this.holes.push({ pid: part.id, ax: ax, sg: sg, pos: pos, dia: dia, prof: prof, tipo: tipo });
  };

  /* ---------- armário ---------- */
  function distribuir(total, pesos, minimo) {
    var n = pesos.length, fixo = [], w = [], i, rodar = true;
    for (i = 0; i < n; i++) fixo.push(false);
    while (rodar) {
      rodar = false;
      var livre = total, soma = 0;
      for (i = 0; i < n; i++) { if (fixo[i]) livre -= minimo; else soma += pesos[i]; }
      for (i = 0; i < n; i++) {
        if (fixo[i]) { w[i] = minimo; continue; }
        w[i] = livre * pesos[i] / soma;
        if (w[i] < minimo) { fixo[i] = true; rodar = true; }
      }
    }
    var acc = 0;
    for (i = 0; i < n - 1; i++) { w[i] = rd(w[i]); acc += w[i]; }
    w[n - 1] = total - acc;
    var simetrico = n >= 3;
    for (i = 0; i < n; i++) if (Math.abs(pesos[i] - pesos[n - 1 - i]) > 1e-9) simetrico = false;
    if (simetrico && w[n - 1] !== w[0]) {
      var dif = w[n - 1] - w[0], mid = Math.floor(n / 2);
      w[n - 1] = w[0]; w[mid] += dif;
    }
    return w;
  }

  function slideLen(avail) {
    var r = Math.floor(avail / 50) * 50;
    return Math.max(150, Math.min(550, r));
  }

  function buildArmario(p, B) {
    var W = p.W, D = p.D, H = p.H, T = p.T, Tt = p.Tt, Tf = T, bal = p.balanco;
    var Wc = W - 2 * bal, xL = -Wc / 2, xR = Wc / 2;
    var zb = -D / 2 + bal;
    var cols = p.colunas, nb = cols.length;
    var hasFronts = cols.some(function (c) { return c.gavetas > 0 || c.resto === 'portas'; });
    var zFrontOuter = D / 2 - bal;
    var zf = zFrontOuter - (hasFronts ? Tf : 0);
    var Dc = zf - zb;
    var P = p.base === 'nenhuma' ? 0 : p.alturaBase;
    var ySide0 = p.base === 'pes' ? P : 0;
    var yTop = H - Tt;
    var y0 = P + T, y1 = yTop;

    B.add('Tampo', 'Tampo', 'tampo', [-W / 2, yTop, -D / 2], [W / 2, H, D / 2], { tAxis: 1 });
    var lat1 = B.add('Lateral esquerda', 'Lateral', 'lateral', [xL, ySide0, zb], [xL + T, yTop, zf], { tAxis: 0 });
    var lat2 = B.add('Lateral direita', 'Lateral', 'lateral', [xR - T, ySide0, zb], [xR, yTop, zf], { tAxis: 0 });
    B.add('Base', 'Base', 'base', [xL + T, P, zb], [xR - T, P + T, zf], { tAxis: 1 });

    if (p.base === 'rodape' && P >= 40) {
      B.add('Rodapé frontal', 'Rodapé', 'rodape', [xL + T, 0, zf - 40 - T], [xR - T, P, zf - 40], { tAxis: 2 });
      B.add('Rodapé traseiro', 'Rodapé', 'rodape', [xL + T, 0, zb], [xR - T, P, zb + T], { tAxis: 2 });
    }
    if (p.base === 'pes') {
      var s = 2 * T, n = 0;
      [[xL + 20, zb + 30], [xR - 20 - s, zb + 30], [xL + 20, zf - 30 - s], [xR - 20 - s, zf - 30 - s]].forEach(function (c) {
        n++;
        B.add('Pé ' + n, 'Pé', 'pe', [c[0], 0, c[1]], [c[0] + s, P, c[1] + s],
          { tAxis: 0, solido: true, corte: { L: P, W: s, T: T, qtd: 2 }, nota: 'colar 2 peças' });
      });
      B.notas.push('Pés: cada pé é feito colando 2 tiras de ' + T + ' mm (' + s + ' × ' + s + ' mm no final).');
    }

    // fundo 6 mm em rasgo (8 mm de profundidade)
    B.add('Fundo', 'Fundo', 'fundo', [xL + T - 8, y0 - 8, zb + 15], [xR - T + 8, y1 + 8, zb + 21], { tAxis: 2, corte: null, veio: false });
    B.notas.push('Fundo de 6 mm entra em rasgo de 6,5 mm × 8 mm, a 15 mm da borda traseira, nas laterais, divisórias, base e tampo.');

    // colunas
    var Wi = Wc - 2 * T, avail = Wi - (nb - 1) * T;
    var bw = distribuir(avail, cols.map(function (c) { return c.peso; }), 150), i;
    B.baias = bw.slice();
    var bays = [], x = xL + T, divs = [];
    for (i = 0; i < nb; i++) {
      bays.push({ xl: x, xr: x + bw[i], w: bw[i] });
      x += bw[i];
      if (i < nb - 1) {
        divs.push(B.add('Divisória ' + (i + 1), 'Divisória', 'divisoria', [x, y0, zb], [x + T, y1, zf], { tAxis: 0 }));
        x += T;
      }
    }

    var shelfDepth = Dc - 22;
    var fy0 = P, fy1 = yTop;
    var Hr = fy1 - fy0;
    cols.forEach(function (c) {
      if (c.gavetas <= 0) return;
      if (c.resto !== 'nenhum') {
        var mx = Math.floor((Hr - 160) / 90);
        if (mx >= 1) c.gavetas = Math.min(c.gavetas, mx);
        else { c.resto = 'nenhum'; c.gavetas = Math.max(1, Math.min(c.gavetas, Math.floor(Hr / 90))); }
      } else c.gavetas = Math.max(1, Math.min(c.gavetas, Math.floor(Hr / 90)));
    });

    for (i = 0; i < nb; i++) {
      var c = cols[i], bay = bays[i];
      var left = i === 0 ? lat1 : divs[i - 1];
      var right = i === nb - 1 ? lat2 : divs[i];
      var fx0 = i === 0 ? xL : bay.xl - T / 2;
      var fx1 = i === nb - 1 ? xR : bay.xr + T / 2;
      var tag = nb > 1 ? ' · coluna ' + (i + 1) : '';
      var yRem0 = y0, yRem1 = y1, yDz0 = fy1;

      // gavetas
      if (c.gavetas > 0) {
        var ng = c.gavetas;
        var unit = Math.floor(c.resto === 'nenhum' ? Hr / ng : Math.max(90, Math.min(p.alturaGaveta, (Hr - 160) / ng)));
        yDz0 = c.resto === 'nenhum' ? fy0 : fy1 - ng * unit;
        var Ls = slideLen(Dc - 50);
        for (var k = 0; k < ng; k++) {
          var yk1 = fy1 - k * unit, yk0 = yk1 - unit;
          var gid = 'g' + (++B.gav);
          var an = { tipo: 'gaveta', curso: Math.round(Ls * 0.7) };
          var fr = B.add('Frente de gaveta' + tag + ' · ' + (k + 1), 'Frente de gaveta', 'frente',
            [fx0 + GAP / 2, yk0 + GAP / 2, zf], [fx1 - GAP / 2, yk1 - GAP / 2, zf + Tf], { tAxis: 2, anim: an, gaveta: gid });
          if (p.puxador === 'barra' || p.puxador === 'botao') {
            B.hw.puxadores++;
            B.deco.push({ pid: fr.id, tipo: p.puxador, orient: 'h', len: 160, pos: [(fr.min[0] + fr.max[0]) / 2, (fr.min[1] + fr.max[1]) / 2, zf + Tf] });
          }
          var bBot = yk0 + Math.max(18, T + 4), bTop = yk1 - 28;
          var bH = Math.max(60, bTop - bBot);
          var bx0 = bay.xl + 13, bx1 = bay.xr - 13;
          var lbl = 'gaveta' + tag + ' · ' + (k + 1);
          B.add('Lateral de ' + lbl, 'Lateral de gaveta', 'gaveta', [bx0, bBot, zf - Ls], [bx0 + 15, bBot + bH, zf], { tAxis: 0, anim: an, gaveta: gid });
          B.add('Lateral de ' + lbl, 'Lateral de gaveta', 'gaveta', [bx1 - 15, bBot, zf - Ls], [bx1, bBot + bH, zf], { tAxis: 0, anim: an, gaveta: gid });
          B.add('Frente interna de ' + lbl, 'Frente interna de gaveta', 'gaveta', [bx0 + 15, bBot, zf - 15], [bx1 - 15, bBot + bH, zf], { tAxis: 2, anim: an, gaveta: gid });
          B.add('Traseira de ' + lbl, 'Traseira de gaveta', 'gaveta', [bx0 + 15, bBot, zf - Ls], [bx1 - 15, bBot + bH - 12, zf - Ls + 15], { tAxis: 2, anim: an, gaveta: gid });
          B.add('Fundo de ' + lbl, 'Fundo de gaveta', 'gaveta', [bx0 + 9, bBot + 8, zf - Ls + 9], [bx1 - 9, bBot + 14, zf - 9], { tAxis: 1, anim: an, gaveta: gid, veio: false });
          var key = 'Corrediça telescópica 45 mm · ' + Ls + ' mm (par)';
          B.hw.corredicas[key] = (B.hw.corredicas[key] || 0) + 1;
        }
        if (c.resto !== 'nenhum') {
          B.add('Prateleira fixa sob gavetas' + tag, 'Prateleira fixa', 'prateleira', [bay.xl, yDz0 + 6 - T, zf - shelfDepth], [bay.xr, yDz0 + 6, zf], { tAxis: 1 });
          yRem1 = yDz0 + 6 - T;
        } else {
          yRem1 = y0;
        }
      }

      // portas
      if (c.resto === 'portas') {
        var dTop = c.gavetas > 0 ? yDz0 : fy1;
        var regW = fx1 - fx0;
        var nd = regW > 520 ? 2 : 1;
        var dw = rd((regW - GAP - (nd - 1) * GAP) / nd);
        var dy0 = fy0 + GAP / 2, dy1 = dTop - GAP / 2;
        var dh = dy1 - dy0;
        for (var d = 0; d < nd; d++) {
          var dx0 = fx0 + GAP / 2 + d * (dw + GAP);
          var lado = nd === 2 ? (d === 0 ? 'esq' : 'dir') : (nb === 1 ? 'esq' : i === 0 ? 'esq' : i === nb - 1 ? 'dir' : 'esq');
          var pivotX = lado === 'esq' ? dx0 : dx0 + dw;
          var door = B.add('Porta' + tag + (nd > 1 ? ' · ' + (d + 1) : ''), 'Porta', 'frente',
            [dx0, dy0, zf], [dx0 + dw, dy1, zf + Tf], { tAxis: 2, anim: { tipo: 'porta', lado: lado, pivot: [pivotX, (dy0 + dy1) / 2, zf + Tf] } });
          var nh = dh <= 900 ? 2 : dh <= 1500 ? 3 : dh <= 2000 ? 4 : 5;
          var inset = Math.min(100, dh / 4);
          var cx = lado === 'esq' ? dx0 + 22.5 : dx0 + dw - 22.5;
          for (var h = 0; h < nh; h++) {
            var hy = dy0 + inset + (dh - 2 * inset) * h / (nh - 1);
            B.hole(door, 2, -1, [cx, hy, zf], 35, 12.5, 'caneco');
          }
          B.hw.dobradicas += nh;
          if (p.puxador === 'barra' || p.puxador === 'botao') {
            B.hw.puxadores++;
            var hx = lado === 'esq' ? dx0 + dw - 35 : dx0 + 35;
            var hyc = dy1 - 100;
            if (dh > 1100) hyc = Math.max(dy0 + 100, Math.min((dy0 + dy1) / 2, 1050));
            else if (dh < 300) hyc = (dy0 + dy1) / 2;
            B.deco.push({ pid: door.id, tipo: p.puxador, orient: 'v', len: 160, pos: [hx, hyc, zf + Tf] });
          }
        }
      }

      // prateleiras
      var hI = yRem1 - yRem0;
      var nsh = Math.min(c.prateleiras, Math.max(0, Math.floor((hI - 100) / (T + 100))));
      if (nsh > 0 && (c.resto === 'portas' || c.resto === 'aberto')) {
        var prev = yRem0, levels = {}, shelves = 0;
        for (var j = 1; j <= nsh; j++) {
          var ideal = yRem0 + (hI - nsh * T) * j / (nsh + 1) + (j - 1) * T;
          var kk = Math.round((ideal - yRem0) / 32);
          var yb = yRem0 + 32 * Math.max(1, kk);
          if (yb < prev + T + 32 && j > 1) yb = prev + T + 32;
          if (yb + T > yRem1 - 32) continue;
          prev = yb;
          shelves++;
          var fixa = p.prateleirasFixas;
          var sh = B.add('Prateleira' + tag, 'Prateleira', 'prateleira',
            [bay.xl + (fixa ? 0 : 1), yb, zf - shelfDepth], [bay.xr - (fixa ? 0 : 1), yb + T, zf], { tAxis: 1, movel: !fixa });
          if (!fixa) {
            B.hw.pinos += 4;
            var k0 = Math.round((yb - yRem0) / 32);
            for (var dk = -2; dk <= 2; dk++) levels[k0 + dk] = true;
          }
        }
        if (!p.prateleirasFixas) {
          var zs = [zf - 37, zb + 58];
          Object.keys(levels).forEach(function (lv) {
            var yh = yRem0 + 32 * Number(lv) - 3;
            if (yh < yRem0 + 20 || yh > yRem1 - 20) return;
            zs.forEach(function (z) {
              B.hole(left, 0, 1, [bay.xl, yh, z], 5, Math.min(12, T - 3), 'pino');
              B.hole(right, 0, -1, [bay.xr, yh, z], 5, Math.min(12, T - 3), 'pino');
            });
          });
        }
      }
    }
    B.notas.push('Prateleiras móveis apoiadas em pinos Ø5 mm (sistema 32): furos a 37 mm da borda frontal e a 58 mm do fundo.');
    if (hasFronts) B.notas.push('Portas e frentes de gaveta sobrepostas, com folga de ' + GAP + ' mm entre elas.');
  }

  /* ---------- mesa ---------- */
  function buildMesa(p, B) {
    var W = p.W, D = p.D, H = p.H, T = p.T, Tt = p.Tt, ob = p.balanco, hs = p.saia;
    var yT = H - Tt;
    B.add('Tampo', 'Tampo', 'tampo', [-W / 2, yT, -D / 2], [W / 2, H, D / 2], { tAxis: 1 });
    var x0 = -W / 2 + ob, x1 = W / 2 - ob, z0 = -D / 2 + ob, z1 = D / 2 - ob;
    var yb = p.alturaPrateleira;

    if (p.pernas === 'pes') {
      var k = p.peCamadas, s = k * T, n = 0;
      [[x0, z0], [x1 - s, z0], [x0, z1 - s], [x1 - s, z1 - s]].forEach(function (c) {
        n++;
        B.add('Pé ' + n, 'Pé', 'pe', [c[0], 0, c[1]], [c[0] + s, yT, c[1] + s],
          { tAxis: 0, solido: true, corte: { L: yT, W: s, T: T, qtd: k }, nota: 'colar ' + k + ' peças' });
      });
      B.notas.push('Pés: cada pé é feito colando ' + k + ' tiras de ' + T + ' mm (' + s + ' × ' + s + ' mm no final).');
      B.add('Saia frontal', 'Saia', 'saia', [x0 + s, yT - hs, z1 - T], [x1 - s, yT, z1], { tAxis: 2 });
      B.add('Saia traseira', 'Saia', 'saia', [x0 + s, yT - hs, z0], [x1 - s, yT, z0 + T], { tAxis: 2 });
      B.add('Saia lateral esquerda', 'Saia lateral', 'saia', [x0, yT - hs, z0 + s], [x0 + T, yT, z1 - s], { tAxis: 0 });
      B.add('Saia lateral direita', 'Saia lateral', 'saia', [x1 - T, yT - hs, z0 + s], [x1, yT, z1 - s], { tAxis: 0 });
      if (p.prateleiraInf) {
        var rh = 50;
        B.add('Travessa inferior frontal', 'Travessa inferior', 'travessa', [x0 + s, yb - rh, z1 - T], [x1 - s, yb, z1], { tAxis: 2 });
        B.add('Travessa inferior traseira', 'Travessa inferior', 'travessa', [x0 + s, yb - rh, z0], [x1 - s, yb, z0 + T], { tAxis: 2 });
        B.add('Travessa inferior esquerda', 'Travessa inferior lateral', 'travessa', [x0, yb - rh, z0 + s], [x0 + T, yb, z1 - s], { tAxis: 0 });
        B.add('Travessa inferior direita', 'Travessa inferior lateral', 'travessa', [x1 - T, yb - rh, z0 + s], [x1, yb, z1 - s], { tAxis: 0 });
        B.add('Prateleira inferior', 'Prateleira inferior', 'prateleira', [x0, yb, z0], [x1, yb + T, z1],
          { tAxis: 1, shape: { tipo: 'recorte4', s: s }, nota: 'recortar 4 cantos ' + s + ' × ' + s });
        B.notas.push('Prateleira inferior com 4 recortes de ' + s + ' × ' + s + ' mm nos cantos para passar pelos pés; apoia nas travessas.');
      }
    } else {
      var hv = Math.max(hs, 60);
      B.add('Painel lateral esquerdo', 'Painel lateral', 'painel', [x0, 0, z0], [x0 + T, yT, z1], { tAxis: 0 });
      B.add('Painel lateral direito', 'Painel lateral', 'painel', [x1 - T, 0, z0], [x1, yT, z1], { tAxis: 0 });
      B.add('Travessa frontal', 'Travessa', 'travessa', [x0 + T, yT - hv, z1 - T], [x1 - T, yT, z1], { tAxis: 2 });
      B.add('Travessa traseira', 'Travessa', 'travessa', [x0 + T, yT - hv, z0], [x1 - T, yT, z0 + T], { tAxis: 2 });
      if (p.prateleiraInf) {
        B.add('Prateleira inferior', 'Prateleira inferior', 'prateleira', [x0 + T, yb, z0], [x1 - T, yb + T, z1], { tAxis: 1 });
      }
    }
    B.notas.push('Tampo com balanço de ' + ob + ' mm em relação à estrutura.');
  }

  /* ---------- acabamento do modelo ---------- */
  var FITA_GRUPOS = { lateral: 1, divisoria: 1, base: 1, tampo: 1, prateleira: 1, rodape: 1, frente: 1, saia: 1, travessa: 1, painel: 1 };
  var COBERTURA_IGNORA = { frente: 1, gaveta: 1, fundo: 1 };

  function coverage(P, ax, sg, parts) {
    var plane = sg > 0 ? P.max[ax] : P.min[ax];
    var o = [0, 1, 2].filter(function (a) { return a !== ax; });
    var area = P.ext[o[0]] * P.ext[o[1]], cov = 0;
    for (var i = 0; i < parts.length; i++) {
      var Q = parts[i];
      if (Q === P || COBERTURA_IGNORA[Q.grupo]) continue;
      var q = sg > 0 ? Q.min[ax] : Q.max[ax];
      if (Math.abs(q - plane) > EPS) continue;
      var a0 = Math.max(P.min[o[0]], Q.min[o[0]]), a1 = Math.min(P.max[o[0]], Q.max[o[0]]);
      var b0 = Math.max(P.min[o[1]], Q.min[o[1]]), b1 = Math.min(P.max[o[1]], Q.max[o[1]]);
      if (a1 - a0 > EPS && b1 - b0 > EPS) cov += (a1 - a0) * (b1 - b0);
    }
    return area > 0 ? cov / area : 0;
  }

  function autoFita(B) {
    var arm = B.p.familia === 'armario';
    B.parts.forEach(function (P) {
      if (!FITA_GRUPOS[P.grupo]) return;
      [[P.wAxis, -1, 'L', 0], [P.wAxis, 1, 'L', 1], [P.lAxis, -1, 'W', 0], [P.lAxis, 1, 'W', 1]].forEach(function (f) {
        var ax = f[0], sg = f[1];
        if (P.grupo === 'frente') { P.fita[f[2]][f[3]] = true; return; }
        if (arm && ax === 2 && sg === -1 && P.grupo !== 'tampo') return;
        if (ax === 1 && sg === -1 && P.min[1] < EPS) return;
        if (coverage(P, ax, sg, B.parts) >= 0.6) return;
        P.fita[f[2]][f[3]] = true;
      });
    });
  }

  var DOWEL_EXCL = { frente: 1, fundo: 1, gaveta: 1 };

  function autoDowels(B) {
    var parts = B.parts;
    for (var i = 0; i < parts.length; i++) {
      var A = parts[i];
      if (DOWEL_EXCL[A.grupo] || A.movel) continue;
      for (var j = 0; j < parts.length; j++) {
        var Bp = parts[j];
        if (i === j || DOWEL_EXCL[Bp.grupo] || Bp.movel) continue;
        for (var ax = 0; ax < 3; ax++) {
          for (var sg = 1; sg >= -1; sg -= 2) {
            var planeA = sg > 0 ? A.max[ax] : A.min[ax];
            var planeB = sg > 0 ? Bp.min[ax] : Bp.max[ax];
            if (Math.abs(planeA - planeB) > EPS) continue;
            if (!(A.tAxis === ax || (A.solido && ax !== 1))) continue;
            if (Bp.tAxis === ax) continue;
            var o = [0, 1, 2].filter(function (a) { return a !== ax; });
            var lo = [], hi = [];
            for (var m = 0; m < 2; m++) {
              lo[m] = Math.max(A.min[o[m]], Bp.min[o[m]]);
              hi[m] = Math.min(A.max[o[m]], Bp.max[o[m]]);
            }
            if (hi[0] - lo[0] < EPS || hi[1] - lo[1] < EPS) continue;
            var tB = Bp.tAxis, tIdx = o.indexOf(tB), spIdx = 1 - tIdx;
            if (tIdx < 0) continue;
            var span = o[spIdx];
            var thk = hi[tIdx] - lo[tIdx], len = hi[spIdx] - lo[spIdx];
            if (thk < 12 || len < 40) continue;
            var dB = Math.min(18, Bp.ext[ax] - 8);
            if (dB < 8) continue;
            var dA = Math.min(12, A.T - 3);
            var tc = (lo[tIdx] + hi[tIdx]) / 2;
            var ps = [];
            var leve = (A.grupo === 'tampo' && (Bp.grupo === 'saia' || Bp.grupo === 'travessa' || Bp.grupo === 'painel')) ||
              (A.grupo === 'prateleira' && Bp.grupo === 'travessa');
            var esp = leve ? 230 : 128;
            if (len < 70) ps = [lo[spIdx] + len / 2];
            else {
              var mg = len >= 150 ? (leve ? 50 : 37) : Math.max(20, len * 0.22);
              var cnt = len < 150 ? 2 : Math.max(2, Math.ceil((len - 2 * mg) / esp) + 1);
              for (var q = 0; q < cnt; q++) ps.push(lo[spIdx] + mg + (len - 2 * mg) * q / (cnt - 1));
            }
            for (var r = 0; r < ps.length; r++) {
              var pos = [0, 0, 0];
              pos[ax] = planeA; pos[tB] = tc; pos[span] = ps[r];
              B.hole(A, ax, sg, pos.slice(), 8, dA, 'cavilha');
              B.hole(Bp, ax, -sg, pos.slice(), 8, dB, 'cavilha');
              B.hw.cavilhas++;
            }
          }
        }
      }
    }
  }

  /* ---------- lista de corte ---------- */
  function sigFita(f) { return (f.L[0] ? 1 : 0) + '' + (f.L[1] ? 1 : 0) + (f.W[0] ? 1 : 0) + (f.W[1] ? 1 : 0); }

  function cutlist(B) {
    var map = {}, lines = [];
    B.parts.forEach(function (p) {
      var L = rd(p.L), W = rd(p.W), T = rd(p.T);
      var key = [p.tipo, L, W, T, sigFita(p.fita), p.nota || '', p.shape ? 's' : ''].join('|');
      var ln = map[key];
      if (!ln) {
        ln = map[key] = {
          tipo: p.tipo, grupo: p.grupo, L: L, W: W, T: T, qtd: 0, fita: { L: p.fita.L.slice(), W: p.fita.W.slice() },
          ids: [], nota: p.nota || '', veio: p.veio, shape: p.shape, ordem: lines.length
        };
        lines.push(ln);
      }
      ln.qtd += p.qtdCorte;
      ln.ids.push(p.id);
    });
    lines.sort(function (a, b) { return b.T - a.T || a.ordem - b.ordem; });
    var byId = {};
    lines.forEach(function (ln, i) { ln.num = i + 1; ln.ids.forEach(function (id) { byId[id] = ln.num; }); });
    B.parts.forEach(function (p) { p.num = byId[p.id]; });
    return lines;
  }

  function fitaLargura(T) { return T <= 18 ? 22 : 35; }

  function resumo(B, lines) {
    var fitas = {}, areaPorEsp = {}, pecas = 0;
    lines.forEach(function (ln) {
      var m = 0;
      m += (ln.fita.L[0] ? ln.L : 0) + (ln.fita.L[1] ? ln.L : 0) + (ln.fita.W[0] ? ln.W : 0) + (ln.fita.W[1] ? ln.W : 0);
      ln.fitaMm = m;
      if (m > 0) {
        var fw = fitaLargura(ln.T);
        fitas[fw] = (fitas[fw] || 0) + m * ln.qtd;
      }
      areaPorEsp[ln.T] = (areaPorEsp[ln.T] || 0) + ln.L * ln.W * ln.qtd;
      pecas += ln.qtd;
    });
    var ferr = [];
    ferr.push({ item: 'Cavilha de madeira 8 × 30 mm', qtd: B.hw.cavilhas, un: 'un' });
    if (B.hw.pinos) ferr.push({ item: 'Pino de prateleira Ø5 mm', qtd: B.hw.pinos, un: 'un' });
    if (B.hw.dobradicas) ferr.push({ item: 'Dobradiça caneco Ø35 mm com base', qtd: B.hw.dobradicas, un: 'un' });
    Object.keys(B.hw.corredicas).forEach(function (k) { ferr.push({ item: k, qtd: B.hw.corredicas[k], un: 'un' }); });
    if (B.hw.puxadores) ferr.push({ item: B.p.puxador === 'botao' ? 'Puxador botão' : 'Puxador barra 128 mm', qtd: B.hw.puxadores, un: 'un' });
    Object.keys(fitas).forEach(function (fw) {
      ferr.push({ item: 'Fita de borda ' + fw + ' mm (com 10% de perda)', qtd: Math.ceil(fitas[fw] * 1.1 / 100) / 10, un: 'm' });
    });
    return { fitas: fitas, areaPorEsp: areaPorEsp, pecas: pecas, ferragens: ferr };
  }

  /* ---------- construção ---------- */
  function build(params) {
    var p = normalize(params);
    var B = new Builder(p);
    if (p.familia === 'mesa') buildMesa(p, B); else buildArmario(p, B);
    // peças com corte nulo (fundo): usa dimensões geométricas
    B.parts.forEach(function (pt) { if (pt.corte === null) delete pt.corte; });
    autoFita(B);
    autoDowels(B);
    var lines = cutlist(B);
    var res = resumo(B, lines);
    var mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    B.parts.forEach(function (pt) {
      if (pt.grupo === 'fundo') return;
      for (var a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], pt.min[a]); mx[a] = Math.max(mx[a], pt.max[a]); }
    });
    var porPeca = {};
    B.holes.forEach(function (h) { (porPeca[h.pid] = porPeca[h.pid] || []).push(h); });
    return {
      params: p, parts: B.parts, holes: B.holes, furosPorPeca: porPeca, deco: B.deco, linhas: lines,
      ferragens: res.ferragens, fitas: res.fitas, areaPorEsp: res.areaPorEsp, totalPecas: res.pecas,
      baias: B.baias || [], notas: B.notas, bounds: { min: mn, max: mx, W: mx[0] - mn[0], H: mx[1] - mn[1], D: mx[2] - mn[2] },
      contagemFuros: contarFuros(B.holes)
    };
  }

  function contarFuros(holes) {
    var o = {};
    holes.forEach(function (h) { var k = h.tipo; o[k] = (o[k] || 0) + 1; });
    return o;
  }

  /* ---------- plano de corte (guilhotina) ---------- */
  var SHEETS = {
    '2750x1840': { nome: '2750 × 1840 mm (padrão BR)', w: 2750, h: 1840 },
    '2440x1850': { nome: '2440 × 1850 mm', w: 2440, h: 1850 },
    '2440x1220': { nome: '2440 × 1220 mm', w: 2440, h: 1220 },
    '1830x2750': { nome: '2750 × 1830 mm', w: 2750, h: 1830 }
  };

  var FIT = {
    baf: function (f, w, h) { return f.w * f.h - w * h; },
    bssf: function (f, w, h) { return Math.min(f.w - w, f.h - h) * 1e6 + (f.w * f.h - w * h); },
    blsf: function (f, w, h) { return Math.max(f.w - w, f.h - h) * 1e6 + (f.w * f.h - w * h); }
  };
  var SPLIT = {
    slas: function (f, w, h) { return f.w - w <= f.h - h; },
    llas: function (f, w, h) { return f.w - w > f.h - h; },
    minA: function (f, w, h) { return w * (f.h - h) > (f.w - w) * h; },
    maxA: function (f, w, h) { return w * (f.h - h) <= (f.w - w) * h; },
    sas: function (f) { return f.w <= f.h; },
    las: function (f) { return f.w > f.h; }
  };
  var SORTS = [
    function (a, b) { return b.w * b.h - a.w * a.h; },
    function (a, b) { return Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h; },
    function (a, b) { return b.w - a.w || b.h - a.h; },
    function (a, b) { return b.h - a.h || b.w - a.w; }
  ];

  function packRun(pieces, SW, SH, kerf, fit, split, sort) {
    var items = pieces.slice().sort(sort), bins = [], unplaced = [];
    function place(bin, fi, w, h, rot, it) {
      var f = bin.free[fi];
      bin.free.splice(fi, 1);
      bin.items.push({ piece: it, x: f.x, y: f.y, w: w - kerf, h: h - kerf, rot: rot });
      var lw = f.w - w, lh = f.h - h, right, bottom;
      if (split(f, w, h)) {
        right = { x: f.x + w, y: f.y, w: lw, h: h };
        bottom = { x: f.x, y: f.y + h, w: f.w, h: lh };
      } else {
        right = { x: f.x + w, y: f.y, w: lw, h: f.h };
        bottom = { x: f.x, y: f.y + h, w: w, h: lh };
      }
      if (right.w > 1 && right.h > 1) bin.free.push(right);
      if (bottom.w > 1 && bottom.h > 1) bin.free.push(bottom);
    }
    items.forEach(function (it) {
      var best = null, bi, fi, r;
      for (bi = 0; bi < bins.length; bi++) {
        var bin = bins[bi];
        for (fi = 0; fi < bin.free.length; fi++) {
          var f = bin.free[fi];
          for (r = 0; r < (it.canRot ? 2 : 1); r++) {
            var w = (r ? it.h : it.w) + kerf, h = (r ? it.w : it.h) + kerf;
            if (w <= f.w + 1e-6 && h <= f.h + 1e-6) {
              var sc = fit(f, w, h);
              if (!best || sc < best.sc) best = { bi: bi, fi: fi, rot: !!r, w: w, h: h, sc: sc };
            }
          }
        }
      }
      if (best) { place(bins[best.bi], best.fi, best.w, best.h, best.rot, it); return; }
      var nb = { free: [{ x: 0, y: 0, w: SW, h: SH }], items: [] };
      var opts = [];
      for (r = 0; r < (it.canRot ? 2 : 1); r++) {
        var w2 = (r ? it.h : it.w) + kerf, h2 = (r ? it.w : it.h) + kerf;
        if (w2 <= SW + 1e-6 && h2 <= SH + 1e-6) opts.push({ rot: !!r, w: w2, h: h2, sc: fit(nb.free[0], w2, h2) });
      }
      if (!opts.length) { unplaced.push(it); return; }
      opts.sort(function (a, b) { return a.sc - b.sc; });
      bins.push(nb);
      place(nb, 0, opts[0].w, opts[0].h, opts[0].rot, it);
    });
    var lastFree = 0;
    if (bins.length) bins[bins.length - 1].free.forEach(function (f) { lastFree = Math.max(lastFree, f.w * f.h); });
    return { bins: bins, unplaced: unplaced, score: bins.length * 1e10 - lastFree };
  }

  function pack(pieces, SW, SH, kerf) {
    var best = null;
    Object.keys(FIT).forEach(function (fk) {
      Object.keys(SPLIT).forEach(function (sk) {
        SORTS.forEach(function (so) {
          var r = packRun(pieces, SW, SH, kerf, FIT[fk], SPLIT[sk], so);
          if (!best || r.score < best.score) best = r;
        });
      });
    });
    return best || { bins: [], unplaced: [], score: 0 };
  }

  function nest(model, opts) {
    opts = opts || {};
    var sh = SHEETS[opts.chapa] || SHEETS['2750x1840'];
    var kerf = clamp(opts.serra, 0, 10, 3), trim = clamp(opts.refilo, 0, 30, 10);
    var respeitar = !!opts.respeitarVeio;
    var UW = sh.w - 2 * trim, UH = sh.h - 2 * trim;
    var porEsp = {};
    model.linhas.forEach(function (ln) { (porEsp[ln.T] = porEsp[ln.T] || []).push(ln); });
    var grupos = [], total = 0, naoCabe = [];
    Object.keys(porEsp).map(Number).sort(function (a, b) { return b - a; }).forEach(function (T) {
      var pieces = [], rejeitadas = [];
      porEsp[T].forEach(function (ln) {
        var canRot = !(respeitar && ln.veio);
        for (var i = 0; i < ln.qtd; i++) {
          var it = { w: ln.L, h: ln.W, num: ln.num, tipo: ln.tipo, canRot: canRot, grupo: ln.grupo, linha: ln };
          var fitsN = ln.L <= UW && ln.W <= UH, fitsR = canRot && ln.L <= UH && ln.W <= UW;
          if (!fitsN && !fitsR) { rejeitadas.push(it); continue; }
          pieces.push(it);
        }
      });
      var r = pack(pieces, UW + kerf, UH + kerf, kerf);
      var area = 0;
      pieces.forEach(function (it) { area += it.w * it.h; });
      var chapas = r.bins.map(function (b) {
        var used = 0;
        b.items.forEach(function (it) { used += it.w * it.h; });
        return { itens: b.items, usada: used, util: used / (sh.w * sh.h) };
      });
      total += chapas.length;
      rejeitadas.forEach(function (it) { naoCabe.push({ num: it.num, tipo: it.tipo, L: it.w, W: it.h, T: T }); });
      grupos.push({
        T: T, chapas: chapas, pecas: pieces.length, areaPecas: area,
        util: chapas.length ? area / (chapas.length * sh.w * sh.h) : 0
      });
    });
    return { chapa: sh, chapaKey: opts.chapa || '2750x1840', serra: kerf, refilo: trim, grupos: grupos, total: total, naoCabe: naoCabe, respeitarVeio: respeitar };
  }

  /* ---------- exportação ---------- */
  function fitaTexto(f) {
    var c = (f.L[0] ? 1 : 0) + (f.L[1] ? 1 : 0), l = (f.W[0] ? 1 : 0) + (f.W[1] ? 1 : 0);
    var a = [];
    if (c) a.push(c + 'C');
    if (l) a.push(l + 'L');
    return a.length ? a.join(' + ') : '—';
  }

  function csv(model, plano) {
    var rows = [];
    rows.push(['Projeto', model.params.nome].join(';'));
    rows.push('');
    rows.push(['Nº', 'Peça', 'Qtd', 'Comprimento (mm)', 'Largura (mm)', 'Espessura (mm)', 'Fita de borda', 'Observação'].join(';'));
    model.linhas.forEach(function (ln) {
      rows.push([ln.num, ln.tipo, ln.qtd, rd(ln.L), rd(ln.W), ln.T, fitaTexto(ln.fita), ln.nota].join(';'));
    });
    rows.push('');
    rows.push(['Ferragens e materiais', 'Qtd', 'Un'].join(';'));
    model.ferragens.forEach(function (f) { rows.push([f.item, String(f.qtd).replace('.', ','), f.un].join(';')); });
    if (plano) {
      rows.push('');
      rows.push(['Chapas', plano.chapa.w + ' x ' + plano.chapa.h].join(';'));
      plano.grupos.forEach(function (g) { rows.push([g.T + ' mm', g.chapas.length + ' chapa(s)', Math.round(g.util * 100) + '% de aproveitamento'].join(';')); });
    }
    return '﻿' + rows.join('\r\n');
  }

  function texto(model, plano) {
    var o = [];
    o.push(model.params.nome + ' · ' + rd(model.bounds.W) + ' × ' + rd(model.bounds.H) + ' × ' + rd(model.bounds.D) + ' mm (L × A × P)');
    o.push('');
    o.push('LISTA DE CORTE (mm)');
    model.linhas.forEach(function (ln) {
      o.push(ln.num + '. ' + ln.qtd + 'x ' + ln.tipo + ' ' + rd(ln.L) + ' × ' + rd(ln.W) + ' × ' + ln.T + (fitaTexto(ln.fita) !== '—' ? ' · fita ' + fitaTexto(ln.fita) : '') + (ln.nota ? ' · ' + ln.nota : ''));
    });
    o.push('');
    o.push('FERRAGENS E MATERIAIS');
    model.ferragens.forEach(function (f) { o.push('- ' + f.item + ': ' + f.qtd + ' ' + f.un); });
    if (plano) {
      o.push('');
      o.push('CHAPAS ' + plano.chapa.w + ' × ' + plano.chapa.h);
      plano.grupos.forEach(function (g) { o.push('- ' + g.T + ' mm: ' + g.chapas.length + ' chapa(s), aproveitamento ' + Math.round(g.util * 100) + '%'); });
    }
    return o.join('\n');
  }

  /* ---------- elevação frontal (miniatura) ---------- */
  function elevacao(model, opts) {
    opts = opts || {};
    var b = model.bounds, pad = 30;
    var W = b.W + pad * 2, H = b.H + pad * 2;
    var ps = model.parts.filter(function (p) { return p.grupo !== 'fundo'; }).sort(function (a, c) { return a.max[2] - c.max[2] || a.min[2] - c.min[2]; });
    var out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + rd(W) + ' ' + rd(H) + '" class="elev" aria-hidden="true">'];
    ps.forEach(function (p) {
      var x = p.min[0] - b.min[0] + pad, y = b.max[1] - p.max[1] + pad;
      out.push('<rect class="e-' + p.grupo + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (p.ext[0]).toFixed(1) + '" height="' + (p.ext[1]).toFixed(1) + '"/>');
    });
    out.push('</svg>');
    return out.join('');
  }

  /* ---------- modelos prontos ---------- */
  var PRESETS = [
    {
      id: 'mesa-lateral', nome: 'Mesa lateral com prateleira', nota: 'Carvalho · 600 × 450',
      params: { familia: 'mesa', nome: 'Mesa lateral de carvalho', W: 600, D: 450, H: 520, T: 18, Tt: 25, acabamento: 'carvalho', pernas: 'pes', peCamadas: 2, saia: 70, balanco: 25, prateleiraInf: true, alturaPrateleira: 150 }
    },
    {
      id: 'aparador', nome: 'Aparador com portas e gavetas', nota: 'Verde sálvia · 1200 × 400',
      params: {
        familia: 'armario', nome: 'Aparador verde', W: 1200, D: 400, H: 780, T: 18, Tt: 25, acabamento: 'verde', base: 'pes', alturaBase: 110, balanco: 10, puxador: 'barra',
        colunas: [{ peso: 1, resto: 'portas', prateleiras: 1 }, { peso: 1, gavetas: 3, resto: 'nenhum' }, { peso: 1, resto: 'portas', prateleiras: 1 }]
      }
    },
    {
      id: 'estante', nome: 'Estante aberta', nota: 'Branco · 800 × 1800',
      params: { familia: 'armario', nome: 'Estante branca', W: 800, D: 300, H: 1800, T: 15, Tt: 15, acabamento: 'branco', base: 'rodape', alturaBase: 60, colunas: [{ peso: 1, resto: 'aberto', prateleiras: 5 }] }
    },
    {
      id: 'criado', nome: 'Criado-mudo', nota: 'Nogueira · 450 × 520',
      params: { familia: 'armario', nome: 'Criado-mudo', W: 450, D: 400, H: 520, T: 18, Tt: 18, acabamento: 'nogueira', base: 'pes', alturaBase: 150, balanco: 0, puxador: 'botao', colunas: [{ peso: 1, gavetas: 1, resto: 'aberto', prateleiras: 1 }] }
    },
    {
      id: 'rack', nome: 'Rack para TV', nota: 'Cinza · 1600 × 480',
      params: {
        familia: 'armario', nome: 'Rack de TV', W: 1600, D: 400, H: 480, T: 18, Tt: 18, acabamento: 'cinza', base: 'pes', alturaBase: 100, puxador: 'cava',
        colunas: [{ peso: 1, resto: 'portas' }, { peso: 1.3, resto: 'aberto', prateleiras: 1 }, { peso: 1, resto: 'portas' }]
      }
    },
    {
      id: 'comoda', nome: 'Cômoda com 4 gavetas', nota: 'Carvalho · 800 × 900',
      params: { familia: 'armario', nome: 'Cômoda', W: 800, D: 450, H: 900, T: 18, Tt: 25, acabamento: 'carvalho', base: 'rodape', alturaBase: 70, puxador: 'barra', colunas: [{ peso: 1, gavetas: 4, resto: 'nenhum' }] }
    },
    {
      id: 'banco', nome: 'Banco', nota: 'MDF cru · 900 × 450',
      params: { familia: 'mesa', nome: 'Banco', W: 900, D: 300, H: 450, T: 18, Tt: 25, acabamento: 'cru', pernas: 'paineis', saia: 70, balanco: 20, prateleiraInf: false }
    },
    {
      id: 'mesa-jantar', nome: 'Mesa de jantar', nota: 'Nogueira · 1600 × 800',
      params: { familia: 'mesa', nome: 'Mesa de jantar', W: 1600, D: 800, H: 750, T: 18, Tt: 25, acabamento: 'nogueira', pernas: 'pes', peCamadas: 3, saia: 90, balanco: 40, prateleiraInf: false }
    }
  ];

  return {
    ACABAMENTOS: ACABAMENTOS, SHEETS: SHEETS, PRESETS: PRESETS,
    normalize: normalize, build: build, nest: nest, csv: csv, texto: texto, elevacao: elevacao,
    fitaTexto: fitaTexto, fitaLargura: fitaLargura, dirNome: dirNome
  };
});
