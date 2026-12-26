import test from 'node:test';
import assert from 'node:assert/strict';
import {canTransition,escapeHtml,seed} from '../src/model.js';
test('participant lifecycle and review boundaries',()=>{
 assert.equal(canTransition('active','completed',false,true),true);
 assert.equal(canTransition('completed','pending',false,true),true);
 assert.equal(canTransition('rejected','pending',false,true),true);
 assert.equal(canTransition('pending','approved',false,true),false);
 assert.equal(canTransition('pending','approved',true,false),true);
 assert.equal(canTransition('pending','rejected',true,false),true);
 assert.equal(canTransition('active','completed',false,false),false);
 assert.equal(canTransition('approved','pending',true,true),false);
});
test('user text is escaped before HTML interpolation',()=>{
 assert.equal(escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
});
test('demo has consistent contract references and unique ids',()=>{
 const records=seed();assert.equal(new Set(records.map(r=>r.id)).size,records.length);
 for(const r of records.filter(r=>r.kind==='report'))assert.ok(records.some(c=>c.kind==='contract'&&c.id===r.data.contractId));
});
