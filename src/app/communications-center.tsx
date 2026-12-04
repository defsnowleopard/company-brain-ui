"use client";

import {useRef,useState} from "react";
import {Inbox,RefreshCw,MessageSquare,ShieldCheck,ArrowUpRight,CheckCircle2} from "lucide-react";

type Task = {id:string;identifier?:string|null;title:string;status:string;priority:string;assigneeAgentId?:string|null;assignedToHuman:boolean};
type Snapshot = {tasks:Task[];lastChecked:string};
type Scope = "agency"|"fulfillment";
type Draft = {id:number;scope:Scope;channel:string;kind:string;body:string};
const channels:Record<Scope,string[]> = {agency:["#sales-leads","#sales-chat","#sales-eod-scorecard"],fulfillment:["#fulfillment-client-replies"]};
const kinds = ["Task update","Approval request","Escalation","Daily summary"] as const;
const templates:Record<typeof kinds[number],string> = {
  "Task update":"[REHEARSAL] A sample task is ready for review. Please confirm the next step.",
  "Approval request":"[REHEARSAL] A sample workflow requires human approval. Review the scope and safeguards before proceeding.",
  "Escalation":"[REHEARSAL] A sample issue needs attention. Confirm an owner and resolution plan.",
  "Daily summary":"[REHEARSAL] Sample daily summary: review open work, blockers and next priorities.",
};
const panel="rounded-xl border border-slate-800 bg-[#121d2e] p-4";
const button="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800 disabled:opacity-40";
const field="w-full rounded-lg border border-slate-700 bg-[#101a29] px-3 py-2 text-sm text-slate-100";
const statusLabel=(s:string)=>(({backlog:"Backlog",todo:"Ready",in_progress:"In progress",in_review:"Human review",blocked:"Blocked",done:"Completed",cancelled:"Cancelled"} as Record<string,string>)[s]??s);
const reason=(t:Task)=>t.status==="blocked"?"Blocked work":t.status==="in_review"?"Review requested by workflow status":t.status!=="done"&&t.status!=="cancelled"&&!t.assigneeAgentId&&!t.assignedToHuman?"Unassigned work":"Task status";
const fingerprint=(t:Task)=>JSON.stringify([t.id,t.title,t.status,t.priority,t.assigneeAgentId??null,t.assignedToHuman]);
function validTask(x:unknown):x is Task {
  if(!x||typeof x!=="object")return false;
  const t=x as Partial<Task>;
  return typeof t.id==="string"&&typeof t.title==="string"&&typeof t.status==="string"&&typeof t.priority==="string"&&typeof t.assignedToHuman==="boolean"&&(t.identifier==null||typeof t.identifier==="string")&&(t.assigneeAgentId==null||typeof t.assigneeAgentId==="string");
}
export default function CommunicationsCenter({onOpenTasks}:{onOpenTasks:()=>void}) {
  const [tab,setTab]=useState<"inbox"|"drafts">("inbox");
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const [notice,setNotice]=useState("Refresh to read the current staging task inventory.");
  const [read,setRead]=useState<string[]>([]);
  const [filter,setFilter]=useState<"all"|"unread"|"attention">("all");
  const [query,setQuery]=useState("");
  const [selected,setSelected]=useState<string|null>(null);
  const [scope,setScope]=useState<Scope>("agency");
  const [channel,setChannel]=useState(channels.agency[0]);
  const [kind,setKind]=useState<typeof kinds[number]>("Task update");
  const [body,setBody]=useState(templates["Task update"]);
  const [drafts,setDrafts]=useState<Draft[]>([]);
  const nextId=useRef(0);
  const tasks=snapshot?.tasks??[];
  const unread=tasks.filter(t=>!read.includes(fingerprint(t))).length;
  const attention=tasks.filter(t=>reason(t)!=="Task status").length;
  const visible=tasks.filter(t=>(filter==="all"||(filter==="unread"&&!read.includes(fingerprint(t)))||(filter==="attention"&&reason(t)!=="Task status"))&&`${t.identifier??""} ${t.title} ${statusLabel(t.status)}`.toLowerCase().includes(query.trim().toLowerCase()));
  const detail=tasks.find(t=>t.id===selected);
  async function refresh(){
    if(lock.current)return;lock.current=true;setBusy(true);setNotice("Reading Paperclip staging…");
    try{
      const r=await fetch("/api/paperclip/workforce",{cache:"no-store",signal:AbortSignal.timeout(25000)});const d=await r.json();
      if(!r.ok||d.connected!==true||d.environment!=="staging"||!Array.isArray(d.tasks)||!d.tasks.every(validTask)||typeof d.lastChecked!=="string"||!Number.isFinite(Date.parse(d.lastChecked)))throw new Error("Invalid snapshot");
      const current:Task[]=d.tasks;const keys=new Set(current.map(fingerprint));setRead(old=>old.filter(x=>keys.has(x)));setSnapshot({tasks:current,lastChecked:d.lastChecked});setNotice("Current staging snapshot loaded. Not a Slack message feed or event history.");
    }catch{setSnapshot(null);setSelected(null);setNotice("Could not read staging data. Refresh to retry.");}finally{lock.current=false;setBusy(false);}
  }
  function mark(t:Task){const key=fingerprint(t);setRead(old=>old.includes(key)?old:[...old,key]);}
  function switchScope(s:Scope){setScope(s);setChannel(channels[s][0]);setKind("Task update");setBody(templates["Task update"]);}
  function saveDraft(){if(!channels[scope].includes(channel)||!body.trim()||body.length>1000)return;const id=++nextId.current;setDrafts(old=>[{id,scope,channel,kind,body:body.trim()},...old]);setBody(templates[kind]);}
  return <div className="space-y-4">
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 text-xl font-semibold"><Inbox size={21} className="text-blue-400"/>Inbox & communications</h2><p className="mt-1 text-sm text-slate-400">Work updates, review queues and notification drafts.</p></div><span className="text-xs text-amber-300">Slack not connected · No messages sent</span></div>
      <div className="mt-4 flex flex-wrap gap-2"><button aria-pressed={tab==="inbox"} onClick={()=>setTab("inbox")} className={`${button} ${tab==="inbox"?"bg-blue-600/20 text-blue-200":""}`}><Inbox size={16}/>Work inbox{snapshot?` (${unread})`:""}</button><button aria-pressed={tab==="drafts"} onClick={()=>setTab("drafts")} className={`${button} ${tab==="drafts"?"bg-blue-600/20 text-blue-200":""}`}><MessageSquare size={16}/>Slack rehearsal</button></div>
    </section>
    {tab==="inbox"?<>
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Internal staging work inbox</h3><p className="text-xs text-slate-400 mt-1">Paperclip task snapshot · read-only · session read markers</p></div><button className={button} onClick={refresh} disabled={busy}><RefreshCw size={15}/>{busy?"Refreshing…":"Refresh inbox"}</button></div>
        <p role="status" className="text-sm text-slate-300 mt-3">{notice}</p>{snapshot&&<p className="text-xs text-slate-500 mt-1">Checked {new Date(snapshot.lastChecked).toLocaleString()}</p>}
        <div className="grid grid-cols-3 gap-2 mt-4">{[{name:"Current tasks",n:tasks.length},{name:"Unread here",n:unread},{name:"Needs attention",n:attention}].map(m=><div key={m.name} className="rounded-lg border border-slate-700 p-3"><p className="text-xs text-slate-400">{m.name}</p><p className="text-2xl font-semibold mt-1">{snapshot?m.n:"—"}</p></div>)}</div>
      </section>
      <section className={`${panel} grid lg:grid-cols-[1fr_1fr] gap-4`}><div className="min-w-0 space-y-3"><div className="flex flex-wrap gap-2">{([['all','All'],['unread','Unread'],['attention','Needs attention']] as const).map(([id,label])=><button key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)} className={`${button} ${filter===id?"bg-blue-600/20 text-blue-200":""}`}>{label}</button>)}</div><input aria-label="Search work inbox" className={field} placeholder="Search tasks…" value={query} onChange={e=>setQuery(e.target.value)}/><div className="divide-y divide-slate-800 rounded-lg border border-slate-700 overflow-hidden">{visible.map(t=><button key={t.id} onClick={()=>{setSelected(t.id);mark(t)}} className={`w-full text-left p-3 hover:bg-slate-800/60 ${selected===t.id?"bg-blue-600/15":""}`}><div className="flex items-center gap-2 text-xs text-slate-400"><span className={`w-2 h-2 rounded-full ${read.includes(fingerprint(t))?"bg-slate-600":"bg-blue-400"}`}/>{t.identifier??"Task"}<span className="ml-auto">{statusLabel(t.status)}</span></div><p className="mt-1 text-sm break-words">{t.title}</p><p className="mt-1 text-xs text-slate-400">{reason(t)}</p></button>)}{!visible.length&&<p className="p-4 text-sm text-slate-400">{snapshot?"No tasks match this view.":"Refresh to load tasks."}</p>}</div>{snapshot&&<button className={button} onClick={()=>setRead(tasks.map(fingerprint))} disabled={!unread}><CheckCircle2 size={15}/>Mark snapshot read</button>}</div>
      <div className="rounded-lg border border-slate-700 p-4 min-w-0"><p className="text-xs text-blue-300">Task details · staging</p>{detail?<><h3 className="text-lg font-semibold mt-2 break-words">{detail.title}</h3><p className="text-sm text-slate-400 mt-2">{detail.identifier??"Task"} · {statusLabel(detail.status)} · {detail.priority} priority</p><p className="mt-3 text-sm">{reason(detail)}</p><p className="mt-3 text-xs text-slate-400">Selecting this record only marks it read in this session. No task or agent changes are made.</p><button onClick={onOpenTasks} className={`${button} mt-4`}>Open task board <ArrowUpRight size={15}/></button></>:<p className="mt-3 text-sm text-slate-400">Select an inbox item to see its current state.</p>}</div></section>
    </>:<>
      <section className={panel}><div className="flex items-center gap-2"><ShieldCheck size={18} className="text-amber-300"/><h3 className="font-semibold">Slack rehearsal only</h3></div><p className="mt-2 text-sm text-slate-400">Channel names are proposed mappings, not verified Slack access. No Slack API calls, message reads, delivery or approvals. Use synthetic content only; never paste real lead or client details. These scopes are local UI separation, not production access controls.</p><div className="mt-4 flex flex-wrap gap-2">{([['agency','Agency acquisition'],['fulfillment','Client fulfillment']] as const).map(([id,label])=><button key={id} aria-pressed={scope===id} className={`${button} ${scope===id?"bg-blue-600/20 text-blue-200":""}`} onClick={()=>switchScope(id)}>{label}</button>)}</div><div className="grid sm:grid-cols-2 gap-3 mt-4"><label className="text-sm text-slate-300">Proposed destination<select className={`${field} mt-1`} value={channel} onChange={e=>setChannel(e.target.value)}>{channels[scope].map(c=><option key={c}>{c}</option>)}</select></label><label className="text-sm text-slate-300">Notification type<select className={`${field} mt-1`} value={kind} onChange={e=>{const k=e.target.value as typeof kinds[number];setKind(k);setBody(templates[k])}}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label></div><label className="block mt-3 text-sm text-slate-300">Synthetic message preview<textarea className={`${field} mt-1`} rows={4} maxLength={1000} value={body} onChange={e=>setBody(e.target.value)}/></label><button className={`${button} mt-3 bg-blue-600/20`} onClick={saveDraft} disabled={!body.trim()}>Save rehearsal draft</button><p className="text-xs text-slate-500 mt-2">Drafts disappear on leaving this page. Saving does not send or approve anything.</p></section>
      <section className={panel}><h3 className="font-semibold">{scope==="agency"?"Agency acquisition":"Client fulfillment"} drafts</h3><div className="space-y-2 mt-3">{drafts.filter(d=>d.scope===scope).map(d=><div key={d.id} className="rounded-lg border border-slate-700 p-3"><div className="flex flex-wrap justify-between gap-2"><p className="text-sm text-blue-300">{d.channel} · {d.kind}</p><button className="text-xs text-slate-400 hover:text-white" onClick={()=>setDrafts(old=>old.filter(x=>x.id!==d.id))}>Discard draft</button></div><p className="mt-2 text-sm whitespace-pre-wrap break-words">{d.body}</p><p className="mt-2 text-xs text-amber-300">Not sent</p></div>)}{!drafts.some(d=>d.scope===scope)&&<p className="text-sm text-slate-400">No drafts in this scope.</p>}</div></section>
    </>}
  </div>;
}
