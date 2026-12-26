// Public directory and private lists use different stores. No form data is sent
// to a server. All success indicators follow transaction completion.
export const statuses = ['Saved', 'Applied', 'Accepted', 'In progress', 'Completed', 'Declined'];
const stores = ['applications', 'bookmarks', 'directory', 'settings'];
let db;
const temporary = Object.fromEntries(stores.map(key => [key, new Map()]));
const legacyKey = 'gsb-apps';
const backupType = 'globalskill-bridge';
export const warnings = [];

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('globalskill-bridge', 1);
    request.onupgradeneeded = () => {
      const connection = request.result;
      const apps = connection.createObjectStore('applications', {keyPath:'id'});
      apps.createIndex('status','status');
      apps.createIndex('updated','updated');
      connection.createObjectStore('bookmarks', {keyPath:'id'});
      const directory = connection.createObjectStore('directory', {keyPath:'id'});
      directory.createIndex('area','area');
      directory.createIndex('skills','skills',{multiEntry:true});
      connection.createObjectStore('settings', {keyPath:'id'});
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Close other tabs and reload.'));
  });
}

function readAll(store) {
  if (!db) return Promise.resolve([...temporary[store].values()]);
  return new Promise((resolve,reject) => {
    const tx = db.transaction(store);
    const read = tx.objectStore(store).getAll();
    tx.oncomplete = () => resolve(read.result);
    tx.onabort = () => reject(tx.error);
  });
}

// The same operations back the explicit session-only mode if storage is disabled.
function write(operations) {
  if (!operations.length) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (!db) {
      for (const [name, method, value] of operations) {
        const map = temporary[name];
        if (method === 'put') map.set(value.id, value);
        if (method === 'delete') map.delete(value);
        if (method === 'clear') map.clear();
      }
      resolve();
      return;
    }
    const tx = db.transaction([...new Set(operations.map(row=>row[0]))], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('Write cancelled.'));
    try {
      for (const [name, method, value] of operations) {
        const store = tx.objectStore(name);
        if (method === 'clear') store.clear();
        else store[method](value);
      }
    } catch(error) {
      tx.abort();
      reject(error);
    }
  });
}

function text(value, max, required=false) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    throw new Error('A required field is missing or invalid.');
  }
  return value.trim();
}

const validId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,89}$/.test(id);

export function safeLink(value) {
  if (!value) return '';
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 2048) {
    throw new Error('Only HTTPS links without embedded credentials are supported.');
  }
  return url.href;
}

export function application(row) {
  if (!row || !validId(row.id) || !statuses.includes(row.status) ||
      !Number.isSafeInteger(row.updated) || row.updated < 0 || row.updated > 8640000000000000) {
    throw new Error('Invalid application.');
  }
  const due = text(row.due,10);
  if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || new Date(due).toISOString().slice(0,10)!==due)) {
    throw new Error('Invalid date.');
  }
  return {
    id:row.id, title:text(row.title,160,true), organisation:text(row.organisation,140),
    url:safeLink(text(row.url,2048)), status:row.status, notes:text(row.notes,1500),
    due, updated:row.updated
  };
}

function bookmark(row) {
  if (!row || !validId(row.id)) throw new Error('Invalid bookmark.');
  return {id:row.id,title:text(row.title,160,true),organisation:text(row.organisation,140,true),
    url:safeLink(text(row.url,2048,true))};
}

export function parseBackup(raw) {
  const data = JSON.parse(raw);
  if (data?.type !== backupType || data?.version !== 1 ||
      !Array.isArray(data.applications) || !Array.isArray(data.bookmarks)) {
    throw new Error('Unsupported backup.');
  }
  const backup = {applications:data.applications.map(application), bookmarks:data.bookmarks.map(bookmark)};
  for (const rows of Object.values(backup)) {
    if (new Set(rows.map(row=>row.id)).size !== rows.length) throw new Error('Duplicate records.');
  }
  return backup;
}

export const saveApplication = row => write([['applications','put',application(row)]]);
export const deleteApplication = id => write([['applications','delete',id]]);
export const changeBookmark = (project,save) => write([save ?
  ['bookmarks','put',bookmark(project)] : ['bookmarks','delete',project.id]]);

