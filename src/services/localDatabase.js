let opening;
function open(){return opening??=new Promise((resolve,reject)=>{const r=indexedDB.open('saad-workspace-offline-v1',1);r.onupgradeneeded=()=>{r.result.createObjectStore('documents',{keyPath:'uid'});r.result.createObjectStore('outbox',{keyPath:'id',autoIncrement:true}).createIndex('uid','uid');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>{opening=null;reject(r.error);};});}
const value=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const done=t=>new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('Local storage transaction aborted'));});
function apply(doc,op){let copy=structuredClone(doc||{});const keys=op.path.split('/').slice(2);if(!keys.length)return op.method==='update'?{...copy,...op.data}:structuredClone(op.data);let target=copy;for(const k of keys.slice(0,-1))target=target[k]??={};const k=keys.at(-1);target[k]=op.method==='update'?{...target[k],...op.data}:structuredClone(op.data);return copy;}
export async function cachedDocument(uid){const db=await open();return (await value(db.transaction('documents').objectStore('documents').get(uid)))?.data||null;}
export async function pendingWrites(uid){const db=await open();return value(db.transaction('outbox').objectStore('outbox').index('uid').getAll(uid));}
export async function enqueueWrite(uid,path,method,data){const db=await open(),t=db.transaction(['documents','outbox'],'readwrite'),complete=done(t),store=t.objectStore('documents'),doc=await value(store.get(uid));const op={uid,path,method,data:structuredClone(data),createdAt:new Date().toISOString()};store.put({uid,data:apply(doc?.data,op)});t.objectStore('outbox').add(op);await complete;}
export async function acknowledgeWrite(id){const db=await open(),t=db.transaction('outbox','readwrite'),complete=done(t);t.objectStore('outbox').delete(id);await complete;}
export async function cacheRemoteDocument(uid,doc){const db=await open(),t=db.transaction(['documents','outbox'],'readwrite'),complete=done(t);const queue=await value(t.objectStore('outbox').index('uid').getAll(uid));let merged=doc||{};for(const op of queue)merged=apply(merged,op);t.objectStore('documents').put({uid,data:merged});await complete;return merged;}

// Removes this account's cached copy of its data from the browser, but only when
// nothing is waiting to sync. Unsynced writes are never discarded: they stay until
// they reach Firebase, and the cache is cleared on a later sign-out.
export async function clearLocalPrivateData(uid){const db=await open(),pending=(await pendingWrites(uid)).length;if(pending)return {cleared:false,pending};const t=db.transaction('documents','readwrite'),complete=done(t);t.objectStore('documents').delete(uid);await complete;return {cleared:true,pending:0};}
