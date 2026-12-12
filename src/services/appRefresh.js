// App update / refresh. Removes only this app's cached app-shell files and the
// service worker registration, then reloads, so the newest published version
// loads. It does NOT touch IndexedDB, Firebase data, sign-in or any TrustYou
// data, and it never starts a TrustYou pull.
export const CACHE_PREFIX='saad-workspace-';
export async function refreshApp(env={}){
 const cacheApi=env.caches??globalThis.caches;
 const sw=env.serviceWorker??globalThis.navigator?.serviceWorker;
 const reload=env.reload??(()=>globalThis.location.reload());
 let removed=0;
 if(cacheApi){for(const key of await cacheApi.keys()){if(key.startsWith(CACHE_PREFIX)){await cacheApi.delete(key);removed++;}}}
 if(sw?.getRegistrations){for(const reg of await sw.getRegistrations())await reg.unregister();}
 reload();
 return {removedCaches:removed};
}
export const isIos=ua=>/iPad|iPhone|iPod/.test(ua)||(/Macintosh/.test(ua)&&typeof document!=='undefined'&&'ontouchend' in document);
export const isStandalone=()=>globalThis.matchMedia?.('(display-mode: standalone)').matches||globalThis.navigator?.standalone===true;
