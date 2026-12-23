const E = require('../engine.js');
let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const ri = (a,b)=>Math.round(a+(b-a)*R());
const pickr = a => a[Math.floor(R()*a.length)];
let bad = 0;
function fail(m,p){ bad++; if (bad < 15) console.log('FALHA', m, JSON.stringify(p).slice(0,500)); }

function colisoes(m, p) {
  const P = m.parts;
  for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) {
    const A = P[a], B = P[b];
    if (A.grupo === 'fundo' || B.grupo === 'fundo' || A.shape || B.shape) continue;
    if (A.gaveta && A.gaveta === B.gaveta) continue;           // peças da mesma gaveta se encaixam
    let pen = [0,1,2].map(i => Math.min(A.max[i], B.max[i]) - Math.max(A.min[i], B.min[i]));
    if (pen.every(v => v > 0.6)) fail('colisão ' + A.rotulo + ' × ' + B.rotulo + ' ' + pen.map(v=>v.toFixed(1)), p);
  }
}

// 1) modelos prontos
E.PRESETS.forEach(pr => { const m = E.build(pr.params); colisoes(m, pr.params); });

// 2) alturas pedidas são respeitadas
{
  const p = { familia:'armario', W:800, D:450, H:900, T:18, Tt:25, base:'rodape', alturaBase:70, colunas:[{peso:1, faixas:[{t:'gaveta',h:15},{t:'gaveta',h:20},{t:'gaveta',h:30},{t:'gaveta',h:35}]}] };
  const m = E.build(p);
  const Hr = 900 - 25 - 70;
  const frentes = m.parts.filter(x => x.tipo === 'Frente de gaveta').sort((a,b)=>b.min[1]-a.min[1]);
  const esperado = [0.15,0.20,0.30,0.35].map(f => f*Hr);
  frentes.forEach((f,i) => { const h = f.max[1]-f.min[1]+3; if (Math.abs(h-esperado[i]) > 1.6) fail('altura da gaveta '+(i+1)+': '+h+' vs '+esperado[i], p); });
  if (frentes.length !== 4) fail('quantidade de frentes '+frentes.length, p);
  const distintas = new Set(frentes.map(f => Math.round(f.max[1]-f.min[1]))).size;
  if (distintas !== 4) fail('as 4 gavetas deveriam ter alturas diferentes', p);
  colisoes(m, p);
}

// 3) ordem livre: portas em cima, gavetas embaixo; vãos com alturas diferentes
{
  const p = { familia:'armario', W:1000, D:400, H:1200, T:18, Tt:25, base:'pes', alturaBase:100, colunas:[
    {peso:1, faixas:[{t:'porta',h:50,prat:1},{t:'gaveta',h:20},{t:'gaveta',h:30}]},
    {peso:1, faixas:[{t:'vao',h:20},{t:'vao',h:30},{t:'vao',h:50,prat:2}]} ] };
  const m = E.build(p);
  const portas = m.parts.filter(x=>x.tipo==='Porta'); if (portas.length < 1) fail('sem portas', p);
  const fixas = m.parts.filter(x=>x.tipo==='Prateleira fixa'); if (fixas.length !== 3) fail('painéis fixos esperados 3, vieram '+fixas.length, p);
  colisoes(m, p);
  if (m.faixasMm.length !== 2) fail('faixasMm', p);
}

// 4) formato antigo continua valendo
{
  const a = E.build({ familia:'armario', W:1200, D:400, H:780, T:18, Tt:25, base:'pes', alturaBase:110, colunas:[{peso:1,resto:'portas',prateleiras:1},{peso:1,gavetas:3,resto:'nenhum'},{peso:1,resto:'portas',prateleiras:1}] });
  const g = a.parts.filter(x=>x.tipo==='Frente de gaveta'); if (g.length !== 3) fail('formato antigo: gavetas '+g.length, a.params);
  const n2 = E.normalize(a.params); if (JSON.stringify(n2) !== JSON.stringify(a.params)) fail('normalize não é idempotente', a.params);
}

// 5) aleatório com faixas
let n = 0;
for (let i = 0; i < 500; i++) {
  const nc = ri(1,5), cols = [];
  for (let k = 0; k < nc; k++) {
    const nf = ri(1,6), fz = [];
    for (let j = 0; j < nf; j++) fz.push({ t: pickr(['gaveta','porta','vao']), h: 5+R()*60, prat: ri(0,4) });
    cols.push({ peso: 0.4+R()*2, faixas: fz });
  }
  const p = { familia:'armario', W:ri(250,2600), D:ri(150,900), H:ri(180,2300), T:pickr([15,18,25]), Tt:pickr([15,18,25]), base:pickr(['rodape','pes','nenhuma']), alturaBase:ri(40,300), balanco:ri(0,50), prateleirasFixas:R()<.4, puxador:pickr(['barra','botao','cava','nenhum']), colunas:cols };
  let m;
  try { m = E.build(p); } catch (e) { fail('exceção '+e.stack.split('\n').slice(0,3).join(' '), p); continue; }
  m.parts.forEach(pt => { for (let a=0;a<3;a++) if (!(isFinite(pt.min[a]) && pt.max[a]-pt.min[a] > 0.4)) fail('extensão '+pt.rotulo, m.params); });
  colisoes(m, m.params);
  m.faixasMm.forEach((fm, ci) => { const s = fm.reduce((a,b)=>a+b,0); const Hr = m.params.H - m.params.Tt - m.params.alturaBase; if (Math.abs(s-Hr) > 0.01) fail('soma das faixas '+s+' vs '+Hr, m.params); fm.forEach((v,j)=>{ if (v < 96) fail('faixa pequena '+v, m.params); }); });
  const pl = E.nest(m, {chapa:pickr(Object.keys(E.SHEETS))});
  const placed = pl.grupos.reduce((s,g)=>s+g.chapas.reduce((q,c)=>q+c.itens.length,0),0);
  if (placed !== m.linhas.reduce((s,l)=>s+l.qtd,0) - pl.naoCabe.length) fail('peças perdidas', m.params);
  n++;
}
console.log('casos', n, 'falhas', bad); if (bad) process.exit(1);
