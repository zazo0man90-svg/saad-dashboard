import 'fake-indexeddb/auto';
import {describe,it,expect} from 'vitest';
import {enqueueWrite,pendingWrites,acknowledgeWrite,cachedDocument,cacheRemoteDocument,clearLocalPrivateData} from '../src/services/localDatabase';

describe('clearLocalPrivateData',()=>{
 it('keeps the cached data while writes are still waiting to sync',async()=>{
  await cacheRemoteDocument('u1',{workspace:{note:'private'}});
  await enqueueWrite('u1','users/u1/workspace/draft','set',{a:1});
  const r=await clearLocalPrivateData('u1');
  expect(r).toEqual({cleared:false,pending:1});
  expect((await cachedDocument('u1')).workspace.draft).toEqual({a:1});
 });
 it('clears the cached copy once everything has synced',async()=>{
  const [op]=await pendingWrites('u1');
  await acknowledgeWrite(op.id);
  expect(await clearLocalPrivateData('u1')).toEqual({cleared:true,pending:0});
  expect(await cachedDocument('u1')).toBeNull();
 });
 it('only touches the signed-out account',async()=>{
  await cacheRemoteDocument('u2',{x:1});await cacheRemoteDocument('u3',{y:2});
  await clearLocalPrivateData('u2');
  expect(await cachedDocument('u2')).toBeNull();
  expect(await cachedDocument('u3')).toEqual({y:2});
 });
});
