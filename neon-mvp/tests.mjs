import test from 'node:test';import assert from 'node:assert/strict';import {validateWorkspace} from './validation.mjs';
const fresh=()=>({version:1,org:'SCD',mode:'Tournament',events:[],series:{},boards:{},selected:null});
test('empty scoped workspace',()=>assert.equal(validateWorkspace(fresh(),'SCD'),true));
test('deny other organization',()=>assert.equal(validateWorkspace(fresh(),'TDT'),false));
test('deny foreign event',()=>assert.equal(validateWorkspace({...fresh(),events:[{org:'TDT'}]},'SCD'),false));
test('deny cross-org board state',()=>assert.equal(validateWorkspace({...fresh(),boards:{TDT:[1]}},'SCD'),false));
test('deny cross-org series',()=>assert.equal(validateWorkspace({...fresh(),series:{'TDT|Series':1}},'SCD'),false));
test('deny unknown selected event',()=>assert.equal(validateWorkspace({...fresh(),selected:'x'},'SCD'),false));
