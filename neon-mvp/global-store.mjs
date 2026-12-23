import {isDeepStrictEqual as same} from 'node:util';
import {mergeLegacyLocations,sharedBoardKeys} from './global-locations.mjs';
// Lock the one directory row before any workspace write/score command, including first migration.
export async function lockGlobal(db){
 const {rows:[g]}=await db.query('SELECT revision::text,locations FROM nexus_mvp.global_locations WHERE singleton=true FOR UPDATE');
 if(!g)throw Error('Global locations migration not installed');
 if(Number(g.revision)>0)return {revision:Number(g.revision),locations:g.locations};
 const {rows}=await db.query('SELECT state FROM nexus_mvp.workspaces ORDER BY organization_id FOR UPDATE');
 const locations=mergeLegacyLocations(rows.map(r=>r.state),same);
 await db.query('UPDATE nexus_mvp.global_locations SET revision=1,locations=$1::jsonb,updated_at=now() WHERE singleton=true',[JSON.stringify(locations)]);
 await db.query('INSERT INTO nexus_mvp.global_location_history(revision,locations) VALUES(1,$1::jsonb)',[JSON.stringify(locations)]);
 return {revision:1,locations};
}
export async function bookings(db,except=null){
 const {rows}=await db.query("SELECT e->>'locationId' AS \"locationId\",(m->>'board')::integer AS board FROM nexus_mvp.workspaces w CROSS JOIN LATERAL jsonb_array_elements(w.state->'events') e CROSS JOIN LATERAL jsonb_array_elements(e->'matches') m WHERE e->>'locationId' IS NOT NULL AND e->>'locationId'<>'' AND m->>'board' IS NOT NULL AND (m->'result' IS NULL OR m->'result'='null'::jsonb) AND ($1::uuid IS NULL OR w.organization_id<>$1)",[except]);
 return rows;
}
export async function changeGlobal(db,g,locations,actor,org){
 const revision=g.revision+1,data=JSON.stringify(locations);
 await db.query('UPDATE nexus_mvp.global_locations SET revision=$1,locations=$2::jsonb,updated_by=$3,updated_at=now() WHERE singleton=true',[revision,data,actor]);
 await db.query('INSERT INTO nexus_mvp.global_location_history(revision,locations,actor_id,organization_id) VALUES($1,$2::jsonb,$3,$4)',[revision,data,actor,org]);
 return {revision,locations};
}
export async function directoryMeta(db,g,org){return {locationRevision:g.revision,reservedBoards:sharedBoardKeys(await bookings(db,org))};}