export async function lists() {
  const [applications,bookmarks] = await Promise.all([readAll('applications'),readAll('bookmarks')]);
  applications.sort((a,b)=>b.updated-a.updated);
  return {applications,bookmarks};
}

export async function backupFile() {
  const data = {type:backupType,version:1,created:new Date().toISOString(), ...await lists()};
  return new Blob([JSON.stringify(data,null,2)], {type:'application/json'});
}

// Preserve any current entries by default. Merge both lists in one transaction,
// even if another tab is open or a write fails partway through.
export async function restore(data, replaceMatches=false) {
  if (!db) {
    const rows = [];
    for (const name of ['applications','bookmarks']) {
      for (const row of data[name]) {
        if (replaceMatches || !temporary[name].has(row.id)) rows.push([name,'put',row]);
      }
    }
    await write(rows);
    return rows.length;
  }
  return new Promise((resolve,reject) => {
    const tx = db.transaction(['applications','bookmarks'],'readwrite');
    let count = 0;
    tx.oncomplete = () => resolve(count);
    tx.onabort = () => reject(tx.error);
    for (const name of ['applications','bookmarks']) {
      const store = tx.objectStore(name);
      for (const row of data[name]) {
        const read = store.getKey(row.id);
        read.onsuccess = () => {
          if (replaceMatches || read.result === undefined) {
            store.put(row);
            count++;
          }
        };
      }
    }
  });
}

export async function clearLists() {
  await write([['applications','clear'],['bookmarks','clear']]);
  try { localStorage.removeItem(legacyKey); } catch { /* Access may be blocked. */ }
}

async function migrate() {
  let legacy;
  try { legacy = localStorage.getItem(legacyKey); } catch { return; }
  if (!legacy) return;
  try {
    const old = JSON.parse(legacy);
    if (!Array.isArray(old)) throw new Error();
    const rows = await Promise.all(old.map(async (entry,i) => {
      const identity = new TextEncoder().encode(JSON.stringify([i,entry.role]));
      const digest = await crypto.subtle.digest('SHA-256', identity);
      const key = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,'0')).join('');
      return application({id:'legacy-'+key, status:entry.status, title:entry.role,
        organisation:'', url:'', notes:'', due:'', updated:Date.now()-i});
    }));
    await restore({applications:rows,bookmarks:[]});
    if (db && localStorage.getItem(legacyKey) === legacy) localStorage.removeItem(legacyKey);
  } catch {
    warnings.push('Some older tracker data could not be imported. The original copy is still in your browser.');
  }
}

export async function start() {
  try { db = await openDatabase(); }
  catch {
    warnings.push('Your browser blocked device storage. Changes last only for this visit. Download a backup before leaving.');
  }
  await migrate();
  const [previous,settings] = await Promise.all([readAll('directory'),readAll('settings')]);
  const result = {catalogue:previous, ...await lists()};
  try {
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),10000);
    let response;
    try {
      response = await fetch('./db/catalog.json',{cache:'no-cache',credentials:'omit',signal:controller.signal});
    } finally { clearTimeout(timeout); }
    if (!response.ok) throw new Error();
    const {version,opportunities} = await response.json();
    if (!Array.isArray(opportunities) || !opportunities.length || !version) throw new Error();
    for (const role of opportunities) {
      bookmark(role);
      if (!Array.isArray(role.skills) || typeof role.summary !== 'string') throw new Error();
    }
    if (settings.find(x=>x.id==='edition')?.version !== version || previous.length !== opportunities.length) {
      try {
        await write([['directory','clear'], ...opportunities.map(row=>['directory','put',row]),
          ['settings','put',{id:'edition',version}]]);
      } catch {
        warnings.push('The directory could not be cached. Check available space before saving.');
      }
      result.catalogue = opportunities;
    }
  } catch {
    warnings.push(previous.length ? 'Showing the last directory stored on this device.' :
      'The directory is unavailable. Reload to try again. Your tracker can still be used.');
  }
  result.catalogue.sort((a,b)=>a.rank-b.rank);
  return result;
}
