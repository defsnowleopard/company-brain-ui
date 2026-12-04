// Synthetic access-control rehearsal only. Never import live integration data here.
export type Role = 'owner' | 'manager' | 'employee' | 'contractor' | 'client';
export const accounts = {
  owner: { role: 'owner', name: 'Demo Owner', department: 'Executive', tenant: 'agency' },
  manager: { role: 'manager', name: 'Demo Fulfillment Manager', department: 'Fulfillment', tenant: 'agency' },
  employee: { role: 'employee', name: 'Demo CRM Specialist', department: 'Fulfillment', tenant: 'agency' },
  contractor: { role: 'contractor', name: 'Demo QA Contractor', department: 'Engineering', tenant: 'agency' },
  'client-a': { role: 'client', name: 'Demo Client A', department: 'Customer', tenant: 'client-a' },
  'client-b': { role: 'client', name: 'Demo Client B', department: 'Customer', tenant: 'client-b' },
} as const;
export type AccountId = keyof typeof accounts;
export type View = 'home' | 'work' | 'handoffs' | 'finance' | 'sales' | 'people' | 'academy' | 'clients';
const allowed: Record<Role, readonly View[]> = {
  owner: ['home','work','handoffs','finance','sales','people','clients','academy'],
  manager: ['home','work','handoffs','people','clients','academy'],
  employee: ['home','work','handoffs','academy'],
  contractor: ['home','work','handoffs','academy'],
  client: ['home','work','academy'],
};
export function isAccount(id: unknown): id is AccountId {return typeof id==='string' && Object.prototype.hasOwnProperty.call(accounts,id);}
export function canView(id: AccountId, view: string): view is View {return (allowed[accounts[id].role] as readonly string[]).includes(view);}
export function identity(id: AccountId) {return {id,...accounts[id],views:allowed[accounts[id].role]};}
const seedTasks = [
  {id:'SAMPLE-101',title:'Review qualified agency inquiry',department:'Sales',tenant:'agency',assignee:'owner',status:'Awaiting acceptance',from:'AI Sales Agent',to:'Owner',evidence:'Synthetic qualification summary',next:'Approve sales follow-up scope',acceptance:'Confirm qualified intent and approved channel'},
  {id:'SAMPLE-102',title:'Prepare client A onboarding',department:'Fulfillment',tenant:'client-a',assignee:'employee',status:'Awaiting acceptance',from:'CRM Agent',to:'CRM Specialist',evidence:'Synthetic intake checklist',next:'Verify access and onboarding prerequisites',acceptance:'All required inputs documented'},
  {id:'SAMPLE-103',title:'Review client B campaign setup',department:'Fulfillment',tenant:'client-b',assignee:'manager',status:'Blocked',from:'Campaign Agent',to:'Fulfillment Manager',evidence:'Synthetic campaign plan',next:'Request missing approval',acceptance:'Document manager approval before launch'},
  {id:'SAMPLE-104',title:'Validate demo website form',department:'Engineering',tenant:'agency',assignee:'contractor',status:'Accepted',from:'Web Agent',to:'QA Contractor',evidence:'Synthetic test results',next:'Verify form behavior in test environment',acceptance:'Record pass/fail and unresolved issues'},
  {id:'SAMPLE-105',title:'Complete client A CRM orientation',department:'Fulfillment',tenant:'client-a',assignee:'client-a',status:'Ready',from:'Customer Success',to:'Client A',evidence:'Public sample training course',next:'Complete CRM Essentials',acceptance:'Complete course assessment'},
  {id:'SAMPLE-106',title:'Complete client B reporting orientation',department:'Fulfillment',tenant:'client-b',assignee:'client-b',status:'Ready',from:'Customer Success',to:'Client B',evidence:'Public sample reporting course',next:'Review campaign metrics lesson',acceptance:'Complete course assessment'},
] as const;
type Status = 'Ready' | 'Awaiting acceptance' | 'Accepted' | 'In progress' | 'Blocked' | 'In review' | 'Completed';
type Entry = {at:string;actor:string;event:string};
type WorkTask = {id:string;title:string;department:string;tenant:string;assignee:AccountId;status:Status;from:string;to:string;evidence:string;next:string;acceptance:string;version:number;history:Entry[]};
// Shared only within the local server process; no live integrations or disk writes.
const store=globalThis as typeof globalThis & {__cbRoleWorkV1?:WorkTask[]};
const tasks=store.__cbRoleWorkV1 ??= seedTasks.map(t=>({...t,version:0,history:[]}));
function scopedTasks(id:AccountId) {const a=accounts[id];return tasks.filter(t=>a.role==='owner'||(a.role==='manager'&&t.department===a.department)||(t.assignee===id&&(a.role!=='client'||t.tenant===a.tenant)));}
const transitions:Record<Status,Status[]>={Ready:['In progress','Blocked'],'Awaiting acceptance':[],Accepted:['In progress','Blocked'],'In progress':['Blocked','In review','Completed'],Blocked:['Ready','In progress'],'In review':['In progress','Completed'],Completed:[]};
function manages(id:AccountId,t:WorkTask){return accounts[id].role==='owner'||(accounts[id].role==='manager'&&accounts[id].department===t.department);}
function targets(id:AccountId,t:WorkTask){if(!manages(id,t)||accounts[t.assignee].role==='client'||t.status==='Completed'||t.status==='Awaiting acceptance')return [];return (Object.keys(accounts) as AccountId[]).filter(k=>k!==t.assignee&&accounts[k].role!=='client'&&accounts[k].department===t.department).map(k=>({id:k,name:accounts[k].name}));}
function actions(id:AccountId,t:WorkTask){const own=t.assignee===id;return {moves:own||manages(id,t)?transitions[t.status]:[],accept:own&&t.status==='Awaiting acceptance',return:own&&t.status==='Awaiting acceptance',targets:targets(id,t)};}
function taskData(id:AccountId,t:WorkTask){return {...t,assigneeName:accounts[t.assignee].name,actions:actions(id,t)};}
export function changeTask(id:AccountId,body:Record<string,unknown>):{status:number;data:unknown}{
 const fail=(status:number,error:string)=>({status,data:{error}});
 const t=scopedTasks(id).find(t=>t.id===body.taskId);if(!t)return fail(404,'Assignment not found');
 if(body.version!==t.version)return fail(409,'Assignment changed. Refresh and try again.');
 const a=actions(id,t);let event='';
 if(body.action==='move'){if(!a.moves.includes(body.status as Status))return fail(403,'Status change not allowed');t.status=body.status as Status;event=`Moved to ${t.status}`;}
 else if(body.action==='accept'){if(!a.accept)return fail(403,'Only the receiving worker can accept this handoff');t.status='Accepted';event='Accepted handoff';}
 else if(body.action==='return'){if(!a.return)return fail(403,'Only the receiving worker can return this handoff');if(typeof body.reason!=='string'||!body.reason.trim()||body.reason.length>250)return fail(400,'Enter a reason (1–250 characters)');t.status='Blocked';event='Returned for review: '+body.reason.trim();}
 else if(body.action==='transfer'){const target=a.targets.find(k=>k.id===body.target);if(!target||!isAccount(target.id))return fail(403,'Recipient not allowed');t.from=accounts[t.assignee].name;t.assignee=target.id;t.to=target.name;t.status='Awaiting acceptance';event=`Handoff requested to ${target.name}`;}
 else return fail(400,'Unknown action');
 t.version++;t.history.push({at:new Date().toISOString(),actor:accounts[id].name,event});return {status:200,data:{ok:true,task:taskData(id,t)}};
}
const clients=[{name:'Sample Client A',tenant:'client-a',health:'Healthy',department:'Fulfillment',monthlyFee:2400},{name:'Sample Client B',tenant:'client-b',health:'Needs attention',department:'Fulfillment',monthlyFee:1800}];
const revenue=84250; const expenses=[{label:'Human labor',amount:23000},{label:'Software & AI',amount:8400},{label:'Agency marketing',amount:7200},{label:'Other operating costs',amount:9250}];const total=expenses.reduce((s,x)=>s+x.amount,0);
export function viewData(id:AccountId,view:View): unknown {
  if(!canView(id,view))throw new Error('Forbidden');
  const a=accounts[id], visible=scopedTasks(id);
  switch(view){
    case 'home':return {metrics:[{label:'Visible work',value:visible.length},{label:'Awaiting acceptance',value:visible.filter(t=>t.status==='Awaiting acceptance').length},{label:'Blocked work',value:visible.filter(t=>t.status==='Blocked').length}],tasks:visible.map(({id,title,status})=>({id,title,status}))};
    case 'work':return {tasks:visible.map(t=>taskData(id,t))};
    case 'handoffs':return {tasks:visible.map(t=>taskData(id,t))};
    case 'finance':return {metrics:[{label:'Monthly revenue',value:revenue,format:'money'},{label:'Operating expenses',value:total,format:'money'},{label:'Operating income',value:revenue-total,format:'money'},{label:'Operating margin',value:Math.round((revenue-total)/revenue*1000)/10,format:'percent'}],expenses,cash:{opening:38500,inflows:72000,outflows:59200,closing:51300},receivables:12450,integrations:[{name:'QuickBooks',status:'Proposed accounting source'},{name:'ADP',status:'Recommended payroll evaluation'},{name:'Paperclip',status:'Future AI cost feed'}]};
    case 'sales':return {metrics:[{label:'Agency inquiries',value:1000},{label:'Qualified',value:240},{label:'Booked',value:165},{label:'Closed won',value:42}],scope:'Synthetic agency acquisition only; no client fulfillment data'};
    case 'people':return {people:Object.entries(accounts).filter(([key,p])=>p.role!=='client'&&(a.role==='owner'||(p.department===a.department&&key!==id))).map(([key,p])=>({name:p.name,role:p.role,department:p.department,assigned:tasks.filter(t=>t.assignee===key).length}))};
    case 'clients':return {clients:clients.filter(c=>a.role==='owner'||c.department===a.department).map(({name,health,monthlyFee})=>a.role==='owner'?{name,health,monthlyFee}:{name,health})};
    case 'academy':return {audience:a.role==='client'?'Client learning':'Employee / contractor learning',courses:a.role==='client'?['CRM Essentials','Digital Marketing & Measurement']:['Digital Workplace Essentials','CRM Essentials','AI & LLM Fundamentals']};
  }
}
