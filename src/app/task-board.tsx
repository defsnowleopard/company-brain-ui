"use client";

import {useState, useRef, type DragEvent} from "react";
import CreateDemoTask from "./create-demo-task";
import {Bot, Users, GripVertical, RefreshCw, LayoutDashboard, List, ShieldCheck} from "lucide-react";

type Task = {id:string;identifier?:string|null;title:string;status:string;priority:string;assigneeAgentId?:string|null;assignedToHuman:boolean};
type Agent = {id:string;name:string;role:string;title?:string|null;status:string};
type Snapshot = {tasks:Task[];agents:Agent[];lastChecked:string};
type Readiness = {ready:boolean;agent?:{id:string;name:string};message:string};
const lanes = [{id:"backlog",name:"Backlog",dot:"bg-slate-400"},{id:"todo",name:"Ready",dot:"bg-blue-400"},{id:"in_progress",name:"In progress",dot:"bg-amber-400"},{id:"in_review",name:"Human review",dot:"bg-violet-400"},{id:"blocked",name:"Blocked",dot:"bg-rose-400"},{id:"done",name:"Completed",dot:"bg-emerald-400"},{id:"cancelled",name:"Cancelled",dot:"bg-slate-500"},{id:"other",name:"Other",dot:"bg-slate-500"}];
const seed:Task[] = [
  {id:"practice-1",identifier:"PRACTICE-1",title:"Review a sample CRM inquiry",status:"backlog",priority:"medium",assignedToHuman:false},
  {id:"practice-2",identifier:"PRACTICE-2",title:"Draft an intake checklist",status:"todo",priority:"high",assignedToHuman:false},
  {id:"practice-3",identifier:"PRACTICE-3",title:"Review a sample website",status:"in_review",priority:"medium",assignedToHuman:false},
];
const practiceAgents:Agent[] = [{id:"practice-ai",name:"Sample AI worker",role:"CRM specialist",status:"simulation"},{id:"practice-human",name:"Sample human reviewer",role:"Quality assurance",status:"simulation"}];
const button = "rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed";
const panel = "rounded-xl border border-slate-800 bg-[#121d2e] p-4";
const field = "rounded-lg border border-slate-700 bg-[#101a29] px-3 py-2 text-sm text-slate-100";
const laneOf = (status:string)=>lanes.some(l=>l.id===status)?status:"other";
export default function TaskBoard(){
  const [mode,setMode]=useState<"live"|"practice">("live");
  const [view,setView]=useState<"board"|"list">("board");
  const [live,setLive]=useState<Snapshot|null>(null);
  const [practice,setPractice]=useState<Task[]>(seed);
  const [ready,setReady]=useState<Readiness|null>(null);
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const [notice,setNotice]=useState("");
  const [query,setQuery]=useState("");
  const [selected,setSelected]=useState<string|null>(null);
  const [dragged,setDragged]=useState<string|null>(null);
  const [target,setTarget]=useState<string|null>(null);
  const isPractice=mode==="practice";
  const tasks=isPractice?practice:live?.tasks??[];
  const agents=isPractice?practiceAgents:live?.agents??[];
  const visible=tasks.filter(t=>`${t.title} ${t.identifier??""} ${t.priority}`.toLowerCase().includes(query.trim().toLowerCase()));
  const detail=tasks.find(t=>t.id===selected);
  const owner=(t:Task)=>t.assignedToHuman?(isPractice?"Sample human reviewer":"Human assignee"):t.assigneeAgentId?(agents.find(a=>a.id===t.assigneeAgentId)?.name??"Assigned agent"):"Unassigned";
  const eligible=(t:Task)=>!isPractice&&t.identifier==="ELO-1"&&t.status==="backlog"&&!t.assigneeAgentId&&!t.assignedToHuman&&ready?.ready===true&&!!ready.agent&&agents.some(a=>a.id===ready.agent?.id);
  async function load(){
    const r=await fetch("/api/paperclip/workforce",{cache:"no-store",signal:AbortSignal.timeout(25000)});
    const d=await r.json();
    if(!r.ok||d.connected!==true||!Array.isArray(d.tasks)||!Array.isArray(d.agents))throw new Error("Staging inventory could not be loaded.");
    setLive({tasks:d.tasks,agents:d.agents,lastChecked:d.lastChecked});
    const rr=await fetch("/api/paperclip/assign-demo",{cache:"no-store",signal:AbortSignal.timeout(20000)});
    const a=await rr.json();
    const message=typeof a.message==="string"?a.message:typeof a.error==="string"?a.error:"Unexpected assignment response.";
    setReady(rr.ok&&a.ready===true&&typeof a.agent?.id==="string"&&typeof a.agent?.name==="string"?{ready:true,agent:a.agent,message}:{ready:false,message});
  }
  async function refresh(){
    if(lock.current)return;lock.current=true;setBusy(true);setNotice("");setReady(null);setLive(null);
    try{await load();}catch{setNotice("Could not refresh staging data or assignment readiness. Try again.");}finally{lock.current=false;setBusy(false);}
  }
  async function assign(t:Task,a:Agent){
    if(lock.current)return;
    if(isPractice){setPractice(old=>old.map(x=>x.id===t.id?{...x,assigneeAgentId:a.id==="practice-human"?null:a.id,assignedToHuman:a.id==="practice-human"}:x));setNotice(`Practice only: ${t.identifier} assigned to ${a.name}. No API write.`);return;}
    if(!eligible(t)||a.id!==ready?.agent?.id){setNotice("Live assignment requires an approved idle staging worker and an unassigned ELO-1 in backlog.");return;}
    if(!window.confirm(`Assign ELO-1 to ${a.name}, keeping it in backlog? No execution requested.`))return;
    lock.current=true;setBusy(true);setReady(null);setNotice("Verifying assignment…");
    try{
      const r=await fetch("/api/paperclip/assign-demo",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:true,agentId:a.id}),signal:AbortSignal.timeout(45000)});
      const d=await r.json();
      if(!r.ok||d.verified!==true){setLive(null);setNotice("Assignment not verified. Inspect Paperclip before retrying.");return;}
      setNotice(typeof d.message==="string"?d.message:"Assignment verified in Paperclip.");
      setLive(null);try{await load();}catch{setNotice("Assignment verified; refresh the staging inventory to see the new owner.");}
    }catch{setLive(null);setNotice("Assignment outcome uncertain. Inspect Paperclip before retrying.");}finally{lock.current=false;setBusy(false);}
  }
  function move(t:Task,status:string){if(!isPractice||!lanes.some(l=>l.id===status&&status!=="other"))return;setPractice(old=>old.map(x=>x.id===t.id?{...x,status}:x));setNotice(`Practice only: ${t.identifier} moved to ${lanes.find(l=>l.id===status)?.name}.`);}
  function start(e:DragEvent<HTMLElement>,t:Task){if(busy||(!isPractice&&!eligible(t))){e.preventDefault();return;}e.dataTransfer.setData("text/plain",t.id);e.dataTransfer.effectAllowed="move";setDragged(t.id);}
  function end(){setDragged(null);setTarget(null);}
  function drop(e:DragEvent<HTMLElement>,action:(t:Task)=>void){e.preventDefault();const id=e.dataTransfer.getData("text/plain");const t=tasks.find(x=>x.id===id&&x.id===dragged);end();if(t&&!busy)action(t);}
  function changeMode(next:"live"|"practice"){setMode(next);setSelected(null);setNotice("");end();setQuery("");}
  function card(t:Task){return <article key={t.id} draggable={!busy&&(isPractice||eligible(t))} onDragStart={e=>start(e,t)} onDragEnd={end} className={`rounded-lg border border-slate-700 bg-[#1b2a40] p-3 ${isPractice||eligible(t)?"cursor-grab active:cursor-grabbing":""}`}>
    <div className="flex items-center gap-2 text-xs text-slate-400"><GripVertical size={15}/><span className="text-blue-300">{t.identifier??"Task"}</span><span className="ml-auto capitalize">{t.priority}</span></div>
    <button type="button" onClick={()=>setSelected(t.id)} className="mt-2 text-left text-sm font-medium break-words hover:text-blue-300">{t.title}</button><div className="mt-3 text-xs text-slate-400">{owner(t)}</div>
  </article>}
  return <div className="space-y-5">
    <section className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Tasks &amp; Workstreams</h2><p className="mt-1 text-sm text-slate-400">Plan work and allocate it to people and agents.</p></div><div className="flex gap-2"><button className={button} aria-pressed={!isPractice} disabled={busy} onClick={()=>changeMode("live")}>Live staging</button><button className={button} aria-pressed={isPractice} disabled={busy} onClick={()=>changeMode("practice")}>Rehearsal</button></div></div>
    <p className={`mt-4 rounded-lg border p-3 text-sm ${isPractice?"border-amber-500/40 bg-amber-400/10 text-amber-200":"border-blue-500/30 text-blue-200"}`}>{isPractice?"REHEARSAL ONLY — fictional tasks and workers. All moves stay in this browser session; no records or agent runs are created.":"LIVE STAGING — statuses are read-only. Only ELO-1 can be assigned, to an approved staging worker, while remaining in backlog. No execution request."}</p>
    <div className="mt-4 flex flex-wrap gap-2"><button disabled={busy} className={button} onClick={()=>isPractice?(setPractice(seed),setSelected(null),setNotice("Rehearsal reset.")):void refresh()}><RefreshCw size={15} className="inline mr-2"/>{busy?"Checking…":isPractice?"Reset rehearsal":live?"Refresh live data":"Load live data"}</button><input className={field} aria-label="Search tasks" placeholder="Search tasks…" value={query} onChange={e=>setQuery(e.target.value)}/><button className={button} aria-pressed={view==="board"} onClick={()=>setView("board")}><LayoutDashboard size={15} className="inline mr-2"/>Board</button><button className={button} aria-pressed={view==="list"} onClick={()=>setView("list")}><List size={15} className="inline mr-2"/>List</button></div>
    {!isPractice&&<p className="mt-3 text-xs text-slate-400">{live?`Last checked ${new Date(live.lastChecked).toLocaleString()}. `:""}{ready?.message??"Load live data to check assignment readiness."}</p>}
    <p role="status" className="mt-2 text-sm text-slate-200">{notice}</p></section>
    {!isPractice&&<CreateDemoTask onCreated={refresh} disabled={busy}/>}
    <section className={panel}><h3 className="font-semibold">Workflow board <span className="ml-2 text-xs text-slate-400">{visible.length} visible tasks</span></h3><p className="my-2 text-xs text-slate-400">{isPractice?"Drag a card to a status column or choose a status in its details.":"Live workflow status is displayed as reported by Paperclip."}</p>
    {view==="board"?<div className="flex gap-3 overflow-x-auto pb-3">{lanes.filter(l=>!["cancelled","other"].includes(l.id)||visible.some(t=>laneOf(t.status)===l.id)).map(l=><div key={l.id} onDragOver={e=>{if(isPractice&&dragged&&l.id!=="other"){e.preventDefault();setTarget(l.id);}}} onDragLeave={()=>setTarget(null)} onDrop={e=>{if(isPractice)drop(e,t=>move(t,l.id));}} className={`w-60 shrink-0 rounded-lg border p-3 ${target===l.id?"border-blue-400 bg-blue-950/40":"border-slate-700 bg-[#0e1827]"}`}><div className="mb-3 flex items-center gap-2 text-sm font-medium"><span className={`h-2 w-2 rounded-full ${l.dot}`}/>{l.name}<span className="ml-auto text-xs text-slate-400">{visible.filter(t=>laneOf(t.status)===l.id).length}</span></div><div className="min-h-24 space-y-2">{visible.filter(t=>laneOf(t.status)===l.id).map(card)}{!visible.some(t=>laneOf(t.status)===l.id)&&<p className="rounded border border-dashed border-slate-700 p-3 text-xs text-slate-500">{isPractice?"Drop task here":"No tasks"}</p>}</div></div>)}</div>:<div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{visible.map(card)}{!visible.length&&<p className="text-sm text-slate-400">No matching tasks.</p>}</div>}</section>
    <section className={panel}><h3 className="font-semibold">Workforce allocation</h3><p className="my-2 text-xs text-slate-400">{isPractice?"Drag any practice task onto a sample worker.":"Only the verified approved worker is a drop target. API identities cannot receive assignments."}</p><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{agents.map(a=>{const allowed=isPractice||ready?.ready===true&&ready.agent?.id===a.id;return <div key={a.id} onDragOver={e=>{if(allowed&&dragged&&!busy){e.preventDefault();setTarget(a.id);}}} onDragLeave={()=>setTarget(null)} onDrop={e=>{if(allowed)drop(e,t=>void assign(t,a));}} className={`rounded-lg border p-4 ${target===a.id?"border-blue-400 bg-blue-950/40":"border-slate-700"}`}><div className="flex gap-3">{a.id==="practice-human"?<Users size={22} className="text-blue-400"/>:<Bot size={22} className="text-blue-400"/>}<div><p className="font-medium">{a.name}</p><p className="text-xs text-slate-400">{a.title||a.role} · {a.status}</p></div></div><p className="my-3 text-xs text-slate-300">{tasks.filter(t=>t.assigneeAgentId===a.id||a.id==="practice-human"&&t.assignedToHuman).length} assigned tasks</p><div className="rounded border border-dashed border-slate-600 p-3 text-center text-xs text-slate-400">{allowed?"Drop eligible task here":"Not an approved assignment target"}</div></div>})}{!agents.length&&<p className="text-sm text-slate-400">Load the staging roster to see available workers.</p>}</div></section>
    {detail&&<section className={panel}><div className="flex justify-between gap-3"><h3 className="font-semibold">{detail.identifier} · {detail.title}</h3><button className={button} onClick={()=>setSelected(null)}>Close</button></div><p className="my-3 text-sm text-slate-400">Status: {detail.status} · Priority: {detail.priority} · Owner: {owner(detail)}</p><div className="flex flex-wrap gap-3">{isPractice&&<label className="text-sm">Move to <select className={field} value={detail.status} onChange={e=>move(detail,e.target.value)}>{lanes.filter(l=>l.id!=="other").map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}{(isPractice||eligible(detail))&&<label className="text-sm">Assign to <select className={field} value="" disabled={busy} onChange={e=>{const a=agents.find(x=>x.id===e.target.value);if(a)void assign(detail,a);}}><option value="">Choose worker…</option>{agents.filter(a=>isPractice||a.id===ready?.agent?.id).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}</div><p className="mt-3 text-xs text-slate-400"><ShieldCheck size={15} className="inline mr-1"/>{isPractice?"No changes are sent to Paperclip.":"Live assignment requires confirmation and backend readback; status changes remain disabled."}</p></section>}
  </div>;
}
