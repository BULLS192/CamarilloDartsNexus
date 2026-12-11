import maplibregl from 'maplibre-gl/dist/maplibre-gl-csp.js';
maplibregl.setWorkerUrl('/maplibre-worker.js');
export function streetMap(el,groups,{ready,failed,selected}){
 let map,closed=false,loaded=false;
 const stop=()=>{if(closed)return;closed=true;clearTimeout(timer);map?.remove();};
 const fail=()=>{if(closed)return;stop();failed();};
 const timer=setTimeout(()=>{if(!loaded)fail();},16000);
 try{
 map=new maplibregl.Map({container:el,style:'https://tiles.openfreemap.org/styles/liberty',center:[-95.37,29.76],zoom:9,maxZoom:18,scrollZoom:false,attributionControl:true,transformRequest:url=>({url,credentials:'omit'})});
 map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-left');
 map.addControl(new maplibregl.ScaleControl({unit:'imperial'}),'bottom-left');
 map.on('error',()=>{if(!loaded)fail();});
 map.on('load',()=>{if(closed)return;try{
 const bounds=new maplibregl.LngLatBounds();
 for(const [i,g] of groups.entries()){const button=document.createElement('button');button.type='button';button.className='street-venue-pin'+(g.exact?'':' area-pin');button.textContent=g.exact?'●':String(g.venues.length);button.title=g.label+(g.exact?'':' (approximate area)');button.setAttribute('aria-label',button.title);button.addEventListener('click',()=>selected(i));const coord=[g.point[1],g.point[0]];bounds.extend(coord);new maplibregl.Marker({element:button}).setLngLat(coord).addTo(map);}
 if(groups.length===1)map.jumpTo({center:[groups[0].point[1],groups[0].point[0]],zoom:13});else if(groups.length)map.fitBounds(bounds,{padding:55,maxZoom:14,duration:0});
 loaded=true;clearTimeout(timer);ready();map.resize();
 }catch{fail();}});
 }catch{fail();}
 return {remove:stop};
}
