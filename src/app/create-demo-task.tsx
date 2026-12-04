"use client";

import {useRef,useState} from "react";
import {Plus} from "lucide-react";
export default function CreateDemoTask({onCreated,disabled}:{onCreated:()=>Promise<void>;disabled:boolean}) {
  const [open,setOpen]=useState(false);
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const lock=useRef(false);
  const blockWrites=useRef(false);
  const button="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800 disabled:opacity-40";
  async function run(write:boolean) {
    if(lock.current||disabled||(write&&(!ready||blockWrites.current))) return;
    if(write&&!window.confirm("Create the synthetic, unassigned checklist task in Paperclip staging? No execution requested.")) return;
    lock.current=true;setBusy(true);setReady(false);setNotice(write?"Creating and verifying…":"Checking existing staging tasks…");
    if(write) blockWrites.current=true;
    try {
      const r=await fetch("/api/paperclip/create-demo",{cache:"no-store",...(write?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:true})}:{}),signal:AbortSignal.timeout(45000)});
      const d=await r.json();
      setNotice(typeof d.message==="string"?d.message:typeof d.error==="string"?d.error:`Unexpected response (HTTP ${r.status}).`);
      if(r.ok&&d.verified===true){blockWrites.current=true;await onCreated();}
      else if(!write&&r.ok&&d.canCreate===true&&!blockWrites.current)setReady(true);
    }catch{setNotice(write?"Write outcome uncertain. Inspect Paperclip; do not retry.":"Could not verify staging inventory.");}
    finally{lock.current=false;setBusy(false);}
  }
  return <section className="rounded-xl border border-slate-800 bg-[#121d2e] p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Create staging task</h3><p className="mt-1 text-xs text-slate-400">One fixed synthetic follow-up to ELO-1. No agent assignment or execution.</p></div><button className="rounded-lg bg-blue-600 px-4 py-2 text-sm hover:bg-blue-500 disabled:opacity-40" disabled={disabled||busy} onClick={()=>setOpen(v=>!v)}><Plus size={16} className="mr-1 inline"/>{open?"Close preview":"New demo task"}</button></div>{open&&<div className="mt-4 space-y-3 rounded-lg border border-slate-700 p-4"><p className="font-medium">[DEMO] Prepare CRM intake checklist</p><p className="text-sm text-slate-300">ELO-1 follow-up · Medium priority · Backlog · Unassigned</p><p className="text-sm text-slate-400">Draft a checklist of required access, scope and missing inputs using the previously retrieved client onboarding SOP. Human review only.</p><div className="flex flex-wrap gap-2"><button disabled={busy||disabled} className={button} onClick={()=>void run(false)}>Check existing task</button><button disabled={busy||disabled||!ready} className={button} onClick={()=>void run(true)}>Create in staging</button></div><p role="status" className="text-sm text-slate-200">{notice}</p></div>}</section>;
}
