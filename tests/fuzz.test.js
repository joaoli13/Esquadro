const E = require('../engine.js');
let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const ri = (a,b)=>Math.round(a+(b-a)*R());
const pickr = a => a[Math.floor(R()*a.length)];
let bad=0, n=0, maxMs=0;
function fail(m,p){ bad++; if(bad<15) console.log('FALHA', m, JSON.stringify(p).slice(0,400)); }
for (let i=0;i<400;i++){
  let p;
  if (R()<0.35) p = {familia:'mesa', W:ri(250,2400), D:ri(200,1000), H:ri(250,1000), T:pickr([15,18,25]), Tt:pickr([15,18,25]), pernas:pickr(['pes','paineis']), peCamadas:ri(2,3), saia:ri(40,200), balanco:ri(0,120), prateleiraInf:R()<.5, alturaPrateleira:ri(90,400)};
  else { const nc=ri(1,7); const cols=[]; for(let k=0;k<nc;k++) cols.push({peso:0.4+R()*2, gavetas:ri(0,5), resto:pickr(['portas','aberto','nenhum']), prateleiras:ri(0,6)});
    p = {familia:'armario', W:ri(250,2600), D:ri(150,900), H:ri(180,2300), T:pickr([15,18,25]), Tt:pickr([15,18,25]), base:pickr(['rodape','pes','nenhuma']), alturaBase:ri(40,300), balanco:ri(0,50), alturaGaveta:ri(100,300), prateleirasFixas:R()<.4, puxador:pickr(['barra','botao','cava','nenhum']), colunas:cols}; }
  const t0=Date.now();
  let m;
  try { m = E.build(p); } catch(e){ fail('exceção '+e.stack.split('\n').slice(0,3).join(' '), p); continue; }
  m.parts.forEach(pt => { for(let a=0;a<3;a++){ if(!(isFinite(pt.min[a])&&isFinite(pt.max[a])&&pt.max[a]-pt.min[a]>0.4)) fail('extensão '+pt.rotulo+' '+a+' '+(pt.max[a]-pt.min[a]), m.params); } });
  m.holes.forEach(h => { const pt=m.parts.find(x=>x.id===h.pid); for(let a=0;a<3;a++) if(a!==h.ax && (h.pos[a]<pt.min[a]-0.01||h.pos[a]>pt.max[a]+0.01)) fail('furo fora '+pt.rotulo+' '+h.tipo, m.params); });
  let pl; try { pl = E.nest(m, {chapa:pickr(Object.keys(E.SHEETS)), respeitarVeio:R()<.5}); } catch(e){ fail('nest exceção '+e.message, m.params); continue; }
  pl.grupos.forEach(g=>g.chapas.forEach(c=>{ for(let a=0;a<c.itens.length;a++) for(let b=a+1;b<c.itens.length;b++){ const A=c.itens[a],B=c.itens[b]; if(A.x<B.x+B.w&&B.x<A.x+A.w&&A.y<B.y+B.h&&B.y<A.y+A.h) fail('sobreposição',m.params);} }));
  const placed = pl.grupos.reduce((s,g)=>s+g.chapas.reduce((q,c)=>q+c.itens.length,0),0);
  const expected = m.linhas.reduce((s,l)=>s+l.qtd,0) - pl.naoCabe.length;
  if (placed!==expected) fail('peças perdidas '+placed+' vs '+expected, m.params);
  maxMs=Math.max(maxMs,Date.now()-t0); n++;
}
console.log('casos', n, 'falhas', bad, 'maior tempo ms', maxMs); if (bad) process.exit(1);
