// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';import {render,screen,waitFor,fireEvent,cleanup} from '@testing-library/react';import App from '../src/App';
import {HOTELS,PERIODS,SOURCES,composeCSV} from '../src/services/trustYouHistory';
const state=vi.hoisted(()=>({user:null,saveUserData:vi.fn(),getDashboardPrefs:vi.fn(),saveDashboardPrefs:vi.fn(),getWorkspaceData:vi.fn(),saveWorkspaceData:vi.fn(),getTrustYouMetrics:vi.fn(),saveTrustYouMetrics:vi.fn(),getTrustYouHistory:vi.fn(),saveTrustYouHistory:vi.fn(),connectGithub:vi.fn()}));
vi.mock('../src/services/firebase',()=>({auth:{},onAuthStateChanged:(a,cb)=>{cb(state.user);return()=>{};},signOut:vi.fn(),sendEmailVerification:vi.fn(),firebaseError:''}));vi.mock('../src/services/auth',()=>({connectGithub:state.connectGithub,authErrorMessage:e=>e.message}));vi.mock('../src/services/database',()=>({dbUtils:state}));vi.mock('../src/services/sync',()=>({startSync:()=>()=>{},subscribeSync:cb=>{cb({state:'offline',pending:0});return()=>{};},flushSync:vi.fn()}));
afterEach(cleanup);beforeEach(()=>{vi.clearAllMocks();sessionStorage.clear();localStorage.clear();state.user={uid:'email-user',email:'user@example.com',displayName:'',photoURL:'',emailVerified:false};state.saveUserData.mockResolvedValue({success:true});state.getDashboardPrefs.mockResolvedValue({success:true,data:null});state.saveDashboardPrefs.mockResolvedValue({success:true,queued:true});state.getWorkspaceData.mockResolvedValue({success:true,data:null});state.saveWorkspaceData.mockResolvedValue({success:true,queued:true});state.getTrustYouMetrics.mockResolvedValue({success:true,data:null});state.saveTrustYouMetrics.mockResolvedValue({success:true,queued:true});state.getTrustYouHistory.mockResolvedValue({success:true,data:null});state.saveTrustYouHistory.mockResolvedValue({success:true,queued:true});});
it('allows email users to access the dashboard and save settings without GitHub',async()=>{window.history.replaceState({},'','/');render(<App/>);expect(await screen.findByRole('heading',{name:/Welcome back/})).toBeTruthy();await waitFor(()=>expect(state.saveUserData).toHaveBeenCalled());fireEvent.click(screen.getByRole('link',{name:'Settings',exact:true}));fireEvent.change(screen.getByLabelText('Workspace name'),{target:{value:'My workspace'}});fireEvent.click(screen.getByRole('button',{name:'Save Settings'}));await waitFor(()=>expect(state.saveDashboardPrefs).toHaveBeenCalledWith('email-user',{siteTitle:'My workspace',adminEmail:'zazo0man90@gmail.com'}));expect(await screen.findByText('My workspace',{selector:'.workspace-picker strong'})).toBeTruthy();});
it('keeps the workspace available after cancelling GitHub linking',async()=>{window.history.replaceState({},'','/repositories');state.connectGithub.mockRejectedValue(new Error('Sign-in was closed'));render(<App/>);fireEvent.click(await screen.findByRole('button',{name:'Connect GitHub',exact:true}));expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.getByRole('heading',{name:'Repositories'})).toBeTruthy();expect(screen.getByRole('button',{name:'Connect GitHub',exact:true}).disabled).toBe(false);});
it('opens every demo menu and saves projects locally',async()=>{state.user=null;window.history.replaceState({},'','/');render(<App/>);fireEvent.click(await screen.findByRole('button',{name:/Explore the demo workspace/}));await screen.findByRole('heading',{name:/Welcome back/});for(const label of ['Projects','Skills','Repositories','Activity','Analytics','Team','Integrations','Settings','Administration']){fireEvent.click(screen.getByRole('link',{name:label,exact:true}));expect(await screen.findByRole('heading',{name:label,exact:true})).toBeTruthy();}fireEvent.click(screen.getByRole('link',{name:'Projects',exact:true}));fireEvent.click(screen.getByRole('button',{name:/New project/}));fireEvent.change(screen.getByLabelText('Project name'),{target:{value:'My next idea'}});fireEvent.click(screen.getByRole('button',{name:'Save project'}));expect(await screen.findByRole('heading',{name:'My next idea'})).toBeTruthy();expect(JSON.parse(localStorage.getItem('saad-demo-workspace')).projects.some(p=>p.name==='My next idea')).toBe(true);expect(state.saveWorkspaceData).not.toHaveBeenCalled();});
it('requires verification of the fixed owner email before exposing administration',async()=>{state.user={uid:'owner',email:'zazo0man90@gmail.com',emailVerified:false};window.history.replaceState({},'','/admin');render(<App/>);expect(await screen.findByText(/Verify your email to unlock/)).toBeTruthy();expect(screen.queryByRole('link',{name:'Administration'})).toBeNull();expect(await screen.findByRole('heading',{name:/Welcome back/})).toBeTruthy();});

