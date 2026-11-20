const fs=require('fs');
const topoC=require('topojson-client'), topoS=require('topojson-server');
const d3=require('d3-geo');
const world=require('world-atlas/countries-50m.json');
const wc=require('world-countries');
const byNum=new Map(wc.filter(c=>c.ccn3).map(c=>[c.ccn3,c]));
const EXTRA_QUIZ=new Set(['VAT','PSE','UNK','TWN']);
const NAME_FIX={COD:'DR Congo',COG:'Republic of the Congo',STP:'São Tomé and Príncipe',CPV:'Cape Verde',FSM:'Micronesia',TLS:'Timor-Leste',VAT:'Vatican City',CIV:'Ivory Coast',SWZ:'Eswatini',MKD:'North Macedonia',CZE:'Czechia',MMR:'Myanmar',TUR:'Turkey'};
const MORE_ALTS={USA:['USA','US','America','United States of America','The United States'],GBR:['UK','Britain','Great Britain','England'],ARE:['UAE','Emirates'],COD:['DRC','Democratic Republic of the Congo','Democratic Republic of Congo','Congo Kinshasa','Congo-Kinshasa','Zaire'],COG:['Congo','Congo Brazzaville','Congo Republic'],CIV:["Cote d'Ivoire",'Cote dIvoire'],SWZ:['Swaziland'],MKD:['Macedonia'],CZE:['Czech Republic'],MMR:['Burma'],TUR:['Turkiye','Türkiye'],TLS:['East Timor','Timor Leste'],CPV:['Cabo Verde'],STP:['Sao Tome','Sao Tome and Principe'],FSM:['Federated States of Micronesia'],VAT:['Vatican','Holy See'],NLD:['Holland','The Netherlands'],KOR:['Korea South','Republic of Korea'],PRK:['Korea North','DPRK'],BIH:['Bosnia','Bosnia Herzegovina'],CAF:['CAR'],DOM:['DR'],PNG:['PNG'],TTO:['Trinidad'],ATG:['Antigua'],KNA:['St Kitts and Nevis','St Kitts','Saint Kitts'],LCA:['St Lucia'],VCT:['St Vincent and the Grenadines','St Vincent','Saint Vincent'],GMB:['The Gambia','Gambia'],BHS:['The Bahamas','Bahamas'],RUS:['Russian Federation'],SYR:['Syria'],LAO:['Laos'],BRN:['Brunei'],PSE:['Palestine','State of Palestine','Palestinian Territories'],GNB:['Guinea Bissau'],NZL:['NZ'],SAU:['KSA'],ZAF:['RSA'],MHL:['Marshall Islands'],SLB:['Solomon Islands','Solomons'],KGZ:['Kyrgyz Republic']};
const regionOf=c=>c.region==='Americas'?(c.subregion==='South America'?'South America':'North America'):c.region;

