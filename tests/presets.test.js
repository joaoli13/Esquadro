const E = require('../engine.js');
let bad = 0;
function assert(c, m){ if(!c){ bad++; console.log('FALHA:', m); } }
for (const pr of E.PRESETS) {
  const m = E.build(pr.params);
  const b = m.bounds;
  console.log('\n== ' + pr.nome, Math.round(b.W), Math.round(b.H), Math.round(b.D), 'peças', m.parts.length, 'linhas', m.linhas.length, 'furos', JSON.stringify(m.contagemFuros));
  // sanidade das partes
  m.parts.forEach(p => {
    for (let a=0;a<3;a++){ assert(isFinite(p.min[a])&&isFinite(p.max[a]), p.rotulo+' NaN'); assert(p.max[a]-p.min[a]>0.5, p.rotulo+' extensão nula eixo '+a+' '+(p.max[a]-p.min[a])); }
    assert(p.L>=p.W-1e-6, p.rotulo+' L<W');
  });
  // furos dentro da peça (no plano da face)
  m.holes.forEach(h => {
    const p = m.parts.find(x=>x.id===h.pid);
    const plane = h.sg>0 ? p.max[h.ax] : p.min[h.ax];
    assert(Math.abs(plane-h.pos[h.ax])<1.01, p.rotulo+' furo fora do plano da face '+plane+' vs '+h.pos[h.ax]+' '+h.tipo);
    for (let a=0;a<3;a++) if (a!==h.ax) assert(h.pos[a]>=p.min[a]-0.01 && h.pos[a]<=p.max[a]+0.01, p.rotulo+' furo fora no eixo '+a+' '+h.pos[a]+' ['+p.min[a]+','+p.max[a]+'] '+h.tipo);
  });
  // plano de corte
  const pl = E.nest(m, {chapa:'2750x1840', serra:3, refilo:10, respeitarVeio:false});
  pl.grupos.forEach(g => g.chapas.forEach((c,ci) => {
    c.itens.forEach(it => { assert(it.x>=-1e-6 && it.y>=-1e-6 && it.x+it.w <= pl.chapa.w-2*pl.refilo+1e-6 && it.y+it.h <= pl.chapa.h-2*pl.refilo+1e-6, 'peça fora da chapa'); });
    for (let i=0;i<c.itens.length;i++) for (let j=i+1;j<c.itens.length;j++){
      const a=c.itens[i], b=c.itens[j];
      const ov = a.x < b.x+b.w && b.x < a.x+a.w && a.y < b.y+b.h && b.y < a.y+a.h;
      assert(!ov, 'sobreposição na chapa '+ci);
    }
  }));
  console.log('chapas', pl.total, pl.grupos.map(g=>g.T+'mm:'+g.chapas.length+' ('+Math.round(g.util*100)+'%)').join(' '), 'não cabe', pl.naoCabe.length);
  console.log('ferragens', m.ferragens.map(f=>f.item+' '+f.qtd).join(' | '));
}
const m = E.build(E.PRESETS[1].params);
console.log('\n'+E.texto(m, E.nest(m,{})));
console.log('\nfalhas', bad); if (bad) process.exit(1);
