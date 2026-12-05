// usage: node tools/balgen.js bench.json  -> prints new js/balance.js BAL table (iterative)
const fs=require('fs');
const d=JSON.parse(fs.readFileSync(process.argv[2]));
const med=a=>{a=[...a].sort((x,y)=>x-y);return a[Math.floor(a.length/2)];};
const DMG=['arc','proj','nova','zone','chain','summon','spin','strikes','step'];
const tier=l=>l<=14?.9:l<=30?1.1:l<=40?1.45:2.0;
const out={};
for(const c in d){
  const rows=Object.entries(d[c]).filter(([k])=>k[0]!=='_').map(([k,v])=>({k,...v,eff:v.single+(v.pack-v.single)/3}));
  const dm=rows.filter(r=>DMG.includes(r.kind)&&r.hasCoef&&!r.corpse);
  const m=med(dm.map(r=>r.eff));
  for(const r of dm){
    const want=tier(r.lvl)*m, f=Math.pow(want/Math.max(r.eff,m*.05),.9);
    const nb=Math.min(2.5,Math.max(.25,r.bal*Math.min(3,Math.max(.3,f))));
    if(Math.abs(nb-r.bal)>.04) out[r.k]=+nb.toFixed(2); else if(r.bal!==1) out[r.k]=r.bal;
  }
}
const txt=JSON.stringify(out).replace(/,"/g,', "').replace(/"(\w+)":/g,'$1:');
const f=__dirname+'/../js/balance.js';
fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(/const BAL = \{[^\n]*\};/,'const BAL = '+txt+';'));
console.log(Object.keys(out).length+' skills tuned');