it('persists demo skill favorites and editable briefs locally',async()=>{
 state.user=null;window.history.replaceState({},'','/skills');const first=render(<App/>);
 fireEvent.click(await screen.findByRole('button',{name:/Explore the demo workspace/}));
 fireEvent.click(await screen.findByRole('button',{name:'Save Revenue Management',exact:true}));
 await waitFor(()=>expect(JSON.parse(localStorage.getItem('saad-demo-workspace')).skillFavorites).toContain('revenue-management'));
 fireEvent.click(screen.getAllByRole('button',{name:/Create brief/})[0]);
 fireEvent.change(screen.getByLabelText('Property name'),{target:{value:'Marina Hotel'}});fireEvent.change(screen.getByLabelText('What do you want to achieve?'),{target:{value:'Review next month’s rates'}});fireEvent.click(screen.getByRole('button',{name:/Save project brief/}));
 expect(await screen.findByRole('heading',{name:'Marina Hotel · Revenue Management'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:/Hotel operations Marina Hotel · Revenue Management/}));
 fireEvent.click(screen.getByText('Hotel skill brief',{selector:'summary'}));
 expect(screen.getByLabelText('Prepared brief').value).toContain('Review next month’s rates');
 fireEvent.change(screen.getByLabelText('Prepared brief'),{target:{value:'Updated brief for the hotel'}});fireEvent.click(screen.getByRole('button',{name:'Save project'}));
 await waitFor(()=>expect(JSON.parse(localStorage.getItem('saad-demo-workspace')).projects.find(p=>p.skillId==='revenue-management').brief).toBe('Updated brief for the hotel'));
 expect(state.saveWorkspaceData).not.toHaveBeenCalled();
 first.unmount();render(<App/>);fireEvent.click(await screen.findByRole('link',{name:'Skills',exact:true}));expect(await screen.findByRole('button',{name:'Remove Revenue Management from saved skills'})).toBeTruthy();
});

it('queues real-account favorites through the existing workspace storage',async()=>{
 window.history.replaceState({},'','/skills');render(<App/>);fireEvent.click(await screen.findByRole('button',{name:'Save Revenue Management',exact:true}));
 await waitFor(()=>expect(state.saveWorkspaceData).toHaveBeenCalledWith('email-user',expect.objectContaining({skillFavorites:['revenue-management']})));
 expect(await screen.findByRole('button',{name:'Remove Revenue Management from saved skills'})).toBeTruthy();
});

it.each(['signed-in', 'demo'])('shows TrustYou Automation in the %s Projects workspace', async mode => {
 window.history.replaceState({}, '', '/projects');
 if (mode === 'demo') state.user = null;
 render(<App/>);
 if (mode === 'demo') {
  fireEvent.click(await screen.findByRole('button', {name: /Explore the demo workspace/}));
 }
 const card = await screen.findByRole('link', {name: /TrustYou Automation/});
 expect(card.getAttribute('href')).toBe('https://github.com/zazo0man90-svg/trustyou-automation/actions');
});

