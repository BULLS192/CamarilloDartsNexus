// Native SVG regional map; no remote tiles, Leaflet renderer or browser-specific SVG detection.
const scaleX=Math.cos(30*Math.PI/180);
export function regionalGeometry(geo,groups){
 const project=([lon,lat])=>[lon*scaleX,-lat];
 const pts=groups.map(g=>project([g.point[1],g.point[0]]));
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const width=Math.max(.45,(maxX-minX)*1.26,(maxY-minY)*1.26*2),height=width/2;
 const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
 const p=coord=>{const [x,y]=project(coord);return [(x-cx+width/2)*1000/width,(y-cy+height/2)*500/height];};
 const path=poly=>poly.map(r=>r.map((q,i)=>{const [x,y]=p(q);return (i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)}).join('')+'Z').join('');
 const shapes=geo.features.map(f=>({name:f.properties?.name??'',d:(f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.type==='MultiPolygon'?f.geometry.coordinates:[]).map(path).join('')})).filter(f=>f.d);
 return {shapes,markers:groups.map((g,i)=>{const [x,y]=p([g.point[1],g.point[0]]);return {x,y,i,...g}})};
}
export function mapViewBox(zoom,panX=0,panY=0){const z=Math.max(1,Math.min(8,zoom)),w=1000/z,h=500/z;return [500-w/2+panX,250-h/2+panY,w,h].join(' ');}
