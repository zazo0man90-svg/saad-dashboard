// @vitest-environment jsdom
import {describe,it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup,waitFor,act} from '@testing-library/react';
import AppControls from '../src/components/AppControls';
import {refreshApp} from '../src/services/appRefresh';

afterEach(cleanup);
describe('refreshApp',()=>{
 it('deletes only this app caches, unregisters workers, reloads, and touches no data stores',async()=>{
  const deleted=[];const unreg=vi.fn(),reload=vi.fn();
  const caches={keys:async()=>['saad-workspace-abc','other-site','saad-workspace-old'],delete:async k=>{deleted.push(k);}};
  const serviceWorker={getRegistrations:async()=>[{unregister:unreg}]};
  const idb=vi.fn();globalThis.indexedDB={deleteDatabase:idb};
  const r=await refreshApp({caches,serviceWorker,reload});
  expect(deleted).toEqual(['saad-workspace-abc','saad-workspace-old']);
  expect(unreg).toHaveBeenCalledOnce();expect(reload).toHaveBeenCalledOnce();
  expect(r.removedCaches).toBe(2);expect(idb).not.toHaveBeenCalled();delete globalThis.indexedDB;
 });
});
describe('AppControls',()=>{
 it('shows the browser-menu fallback when no native install prompt exists',()=>{
  render(<AppControls/>);
  expect(screen.getByText(/Install app or Add to Home screen/)).toBeTruthy();
  expect(screen.queryByRole('button',{name:'Add to phone'})).toBeNull();
 });
 it('shows Add to phone after beforeinstallprompt and triggers the native prompt',async()=>{
  render(<AppControls/>);
  const ev=new Event('beforeinstallprompt',{cancelable:true});ev.prompt=vi.fn();ev.userChoice=Promise.resolve({outcome:'accepted'});
  act(()=>{window.dispatchEvent(ev);});
  expect(ev.defaultPrevented).toBe(true);
  fireEvent.click(await screen.findByRole('button',{name:'Add to phone'}));
  expect(ev.prompt).toHaveBeenCalledOnce();
  await screen.findByText('Installed on this device.');
 });
 it('shows iPhone steps on iOS',()=>{
  const spy=vi.spyOn(navigator,'userAgent','get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');
  render(<AppControls/>);
  expect(screen.getByText(/tap Share, then Add to Home Screen/)).toBeTruthy();spy.mockRestore();
 });
 it('Update dashboard calls the refresh and says data is kept',async()=>{
  const reload=vi.fn();const loc=window.location;
  Object.defineProperty(window,'location',{value:{...loc,reload},writable:true,configurable:true});
  render(<AppControls/>);
  fireEvent.click(screen.getByRole('button',{name:'Update dashboard'}));
  await waitFor(()=>expect(reload).toHaveBeenCalled());
  expect(screen.getByRole('status').textContent).toContain('saved data is not removed');
  Object.defineProperty(window,'location',{value:loc,writable:true,configurable:true});
 });
});
