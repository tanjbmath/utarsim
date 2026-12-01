import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fromFile } from 'geotiff';
import { bounds, project, inside, extent } from '../src/geography.js';

const [demPath='dem-source.tif', osmPath='osm-source.json'] = process.argv.slice(2);
const { elements } = JSON.parse(await readFile(osmPath,'utf8'));
const nodes = new Map(elements.filter(e=>e.type==='node').map(e=>[e.id,e]));
const ways = new Map(elements.filter(e=>e.type==='way').map(e=>[e.id,e]));
const round = n => Math.round(n*10)/10;
const point = ({lon,lat}) => project(lon,lat).map(round);
const min = project(bounds.west,bounds.north), max = project(bounds.east,bounds.south);
const frame = [...min,...max];
const intersects = ([a,b,c,d]) => c>=min[0]&&a<=max[0]&&d>=min[1]&&b<=max[1];
const selectedTags = (t, keys) => Object.fromEntries(keys.filter(k=>t[k]!==undefined).map(k=>[k,t[k]]));
const vectors = { roads:[], buildings:[], water:[], areas:[], points:[], boundaries:[] };
const roadTypes = new Set(['primary','secondary','tertiary','unclassified','residential','living_street','service','track','footway','path','pedestrian','cycleway','steps','primary_link','secondary_link','tertiary_link']);
const areaTypes = new Set(['parking','motorcycle_parking','bicycle_parking','pitch','sports_centre','park','garden','wood','scrub','forest','recreation_ground','grass','playground','beach','wetland']);
const closedRing = ids => {
  if(ids.length<4 || ids[0]!==ids.at(-1) || !ids.every(id=>nodes.has(id))) return null;
  return ids.slice(0,-1).map(id=>point(nodes.get(id)));
};
function stitch(segments) {
  const remaining=segments.map(ids=>[...ids]), rings=[];
  while(remaining.length){
    const ring=remaining.pop();
    while(ring.at(0)!==ring.at(-1)){
      const end=ring.at(-1), i=remaining.findIndex(ids=>ids.at(0)===end||ids.at(-1)===end);
      if(i<0) break;
      const next=remaining.splice(i,1)[0];
      if(next.at(0)!==end) next.reverse();
      ring.push(...next.slice(1));
    }
    const geometry=closedRing(ring);
    if(geometry) rings.push(geometry);
  }
  return rings;
}
const waterMembers=new Set();
for(const item of elements.filter(e=>e.type==='relation' && e.tags?.type==='multipolygon' && (e.tags.natural==='water'||e.tags.waterway==='riverbank'))){
  const members=item.members.filter(m=>m.type==='way'&&ways.has(m.ref));
  const rings=role=>stitch(members.filter(m=>role==='outer'?m.role!=='inner':m.role==='inner').map(m=>ways.get(m.ref).nodes));
  const outer=rings('outer'), inner=rings('inner');
  if(!outer.length) continue;
  members.forEach(m=>waterMembers.add(m.ref));
  outer.forEach((ring,i)=>{
    if(intersects(extent(ring))) vectors.water.push({id:'r'+item.id+'-'+i,name:item.tags.name,ring,holes:inner.filter(h=>inside(h[0],ring))});
  });
}
for(const [id,{nodes:ids,tags:t}] of ways){
  if(!t) continue;
  const ring=closedRing(ids), path=ids.map(id=>nodes.get(id)).filter(Boolean).map(point);
  if(path.length<2 || !intersects(extent(path))) continue;
  if(roadTypes.has(t.highway)&&t.area!=='yes'&&ids.every(id=>nodes.has(id))) vectors.roads.push({
    id,type:t.highway,points:path,nodes:ids,...selectedTags(t,['name','foot','bridge','access','service'])});
  if(!ring) continue;
  if(t.building&&t.building!=='no') vectors.buildings.push({id,ring,type:t.building,...selectedTags(t,['name','building:levels','height','amenity'])});
  if((t.natural==='water'||t.waterway==='riverbank'||t.leisure==='swimming_pool')&&!waterMembers.has(id)) {
    vectors.water.push({id,ring,name:t.name,holes:[],pool:t.leisure==='swimming_pool'});
  }
  const kind=[t.amenity,t.leisure,t.natural,t.landuse].find(x=>areaTypes.has(x));
  if(kind) vectors.areas.push({id,kind,ring,...selectedTags(t,['name','sport'])});
  if([403049605,702659939,702659940,547215594,702672055,691377824].includes(id)) vectors.boundaries.push({id,ring,name:t.name});
}
for(const [id,n] of nodes){
  const t=n.tags;
  if(t && (t.entrance || t.highway==='bus_stop' || ['bench','bicycle_parking'].includes(t.amenity) || /UTAR .*Gate/.test(t.name||'')) && intersects([...point(n),...point(n)])) {
    vectors.points.push({id,point:point(n),...selectedTags(t,['name','entrance','amenity','highway'])});
  }
}

const file=await fromFile(demPath);
const image=await file.getImage();
const [ox,oy]=image.getOrigin(), [rx,ry]=image.getResolution();
if(rx<=0||ry>=0||image.getGeoKeys().GeographicTypeGeoKey!==4326) throw new Error('Expected the WGS84 north-up Copernicus tile.');
const [x0,y0]=[Math.floor((bounds.west-ox)/rx)-2,Math.floor((bounds.north-oy)/ry)-2];
const [x1,y1]=[Math.ceil((bounds.east-ox)/rx)+3,Math.ceil((bounds.south-oy)/ry)+3];
const [pixels]=await image.readRasters({window:[x0,y0,x1,y1],samples:[0]});
const stride=x1-x0, cols=235, rows=174;
const heights=Array.from({length:cols*rows},(_,index)=>{
  const lon=bounds.west+(bounds.east-bounds.west)*(index%cols)/(cols-1);
  const lat=bounds.north+(bounds.south-bounds.north)*Math.floor(index/cols)/(rows-1);
  const x=(lon-ox)/rx-x0-0.5, y=(lat-oy)/ry-y0-0.5;
  const ix=Math.floor(x), iy=Math.floor(y), a=x-ix,b=y-iy, k=ix+iy*stride;
  const h=[pixels[k],pixels[k+1],pixels[k+stride],pixels[k+stride+1]];
  if(h.some(v=>!Number.isFinite(v)||v<-100)) throw new Error('Missing elevation sample');
  return round(h[0]*(1-a)*(1-b)+h[1]*a*(1-b)+h[2]*(1-a)*b+h[3]*a*b);
});
await file.close();
await mkdir('public/data',{recursive:true});
await writeFile('public/data/osm-kampar.json',JSON.stringify(vectors)+'\n');
await writeFile('public/data/elevation-kampar.json',JSON.stringify({cols,rows,frame,heights})+'\n');
console.log(Object.fromEntries(Object.entries(vectors).map(([k,v])=>[k,v.length])));
console.log(`${cols} x ${rows} surface samples, ${Math.min(...heights)}–${Math.max(...heights)} m`);
