const E=require('../engine.js');
let f=0; const ok=(c,m)=>{ if(!c){f++;console.log('FALHA',m);} };
// câmera sintética: móvel plano na frente, girado em Y e visto de cima; projeção em perspectiva
function proj(P,{ang,dist,fl,alt}){ // P=[X,Y,Z], X largura (0..W), Y altura (0..H)
  const c=Math.cos(ang), s=Math.sin(ang);
  const x=P[0]-500, y=P[1]-alt, z=P[2];
  const xr=x*c+z*s, zr=-x*s+z*c+dist; // gira em torno do eixo Y
  return [500+fl*xr/zr, 500-fl*y/zr];
}
function caso(ratio, ang, n){ // coluna esquerda = ratio * direita
  const W=1000,H=900, u=ratio/(ratio+1);
  const cam={ang,dist:2600,fl:2000,alt:450};
  const P=(x,y)=>proj([x,y,0],cam);
  const geo={frente:{se:P(0,H),sd:P(W,H),id:P(W,0),ie:P(0,0)},divisorias:[{topo:P(W*u,H),base:P(W*u,0)}]};
  // ruído de ±1% nas coordenadas
  return {geo,u};
}
for (const ang of [0,0.2,0.35,-0.3]) for (const ratio of [1,1.75,2.4,0.6]) {
  const {geo,u}=caso(ratio,ang); const r=E.colunasPorGeometria(geo,2);
  ok(r&&Math.abs(r.frac[0]-u)<0.005,'ang '+ang+' ratio '+ratio+' -> '+(r&&r.frac[0].toFixed(3))+' esperado '+u.toFixed(3));
}
// sem correção a posição crua erraria: mostra o ganho
{ const {geo,u}=caso(1.75,0.35); const cru=(geo.divisorias[0].topo[0]-geo.frente.se[0])/(geo.frente.sd[0]-geo.frente.se[0]); console.log('cru',cru.toFixed(3),'corrigido',E.colunasPorGeometria(geo,2).frac[0].toFixed(3),'real',u.toFixed(3)); }
// 3 colunas
{ const cam={ang:0.25,dist:2600,fl:2000,alt:450}, W=1000,H=900, us=[0.3,0.65]; const P=(x,y)=>proj([x,y,0],cam);
  const geo={frente:{se:P(0,H),sd:P(W,H),id:P(W,0),ie:P(0,0)},divisorias:us.map(u=>({topo:P(W*u,H),base:P(W*u,0)}))};
  const r=E.colunasPorGeometria(geo,3); ok(r&&Math.abs(r.frac[0]-0.3)<0.005&&Math.abs(r.frac[1]-0.35)<0.005&&Math.abs(r.frac[2]-0.35)<0.005,'3 colunas'); }
// entradas ruins
ok(E.colunasPorGeometria(null,2)===null,'null');
ok(E.colunasPorGeometria({frente:{se:[0,0],sd:[1000,0],id:[1000,1000],ie:[0,1000]},divisorias:[]},2)===null,'n errado');
ok(E.colunasPorGeometria({frente:{se:[0,0],sd:[1000,0],id:[0,1000],ie:[1000,1000]},divisorias:[{topo:[500,0],base:[500,1000]}]},2)===null,'quad cruzado');
ok(E.colunasPorGeometria({frente:{se:[0,0],sd:[1000,0],id:[1000,1000],ie:[0,1000]},divisorias:[{topo:[20,0],base:[20,1000]}]},2)===null,'coluna fina demais');
ok(E.colunasPorGeometria({frente:{se:[0,0],sd:['a',0],id:[1000,1000],ie:[0,1000]},divisorias:[{topo:[500,0],base:[500,1000]}]},2)===null,'NaN');
ok(E.colunasPorGeometria({frente:{se:[0,0],sd:[1000,0],id:[1000,1000],ie:[0,1000]},divisorias:[{topo:[640,0],base:[640,1000]}]},2).frac[0]===0.64,'retangulo simples');
// ruído de 1%: erro de u até ~0.02
let pior=0; for(let t=0;t<300;t++){ const {geo,u}=caso(1.75,0.3); const rr=()=> (Math.random()-.5)*20; const g=JSON.parse(JSON.stringify(geo)); [g.frente.se,g.frente.sd,g.frente.id,g.frente.ie,g.divisorias[0].topo,g.divisorias[0].base].forEach(p=>{p[0]+=rr();p[1]+=rr();}); const r=E.colunasPorGeometria(g,2); if(r) pior=Math.max(pior,Math.abs(r.frac[0]-u)); }
console.log('pior erro com ruido de ±1%:',pior.toFixed(3)); ok(pior<0.05,'ruido');
console.log('falhas',f); if (f) process.exit(1);
