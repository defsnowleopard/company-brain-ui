"use client";

import {useEffect, useRef, useState} from "react";
import {BookOpen, GraduationCap, RefreshCw, ArrowUpRight} from "lucide-react";

const academy = "http://127.0.0.1:3002";
const courses = [
  {id:"crm-essentials", title:"CRM Essentials", role:"Customer Success / CRM"},
  {id:"sales-pipeline", title:"Sales Pipeline Fundamentals", role:"Sales"},
  {id:"digital-marketing", title:"Digital Marketing & Measurement", role:"Marketing"},
  {id:"tech-stack", title:"Tech Stack & Agentic AI Basics", role:"Engineering"},
  {id:"ai-fundamentals", title:"AI & LLM Fundamentals", role:"All teams"},
  {id:"digital-literacy", title:"Digital Workplace Essentials", role:"All teams"},
] as const;
type Progress = {id:string;enrolled:boolean;lessonsDone:number;completed:boolean};
type Evidence = {task:string;title:string;slug:string;trust:string};
const panel = "rounded-xl border border-slate-800 bg-[#121d30] p-5";
const button = "inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800 disabled:opacity-50";
function parseProgress(value:unknown):Progress[]|null {
  if (!Array.isArray(value) || value.length !== courses.length) return null;
  const ids = new Set<string>();
  const output:Progress[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || !courses.some(c=>c.id===raw.id) || ids.has(raw.id) || typeof raw.enrolled!=="boolean" || typeof raw.completed!=="boolean" || !Number.isInteger(raw.lessonsDone) || raw.lessonsDone<0 || raw.lessonsDone>3 || (!raw.enrolled && (raw.lessonsDone!==0 || raw.completed)) || (raw.completed && raw.lessonsDone!==3)) return null;
    ids.add(raw.id); output.push({id:raw.id,enrolled:raw.enrolled,lessonsDone:raw.lessonsDone,completed:raw.completed});
  }
  return output;
}
export default function TrainingCenter(){
  const frame=useRef<HTMLIFrameElement>(null);
  const [request,setRequest]=useState("");
  const [progress,setProgress]=useState<Progress[]|null>(null);
  const [sync,setSync]=useState("Not yet synchronized");
  const [evidence,setEvidence]=useState<Evidence|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("Check the existing staging task and retrieve its referenced SOP.");
  const [chosen,setChosen]=useState<string>(courses[0].id);
  const [draft,setDraft]=useState<string|null>(null);
  useEffect(()=>{
    if(!request) return;
    function receive(event:MessageEvent){
      if(event.origin!==academy || event.source!==frame.current?.contentWindow || event.data?.type!=="elo-demo-progress-response" || event.data.requestId!==request) return;
      const records=event.data.ok===true?parseProgress(event.data.records):null;
      setProgress(records);setSync(records?`Demo progress synchronized at ${new Date().toLocaleTimeString()}`:"Demo progress could not be read.");setRequest("");
    }
    window.addEventListener("message",receive);
    const timer=window.setTimeout(()=>{setSync("No response. Confirm Academy is running on port 3002, then retry.");setRequest("");},10000);
    return ()=>{window.removeEventListener("message",receive);window.clearTimeout(timer);};
  },[request]);
  function syncProgress(){
    if(window.location.origin!=="http://127.0.0.1:3001"){setSync("Local demo only. Open Company Brain at 127.0.0.1:3001.");return;}
    setProgress(null);setSync("Reading sample learner progress…");setRequest(crypto.randomUUID());
  }
  async function checkEvidence(){
    setBusy(true);setEvidence(null);setNotice("Checking staging task and live GBrain reference…");
    try{
      const w=await fetch("/api/paperclip/workforce",{cache:"no-store",signal:AbortSignal.timeout(25000)});
      const wd=await w.json();
      if(!w.ok || wd.connected!==true || !Array.isArray(wd.tasks)) throw new Error("Could not read staging task inventory.");
      const matches=wd.tasks.filter((x:{identifier?:string;title?:string})=>x.identifier==="ELO-1" && x.title==="[DEMO] Review Elostirion CRM inquiry");
      if(matches.length!==1) throw new Error("Expected staging demo task ELO-1 was not uniquely found.");
      const g=await fetch("/api/gbrain/search",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:"client onboarding SOP"}),cache:"no-store",signal:AbortSignal.timeout(60000)});
      const gd=await g.json();
      if(!g.ok || gd.connected!==true || !Array.isArray(gd.results)) throw new Error("Could not retrieve the GBrain reference.");
      const hit=gd.results.find((x:{slug?:string;title?:string})=>x.slug==="02-client-onboarding" && typeof x.title==="string");
      if(!hit) throw new Error("Expected onboarding SOP was not returned. No reference verified.");
      setEvidence({task:"ELO-1",title:hit.title,slug:hit.slug,trust:typeof hit.trust_tier==="string"?hit.trust_tier:"Not reported"});
      setChosen("crm-essentials");setNotice("Live task and SOP found. CRM Essentials is a proposed training match, not a requirement established by the SOP.");
    }catch(err){setNotice(err instanceof Error?err.message:"Training reference unavailable.");}finally{setBusy(false);}
  }
  const enrolled=progress?.filter(p=>p.enrolled).length;
  const completed=progress?.filter(p=>p.completed).length;
  const lessons=progress?.reduce((sum,p)=>sum+p.lessonsDone,0);
  return <div className="space-y-4">
    <section className={panel}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><GraduationCap className="text-blue-400"/><h2 className="text-xl font-semibold">Training &amp; competency management</h2></div><p className="mt-2 text-sm text-slate-400">Academy sample courses · internal SOP references · local learner progress</p></div><a className={button} href={`${academy}/academy/#catalog`} target="_blank" rel="noopener noreferrer">Open Academy <ArrowUpRight size={15}/></a></div>
      <p className="mt-4 text-xs text-amber-200">Local demonstration only. No employee authentication, verified credentials or production training assignments. Internal GBrain references remain inside Company Brain.</p>
    </section>
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Task-based learning recommendation</h3><p className="text-xs text-slate-400 mt-1">Live Paperclip and Team GBrain · read-only</p></div><button className={button} disabled={busy} onClick={()=>void checkEvidence()}>{busy?"Checking…":"Check ELO-1 and SOP"}</button></div>
      <p className="mt-3 text-sm text-slate-300" role="status">{notice}</p>
      {evidence&&<div className="mt-4 grid gap-3 md:grid-cols-2"><div className="rounded-lg border border-slate-700 p-4"><p className="text-xs text-blue-300">{evidence.task} · GBrain reference</p><h4 className="mt-2 font-medium">{evidence.title}</h4><p className="text-xs text-slate-400 mt-2">{evidence.slug} · {evidence.trust}</p></div><div className="rounded-lg border border-slate-700 p-4"><p className="text-xs text-emerald-300">Proposed learning path</p><h4 className="mt-2 font-medium">CRM Essentials</h4><p className="text-xs text-slate-400 mt-2">Practice qualification, records and workflow safeguards.</p><a className={`${button} mt-3`} href={`${academy}/academy/#course/crm-essentials`} target="_blank" rel="noopener noreferrer">View course <ArrowUpRight size={15}/></a></div></div>}
      <div className="mt-4 flex flex-wrap items-end gap-3"><label className="text-xs text-slate-400">Demo learner training draft<select className="mt-1 block rounded-lg border border-slate-600 bg-slate-900 p-2 text-sm text-slate-100" value={chosen} onChange={e=>setChosen(e.target.value)}>{courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label><button className={button} onClick={()=>setDraft(chosen)}>Save session draft</button></div>
      {draft&&<div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-slate-700 p-3 text-sm"><span>Draft: Demo Learner · {courses.find(c=>c.id===draft)?.title}</span><button className={button} onClick={()=>setDraft(null)}>Clear draft</button></div>}
      <p className="mt-2 text-xs text-slate-500">Drafts reset on leaving this page. No real assignment or enrollment is sent.</p>
    </section>
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Demo learner progress</h3><p className="mt-1 text-xs text-slate-400">Same-browser Academy storage · self-reported demo data</p></div><button className={button} disabled={!!request} onClick={syncProgress}><RefreshCw size={15}/>{request?"Synchronizing…":"Sync demo progress"}</button></div>
      <p className="mt-3 text-sm text-slate-300" role="status">{sync}</p>
      {request&&<iframe key={request} ref={frame} src={`${academy}/academy/local-progress.html`} title="Local Academy progress bridge" referrerPolicy="no-referrer" hidden onLoad={()=>frame.current?.contentWindow?.postMessage({type:"elo-demo-progress-request",requestId:request},academy)}/>}
      <div className="mt-4 grid grid-cols-3 gap-3">{[["Enrolled",enrolled],["Completed",completed],["Lessons done",lessons]].map(([label,value])=><div key={label} className="rounded-lg border border-slate-700 p-3"><p className="text-xs text-slate-400">{label}</p><p className="text-2xl font-semibold mt-1">{value??"—"}</p></div>)}</div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{courses.map(c=>{const p=progress?.find(x=>x.id===c.id);return <article key={c.id} className="rounded-xl border border-slate-700 bg-[#101a29] p-4"><BookOpen size={19} className="text-blue-400"/><p className="text-xs text-slate-400 mt-2">{c.role}</p><h4 className="font-medium mt-1">{c.title}</h4><p className="text-xs text-slate-400 mt-2">{p?p.completed?"Demo completed":p.enrolled?`${p.lessonsDone}/3 lessons · assessment pending`:"Not enrolled":"Progress not synchronized"}</p><a className={`${button} mt-3`} href={`${academy}/academy/#course/${c.id}`} target="_blank" rel="noopener noreferrer">Open course <ArrowUpRight size={14}/></a></article>;})}</div>
    </section>
  </div>;
}
