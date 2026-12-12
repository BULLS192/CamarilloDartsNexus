// Build a small, local county boundary layer from U.S. Census 2017 cartographic data.
import {readFileSync,writeFileSync} from 'node:fs';
import {feature} from 'topojson-client';
const atlas=JSON.parse(readFileSync(new URL('./node_modules/us-atlas/counties-10m.json',import.meta.url),'utf8'));
const counties=feature(atlas,atlas.objects.counties).features.filter(f=>String(f.id).startsWith('48')||String(f.id).startsWith('22'));
if(!counties.some(f=>String(f.id)==='48201')||!counties.some(f=>String(f.id)==='48167'))throw Error('Regional basemap is missing Harris or Galveston County');
writeFileSync(new URL('./regional-map.generated.json',import.meta.url),JSON.stringify({type:'FeatureCollection',features:counties}));
