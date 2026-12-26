// Run with node --test store.test.mjs (Node 22.7+). Test only synthetic records.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as store from './store.js';

const row = {
  id:'custom-example', title:'Volunteer tutor', organisation:'Study group', url:'https://example.org/',
  status:'Applied', notes:'Bring notes & questions.', due:'2027-01-10', updated:123
};
const {opportunities} = JSON.parse(await readFile(new URL('./db/catalog.json',import.meta.url)));
const backup = { type:'globalskill-bridge',version:1,applications:[row],bookmarks:[opportunities[0]] };

test('public records have HTTPS links and two skills, and each can be bookmarked',()=>{
  assert.ok(opportunities.length>0);
  for(const item of opportunities) {
    assert.equal(item.skills.length,2);
    const parsed=store.parseBackup(JSON.stringify({...backup, bookmarks:[item]}));
    assert.equal(parsed.bookmarks[0].id,item.id);
    assert.ok(parsed.bookmarks[0].url.startsWith('https://'));
  }
});
test('invalid records reject the whole backup before any changes',()=>{
  for (const change of [{title:'  '},{url:'http://example.org/'},{url:'data:text/plain,example'},
    {url:'https://user@example.org'},{status:'unknown'},{due:'2027-02-29'},{updated:-1}]) {
    assert.throws(()=>store.parseBackup(JSON.stringify({...backup,applications:[row,{...row,id:'other',...change}]})));
  }
  assert.throws(()=>store.parseBackup(JSON.stringify({...backup,applications:[row,row]})));
  assert.throws(()=>store.parseBackup(JSON.stringify({...backup,version:3})));
  assert.throws(()=>store.parseBackup('[]'));
  assert.throws(()=>store.parseBackup('broken'));
});
test('session store supports export, fresh restore, conflict handling and deletion',async()=>{
  await store.saveApplication(row);
  await store.changeBookmark(opportunities[0],true);
  const backup=store.parseBackup(await (await store.backupFile()).text());
  assert.deepEqual(backup,await store.lists());
  await store.clearLists();
  assert.deepEqual(await store.lists(),{applications:[],bookmarks:[]});
  assert.equal(await store.restore(backup),2);
  await store.saveApplication({...row,status:'Accepted'});
  assert.equal(await store.restore(backup),0);
  assert.equal((await store.lists()).applications[0].status,'Accepted');
  assert.equal(await store.restore(backup,true),2);
  assert.deepEqual(await store.lists(),backup);
  await store.deleteApplication(row.id);
  assert.equal((await store.lists()).applications.length,0);
  assert.equal((await store.lists()).bookmarks.length,1);
  await store.changeBookmark(opportunities[0],false);
  assert.equal((await store.lists()).bookmarks.length,0);
});
