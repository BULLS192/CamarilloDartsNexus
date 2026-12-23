// Proposed vNext policy model. Not a production authorization boundary.
// Assignments and target attributes MUST be derived from trusted server records.
const grants = {
  "owner": [
    "*"
  ],
  "director": [
    "competition.create",
    "competition.configure",
    "registration.manage",
    "bracket.generate",
    "bracket.correct",
    "board.assign",
    "score.submit",
    "result.finalize",
    "result.correct",
    "payout.calculate",
    "payout.approve",
    "manager.assign",
    "team.manage",
    "lineup.submit"
  ],
  "manager": [
    "competition.create",
    "registration.manage",
    "bracket.generate",
    "board.assign",
    "score.submit",
    "payout.calculate"
  ],
  "captain": [
    "team.manage",
    "lineup.submit",
    "score.submit",
    "result.confirm"
  ],
  "player": [
    "registration.self",
    "score.submit",
    "stats.self"
  ],
  "viewer": []
};
export const MATCH_CENTER_ROLES = Object.freeze(Object.keys(grants));
export function canAccess({assignments=[],action,target={},personId=null}={}) {
  if(action==="public.view") return target.published===true;
  if(!personId || !target.organizationId || !action) return false;
  const scopeMatches=a=>{
    if(a.scope==="platform")return a.role==="owner";
    if(a.organizationId!==target.organizationId)return false;
    if(a.scope==="organization")return !["captain","player","owner","viewer"].includes(a.role);
    if(a.scope==="competition")return ["director","manager"].includes(a.role)&&!!a.competitionId&&a.competitionId===target.competitionId;
    if(a.scope==="team")return a.role==="captain"&&!!a.teamId&&a.teamId===target.teamId&&!!a.competitionId&&a.competitionId===target.competitionId;
    if(a.scope==="self")return a.role==="player"&&a.personId===personId;
    return false;
  };
  return assignments.some(a=>{
    if(a.active!==true||a.personId!==personId||!scopeMatches(a))return false;
    const allowed=grants[a.role]||[];
    if(allowed.includes("*"))return true;
    if(!allowed.includes(action))return false;
    if(a.mode&&a.mode!==target.mode)return false;
    if(action==="registration.self"||action==="stats.self")return target.personId===personId;
    if(action==="score.submit"&&["captain","player"].includes(a.role))return Array.isArray(target.authorizedScorerIds)&&target.authorizedScorerIds.includes(personId);
    return true;
  });
}
