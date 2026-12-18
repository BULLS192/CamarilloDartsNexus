import maplibregl from 'maplibre-gl/dist/maplibre-gl-csp.js';
maplibregl.setWorkerUrl('/maplibre-worker.js');
export function streetMap(el,groups,{ready,failed,selected}){
 let map,closed=false,loaded=false,markersAdded=false;
 const stop=()=>{if(closed)return;closed=true;clearTimeout(timer);try{map?.remove();}catch{}};
 const fail=()=>{if(closed)return;stop();failed();};
 const timer=setTimeout(()=>{if(!loaded)fail();},30000);
 try{
 map=new maplibregl.Map({container:el,style:'https://tiles.openfreemap.org/styles/liberty',center:[-95.37,29.76],zoom:9,maxZoom:18,scrollZoom:false,attributionControl:true,transformRequest:url=>({url,credentials:'omit'})});
 map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-left');map.addControl(new maplibregl.ScaleControl({unit:'imperial'}),'bottom-left');
 const addMarkers=()=>{if(closed||markersAdded)return;markersAdded=true;try{const bounds=new maplibregl.LngLatBounds();for(const [i,g] of groups.entries()){const button=document.createElement('button');button.type='button';button.className='street-venue-pin'+(g.exact?'':' area-pin');button.textContent=g.occurrences?String(g.occurrences.length):g.exact?'●':String(g.venues.length);if(g.occurrences){button.style.setProperty('background',g.color,'important');button.style.width='30px';button.style.height='30px';}button.title=g.label+(g.occurrences?' · '+g.occurrences.length+' events':g.exact?'':' (approximate area)');button.setAttribute('aria-label',button.title);button.addEventListener('click',()=>selected(i));const coord=[g.point[1],g.point[0]];bounds.extend(coord);new maplibregl.Marker({element:button}).setLngLat(coord).addTo(map);}if(groups.length===1)map.jumpTo({center:[groups[0].point[1],groups[0].point[0]],zoom:13});else if(groups.length)map.fitBounds(bounds,{padding:55,maxZoom:14,duration:0});}catch{fail();}};
 // Keep the map visible while WebGL paints. Style readiness and actual tile content may arrive independently.
 map.on('styledata',()=>{if(map.isStyleLoaded())addMarkers();});
 map.on('load',()=>{if(closed)return;addMarkers();if(!closed&&!loaded){loaded=true;clearTimeout(timer);ready();}});
 map.on('render',()=>{if(closed||loaded)return;if(map.isStyleLoaded())addMarkers();if(markersAdded&&map.areTilesLoaded()&&map.isStyleLoaded()){loaded=true;clearTimeout(timer);ready();}});
 }catch{fail();}
 return {remove:stop};
}