it('previews an official report and saves only after confirmation to the signed-in account',async()=>{
 window.history.replaceState({},'','/analytics');render(<App/>);
 fireEvent.click(await screen.findByText('Legacy YTD import and saved figures',{selector:'summary'}));
 await screen.findByText('No official snapshot has been imported.');
 fireEvent.change(screen.getByLabelText('Report end date (Dubai)'),{target:{value:'2025-11-04'}});
 fireEvent.change(screen.getByLabelText('TrustYou KPI table'),{target:{value:'Hotel,RPS,Reviews,Response Rate,Booking.com /10,Tripadvisor /5\nSample Hotel,87.5,17,41%,8.5,'}});
 fireEvent.click(screen.getByRole('button',{name:'Preview import'}));
 expect(await screen.findByRole('rowheader',{name:'Sample Hotel'})).toBeTruthy();
 expect(state.saveTrustYouMetrics).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Save official snapshot'}));
 await waitFor(()=>expect(state.saveTrustYouMetrics).toHaveBeenCalledWith('email-user',expect.objectContaining({
  source:'TrustYou CXP Analytics',from:'2025-01-01',through:'2025-11-04',hotels:[{hotel:'Sample Hotel',rps:87.5,reviews:17,responseRate:41,booking:8.5,tripadvisor:null}]
 })));
 expect(state.saveWorkspaceData).not.toHaveBeenCalled();
});


it('imports a complete history snapshot once and filters it without refetching TrustYou',async()=>{
 window.history.replaceState({},'','/analytics');render(<App/>);
 await screen.findByText('No historical snapshots saved yet.');
 const through='2026-01-08';
 const rows=HOTELS.flatMap(hotel=>PERIODS.flatMap(period=>SOURCES.map((source,i)=>({
  through,start:'2026-01-01',hotel,period,source,rps:85,reviews:i?1:15,surveys:i?null:6,nps:i?null:-10,npsResponses:i?null:5,responseRate:40
 }))));
 const csv=composeCSV(rows);
 fireEvent.change(screen.getByLabelText('Official KPI CSV'),{target:{files:[{size:csv.length,text:async()=>csv}]}});
 const save=await screen.findByRole('button',{name:'Save snapshot to history'});
 expect(state.saveTrustYouHistory).not.toHaveBeenCalled();
 fireEvent.click(save);
 await waitFor(()=>expect(state.saveTrustYouHistory).toHaveBeenCalledWith('email-user',expect.any(String),expect.objectContaining({through,version:1})));
 const area=screen.getByRole('region',{name:'TrustYou History'});
 await waitFor(()=>expect(area.textContent).toContain('Showing 6 saved rows'));
 fireEvent.change(screen.getByLabelText('Hotel',{selector:'#ty-history-hotel'}),{target:{value:HOTELS[0]}});
 fireEvent.change(screen.getByLabelText('Period',{selector:'#ty-history-period'}),{target:{value:'YTD'}});
 fireEvent.change(screen.getByLabelText('Metric',{selector:'#ty-history-metric'}),{target:{value:'nps'}});
 expect(area.textContent).toContain('Showing 1 saved rows');
 expect(area.textContent).toContain('-10.00');
 expect(area.textContent).not.toContain('85.00');
 const columnLabels=[...area.querySelectorAll('th[scope="col"]')].map(cell=>cell.textContent);
 expect(columnLabels.slice(-3)).toEqual(['Reviews','NPS','NPS responses']);
 fireEvent.change(screen.getByLabelText('Metric',{selector:'#ty-history-metric'}),{target:{value:'rps'}});
 expect([...area.querySelectorAll('th[scope="col"]')].map(cell=>cell.textContent).slice(-2)).toEqual(['RPS','Reviews']);
 const savedURL=URL.createObjectURL, revokedURL=URL.revokeObjectURL;
 const create=vi.fn(()=> 'blob:trustyou-excel');
 const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(){
  expect(this.download).toBe('trustyou-'+through+'.xlsx');
 });
 try{
  URL.createObjectURL=create;URL.revokeObjectURL=vi.fn();
  fireEvent.click(screen.getByRole('button',{name:'Download Excel'}));
  expect(create).toHaveBeenCalledOnce();
  expect(create.mock.calls[0][0].type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  expect(click).toHaveBeenCalledOnce();
 }finally{click.mockRestore();URL.createObjectURL=savedURL;URL.revokeObjectURL=revokedURL;}
 // PDF export of the same filtered selection (RPS + Reviews, Mercure YTD)
 const pdfCreate=vi.fn(()=> 'blob:trustyou-pdf');
 const pdfClick=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(){
  expect(this.download).toBe('trustyou-'+through+'.pdf');
 });
 try{
  URL.createObjectURL=pdfCreate;URL.revokeObjectURL=vi.fn();
  fireEvent.click(screen.getByRole('button',{name:'Download PDF'}));
  expect(pdfCreate).toHaveBeenCalledOnce();
  const blob=pdfCreate.mock.calls[0][0];
  expect(blob.type).toBe('application/pdf');
  const text=new TextDecoder('latin1').decode(await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(new Uint8Array(r.result));r.onerror=rej;r.readAsArrayBuffer(blob);}));
  expect(text.startsWith('%PDF-1.4')).toBe(true);
  expect(text).toContain('Data through '+through);
  expect(text).toContain(HOTELS[0]);
  expect(text).not.toContain(HOTELS[1]);
  expect(text).not.toContain('(NPS responses) Tj');
  expect(text).toContain('(Reviews) Tj');
  expect(pdfClick).toHaveBeenCalledOnce();
 }finally{pdfClick.mockRestore();URL.createObjectURL=savedURL;URL.revokeObjectURL=revokedURL;}
 expect(state.saveWorkspaceData).not.toHaveBeenCalled();
});


