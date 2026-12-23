const E=require('../engine.js');
let f=0; const ok=(c,m)=>{ if(!c){f++;console.log('FALHA',m);} };
function doors(m){ return m.parts.filter(p=>p.tipo==='Porta'||/^Porta/.test(p.rotulo||'')||p.anim&&p.anim.tipo==='porta'); }
const base=(cols)=>({familia:'armario',W:1000,D:450,H:900,T:18,Tt:25,acabamento:'carvalho',base:'rodape',alturaBase:70,puxador:'barra',colunas:cols});
// coluna larga com 1 folha
let m=E.build(base([{peso:1.75,faixas:[{t:'gaveta',h:.3},{t:'gaveta',h:.3},{t:'gaveta',h:.4}]},{peso:1,faixas:[{t:'gaveta',h:.2},{t:'porta',h:.8,folhas:1,lado:'dir'}]}]));
let d=doors(m); ok(d.length===1,'1 porta esperada, veio '+d.length);
ok(d[0]&&d[0].anim.lado==='dir','lado dir');
// auto em coluna larga => 2 folhas
m=E.build(base([{peso:1,faixas:[{t:'porta',h:1}]}])); ok(doors(m).length===2,'auto largo = 2');
// folhas 1 em coluna larga
m=E.build(base([{peso:1,faixas:[{t:'porta',h:1,folhas:1}]}])); ok(doors(m).length===1,'1 folha forcada');
// folhas 2 em coluna estreita (<300) => cai para 1
m=E.build({...base([{peso:1,faixas:[{t:'porta',h:1,folhas:2}]}]),W:280}); ok(doors(m).length===1,'2 folhas em 280 vira 1 ('+doors(m).length+')');
// idempotente
const n1=E.normalize(base([{peso:1,faixas:[{t:'porta',h:1,folhas:1,lado:'esq'}]}])); const n2=E.normalize(n1);
ok(JSON.stringify(n1)===JSON.stringify(n2),'idempotente'); ok(n1.colunas[0].faixas[0].folhas===1&&n1.colunas[0].faixas[0].lado==='esq','campos mantidos');
// legado
m=E.build({...base([{peso:1,resto:'portas',prateleiras:1}]),W:500}); ok(doors(m).length===1,'legado 500 = 1 porta');
// frenteW exposto
m=E.build(base([{peso:1.75,faixas:[{t:'vao',h:1}]},{peso:1,faixas:[{t:'porta',h:1}]}])); ok(m.frenteW.length===2&&m.frenteW[0]>m.frenteW[1],'frenteW');
console.log('falhas',f); if (f) process.exit(1);
