import { writeFile, mkdir } from 'node:fs/promises';
import { P, B, pairs } from './pairs.mjs';
await mkdir('out',{recursive:true});const all={};
for(const [a,b,r] of pairs){const X=r==='my'?P:B;const q={locations:[X[a],X[b]].map(([lon,lat])=>({lon,lat})),costing:'auto',directions_options:{units:'kilometers'}};
 for(let t=0;t<3;t++){try{const res=await fetch('https://valhalla1.openstreetmap.de/route?json='+encodeURIComponent(JSON.stringify(q)),{headers:{'User-Agent':'Pintu (https://github.com/ashraviinrajthinagaraj/pintu)'}});if(res.ok){all[`${a}-${b}`]=(await res.json()).trip;break;}console.log(a,b,res.status);}catch(e){console.log(a,b,String(e));}await new Promise(r=>setTimeout(r,5000));}
 await new Promise(r=>setTimeout(r,1500));}
await writeFile('out/valhalla.json',JSON.stringify(all));console.log(Object.keys(all).length);
