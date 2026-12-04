import { NextResponse } from "next/server";

const base = "https://staging.increaseai.tech";
const company = "7f9a569c-86ad-490b-844a-d30f670fcc14";
const origin = "http://127.0.0.1:3001";
const title = "[DEMO] Prepare CRM intake checklist";
const parentTitle = "[DEMO] Review Elostirion CRM inquiry";
const description = "Synthetic follow-up for ELO-1. Reference: GBrain SOP 02-client-onboarding. Draft an intake checklist covering required access, approved scope and missing inputs. Human review required. No external communication, spending, production changes or agent execution.";
let busy = false;
let uncertain = false;
const reply = (body: object, status = 200) => NextResponse.json(body, {status, headers:{"Cache-Control":"no-store"}});
function local(request: Request) {
  const host = new URL(request.url).hostname;
  return process.env.NODE_ENV === "development" && ["localhost","127.0.0.1"].includes(host) && request.headers.get("host") === "127.0.0.1:3001";
}
function config() {
  const token = process.env.PAPERCLIP_API_KEY;
  return token && process.env.PAPERCLIP_BASE_URL === base && process.env.PAPERCLIP_COMPANY_ID === company ? token : null;
}
const uuid = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
function inventory(data: unknown) {
  if (!Array.isArray(data) || data.some(x=>!x || typeof x !== "object" || x.companyId !== company)) throw new Error("Unexpected staging inventory");
  return data;
}
async function request(token: string, body?: object) {
  const res = await fetch(`${base}/api/companies/${company}/issues`, {method:body?"POST":"GET",headers:{Authorization:`Bearer ${token}`,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
  if (!res.ok) throw new Error(`Paperclip HTTP ${res.status}`);
  return res.json();
}
function inspect(data: unknown) {
  const issues = inventory(data);
  const parents = issues.filter(x=>x.identifier==="ELO-1" && x.title===parentTitle && uuid(x.id));
  if (parents.length !== 1) throw new Error("ELO-1 could not be verified");
  const parent = parents[0];
  const matches = issues.filter(x=>x.title===title);
  if (matches.length>1) throw new Error("Multiple demo checklist tasks found; inspect Paperclip");
  const task = matches[0];
  if (task && (!uuid(task.id) || typeof task.identifier!=="string" || !/^ELO-\d+$/.test(task.identifier) || task.parentId!==parent.id || task.status!=="backlog" || task.assigneeAgentId!==null || task.assigneeUserId!=null)) throw new Error("Existing checklist task is not in the expected unassigned backlog state; inspect Paperclip");
  return {parent,task};
}
function found(task: {identifier:string}) {
  return reply({verified:true,identifier:task.identifier,message:`${task.identifier} verified in Paperclip: backlog, unassigned. No execution requested.`});
}
export async function GET(req: Request) {
  if(!local(req)) return reply({error:"Local development only"},403);
  const token=config(); if(!token) return reply({error:"Staging configuration mismatch"},403);
  try {
    const {task}=inspect(await request(token));
    if(task) return found(task);
    return reply({verified:false,message:uncertain?"Previous creation outcome uncertain; inspect Paperclip before attempting any new write.":"No matching checklist found. Ready to preview the demo task.",canCreate:!uncertain&&!busy});
  } catch {return reply({error:"Cannot verify the staging inventory; inspect Paperclip."},502);}
}
export async function POST(req: Request) {
  if(!local(req)||req.headers.get("origin")!==origin||req.headers.get("content-type")?.split(";")[0].trim()!=="application/json") return reply({error:"Local same-origin JSON only"},403);
  const token=config(); if(!token) return reply({error:"Staging configuration mismatch"},403);
  if(busy) return reply({error:"Creation already in progress"},409);
  busy=true;
  try {
    const body=await req.json();
    if(body?.confirm!==true||Object.keys(body).length!==1) return reply({error:"Explicit confirmation required"},400);
    const {parent,task}=inspect(await request(token));
    if(task) return found(task);
    if(uncertain) return reply({error:"Previous creation unconfirmed; inspect Paperclip before retrying"},409);
    uncertain=true;
    await request(token,{title,description,parentId:parent.id,status:"backlog",priority:"medium",assigneeAgentId:null,assigneeUserId:null});
    const after=inspect(await request(token));
    if(!after.task) return reply({error:"Write accepted but readback unconfirmed. Inspect Paperclip before retrying."},502);
    uncertain=false;
    return found(after.task);
  } catch {return reply({error:"Creation or verification failed. Inspect Paperclip before retrying; no automatic retry."},502);}
  finally {busy=false;}
}