it('promotes new reports but leaves backfills in a one-snapshot archive',async()=>{
 const makeRows=(through,rps,reviews)=>HOTELS.flatMap(hotel=>PERIODS.flatMap(period=>SOURCES.map((source,i)=>({
  through,start:'2026-01-01',hotel,period,source,rps,reviews:i?1:reviews,surveys:i?null:6,nps:i?null:-10,npsResponses:i?null:5,responseRate:40
 }))));
 const old='2026-01-07', fresh='2026-01-08', backfill='2026-01-06';
 state.getTrustYouHistory.mockResolvedValue({success:true,data:{old:{version:1,through:old,rows:makeRows(old,70,20),importedAt:'2026-01-08T06:00:00Z'}}});
 window.history.replaceState({},'','/analytics');render(<App/>);
 const area=await screen.findByRole('region',{name:'TrustYou History'});
 const body=()=>area.querySelector('tbody');
 await waitFor(()=>expect(body().textContent).toContain('70.00'));
 async function importRows(date,score,count){
  const csv=composeCSV(makeRows(date,score,count));
  fireEvent.change(screen.getByLabelText('Official KPI CSV'),{target:{files:[{size:csv.length,text:async()=>csv}]}});
  fireEvent.click(await screen.findByRole('button',{name:'Save snapshot to history'}));
 }
 await importRows(fresh,88,31);
 await waitFor(()=>expect(body().textContent).toContain('88.00'));
 expect(body().textContent).not.toContain('70.00');
 expect(body().querySelectorAll('tr')).toHaveLength(6);
 await importRows(backfill,61,16);
 await waitFor(()=>expect(state.saveTrustYouHistory).toHaveBeenCalledTimes(2));
 expect(body().textContent).toContain('88.00');
 expect(body().textContent).not.toContain('61.00');
 const toggle=await screen.findByRole('button',{name:'View older snapshots (2)'});
 fireEvent.click(toggle);
 fireEvent.change(screen.getByLabelText('Archived snapshot'),{target:{value:'old'}});
 expect(body().textContent).toContain('70.00');
 expect(body().textContent).not.toContain('88.00');
 fireEvent.click(screen.getByRole('button',{name:'Close archive'}));
 expect(body().textContent).toContain('88.00');
 await importRows(fresh,88,31);
 expect(await screen.findByText('That exact snapshot is already in your history.')).toBeTruthy();
 expect(state.saveTrustYouHistory).toHaveBeenCalledTimes(2);
 const remote='2026-01-09';
 state.getTrustYouHistory.mockResolvedValue({success:true,data:{
  old:{version:1,through:old,rows:makeRows(old,70,20)},
  fresh:{version:1,through:fresh,rows:makeRows(fresh,88,31)},
  remote:{version:1,through:remote,rows:makeRows(remote,93,41)},
 }});
 fireEvent.click(screen.getByRole('button',{name:'Reload saved figures'}));
 await waitFor(()=>expect(body().textContent).toContain('93.00'));
 expect(body().textContent).not.toContain('88.00');
 expect(body().querySelectorAll('tr')).toHaveLength(6);
 expect(state.saveWorkspaceData).not.toHaveBeenCalled();
});
