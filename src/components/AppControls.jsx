import {useEffect,useState} from 'react';
import {refreshApp,hardRefresh,isIos,isStandalone} from '../services/appRefresh';

export default function AppControls(){
 const [prompt,setPrompt]=useState(null),[installed,setInstalled]=useState(isStandalone()),[note,setNote]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{
  const before=e=>{e.preventDefault();setPrompt(e);};
  const done=()=>{setInstalled(true);setPrompt(null);};
  window.addEventListener('beforeinstallprompt',before);window.addEventListener('appinstalled',done);
  return ()=>{window.removeEventListener('beforeinstallprompt',before);window.removeEventListener('appinstalled',done);};
 },[]);
 const install=async()=>{prompt.prompt();const r=await prompt.userChoice;if(r?.outcome==='accepted')setInstalled(true);setPrompt(null);};
 const update=async()=>{setBusy(true);setNote('Reloading the latest version. Your saved data is not removed.');try{await refreshApp();}catch{setNote('Could not refresh. Close and reopen the app.');setBusy(false);}};
 const hard=async()=>{setBusy(true);setNote('Hard refreshing — clearing cached files and reloading the newest version. Sign-in and saved data stay.');try{await hardRefresh();}catch{setNote('Could not hard refresh. Close and reopen the app.');setBusy(false);}};
 const ios=isIos(navigator.userAgent);
 return <section className="panel app-controls" aria-label="App controls">
  <h2>App on your phone</h2>
  {installed?<p>Installed on this device.</p>:prompt?<button type="button" className="button primary" onClick={install}>Add to phone</button>:ios?<p>On iPhone: tap Share, then Add to Home Screen.</p>:<p>In your browser menu, choose Install app or Add to Home screen.</p>}
  <h3>Update</h3>
  <p className="section-note">Loads the newest dashboard version and your saved data again. It does not pull anything from TrustYou.</p>
  <button type="button" className="button secondary" disabled={busy} onClick={update}>Update dashboard</button>
  <button type="button" className={"button secondary hard-refresh"+(busy?" is-busy":"")} disabled={busy} onClick={hard} title="Clear cached files and reload the newest version">⟳ Hard refresh</button>
  {note&&<p role="status">{note}</p>}
 </section>;
}