const geoms=world.objects.countries.geometries;
const find=n=>geoms.find(g=>g.properties.name===n);
const mergeInto={ 'Somaliland':'Somalia','N. Cyprus':'Cyprus','Ashmore and Cartier Is.':'Australia' };
const feats=[]; const used=new Set();
for(const g of geoms){
  const nm=g.properties.name;
  if(nm==='Antarctica'||mergeInto[nm]) continue;
  let geometry;
  const partner=Object.keys(mergeInto).find(k=>mergeInto[k]===nm);
  if(partner) geometry=topoC.merge(world,[g,find(partner)]);
  else geometry=topoC.feature(world,g).geometry;
  let c=g.id?byNum.get(g.id):null;
  if(nm==='Kosovo') c=wc.find(x=>x.cca3==='UNK');
  let id=c?c.cca3:('X_'+nm.replace(/[^A-Za-z]/g,''));
  if(used.has(id)) throw new Error('dup '+id); used.add(id);
  feats.push({type:'Feature',id,properties:{},geometry,_c:c,_nm:nm});
}
const polylabel=require('polylabel');
const labelSpot=f=>{
  const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
  let best=null,ba=-1;
  for(const p of polys){const a=d3.geoArea({type:'Polygon',coordinates:p});if(a>ba){ba=a;best=p;}}
  let lo=90,hi=-90; for(const pt of best[0]){lo=Math.min(lo,pt[1]);hi=Math.max(hi,pt[1]);}
  const c=Math.max(.15,Math.cos((lo+hi)/2*Math.PI/180));
  const r=polylabel(best.map(ring=>ring.map(([x,y])=>[x*c,y])),0.02);
  return [+(r[0]/c).toFixed(2),+r[1].toFixed(2),+r.distance.toFixed(2)];
};
const meta={};
const largestPolyCentroid=f=>{
  const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
  let best=null,ba=-1;
  for(const p of polys){const gg={type:'Polygon',coordinates:p};const a=d3.geoArea(gg);if(a>ba){ba=a;best=gg;}}
  return d3.geoCentroid(best).map(v=>+v.toFixed(2));
};
for(const f of feats){
  const c=f._c;
  const quiz=!!c&&(c.unMember||EXTRA_QUIZ.has(c.cca3));
  const m={n:c?(NAME_FIX[c.cca3]||c.name.common):f._nm,p:largestPolyCentroid(f)};
  if(c) m.l=labelSpot(f);
  if(quiz){
    m.q=1; m.r=regionOf(c); m.cap=(c.capital||[])[0]||'';
    const alts=new Set([c.name.common,c.name.official,...c.altSpellings.filter(a=>a.length>2),...(MORE_ALTS[c.cca3]||[])]);
    alts.delete(m.n); m.a=[...alts];
  } else if(c){
    // territory: note sovereign where obvious
    m.r=regionOf(c);
  }
  if(f.id==='KIR') m.p=[173,1.42];
  if(f.id==='X_SiachenGlacier') m.n='Siachen Glacier (disputed)';
  if(f.id==='X_IndianOceanTer') m.n='British Indian Ocean Territory';
  meta[f.id]=m;
}
// quiz countries without geometry (point only)
for(const c of wc){
  if((c.unMember||EXTRA_QUIZ.has(c.cca3))&&!meta[c.cca3]){
    meta[c.cca3]={n:NAME_FIX[c.cca3]||c.name.common,p:[c.latlng[1],c.latlng[0]],q:1,r:regionOf(c),cap:(c.capital||[])[0]||'',a:c.altSpellings.filter(a=>a.length>2),pt:1};
    console.log('point-only:',c.name.common);
  }
}
const fc={type:'FeatureCollection',features:feats.map(({type,id,properties,geometry})=>({type,id,properties,geometry}))};
let topo=topoS.topology({countries:fc},1e5);
// graph colouring (classroom wall-map tints)
const G=topo.objects.countries.geometries; const nb=topoC.neighbors(G);
const order=G.map((_,i)=>i).sort((a,b)=>nb[b].length-nb[a].length);
const col=new Array(G.length).fill(-1); let maxc=0;
const count=[0,0,0,0,0,0,0];
for(const i of order){
  const taken=new Set(nb[i].map(j=>col[j]));
  let cands=[0,1,2,3,4].filter(k=>!taken.has(k)); if(!cands.length) cands=[5,6].filter(k=>!taken.has(k));
  cands.sort((a,b)=>count[a]-count[b]); col[i]=cands[0]; count[cands[0]]++; maxc=Math.max(maxc,cands[0]);
}
G.forEach((g,i)=>{meta[g.id].c=col[i];});
let k=0; for(const id in meta){ if(meta[id].c===undefined){meta[id].c=k++%5;} }
console.log('colours used',maxc+1,count);
const out='window.ATLAS='+JSON.stringify({topo,meta})+';';
fs.writeFileSync(require('path').join(__dirname,'..','docs','atlas-data.js'),out);
const q=Object.values(meta).filter(m=>m.q); const by={}; q.forEach(m=>by[m.r]=(by[m.r]||0)+1);
console.log('bytes',out.length,'features',feats.length,'quiz',q.length,by);
console.log(Object.entries(meta).filter(([k,m])=>!m.q).map(([k,m])=>m.n).join(', '));
console.log('MARKERS',Object.entries(meta).filter(([k,m])=>m.q&&m.l&&m.l[2]<0.27).map(([k,m])=>m.n+' '+m.l[2]).join(', '));
console.log(JSON.stringify(meta.NOR),JSON.stringify(meta.CHL),JSON.stringify(meta.VNM));
console.log(q.filter(m=>!m.cap).map(m=>m.n), JSON.stringify(meta.USA), JSON.stringify(meta.CYP).slice(0,200));
