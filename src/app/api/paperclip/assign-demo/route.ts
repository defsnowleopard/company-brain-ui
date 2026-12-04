import { NextResponse } from "next/server";

const Base = "https://staging.increaseai.tech";
const Company = "7f9a569c-86ad-490b-844a-d30f670fcc14";
const ApiIdentity = "dc15f983-c8dd-4164-aad7-a66d3ee0eacb";
const Origin = "http://127.0.0.1:3001";
const Title = "[DEMO] Review Elostirion CRM inquiry";
let busy = false;
const reply = (body: object, status = 200) => NextResponse.json(body, {status, headers:{"Cache-Control":"no-store"}});
function local(request: Request) {
  return process.env.NODE_ENV === "development" && request.headers.get("host") === "127.0.0.1:3001" && [Origin, "http://localhost:3001"].includes(new URL(request.url).origin);
}
function config() {
  const token = process.env.PAPERCLIP_API_KEY;
  const worker = process.env.PAPERCLIP_DEMO_ASSIGN_AGENT_ID;
  if (!token || process.env.PAPERCLIP_BASE_URL !== Base || process.env.PAPERCLIP_COMPANY_ID !== Company || !worker || worker === ApiIdentity || !/^[a-f0-9-]{36}$/i.test(worker)) return null;
  return {token,worker};
}
async function upstream(path: string, token: string, body?: object) {
  const response = await fetch(Base + path, {method:body?"PATCH":"GET",headers:{Authorization:`Bearer ${token}`,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw new Error(`Paperclip HTTP ${response.status}`);
  return response.json();
}
async function snapshot(c: NonNullable<ReturnType<typeof config>>) {
  const [agents,issues] = await Promise.all([upstream(`/api/companies/${Company}/agents`,c.token),upstream(`/api/companies/${Company}/issues`,c.token)]);
  if (!Array.isArray(agents) || !Array.isArray(issues)) throw new Error("Unexpected inventory");
  const agent = agents.find(a=>a.id===c.worker && a.companyId===Company && a.status==="idle" && typeof a.name==="string");
  const matches = issues.filter(i=>i.companyId===Company && i.identifier==="ELO-1" && i.title===Title);
  const task = matches.length===1 ? matches[0] : null;
  return {agent,task};
}
export async function GET(request: Request) {
  if (!local(request)) return reply({error:"Local development only"},403);
  const c=config();
  if (!c) return reply({ready:false,message:"Waiting for Alex to authorize a separate staging worker ID."});
  try {
    const {agent,task}=await snapshot(c);
    if (!agent || !task || task.status!=="backlog" || task.assigneeUserId) return reply({ready:false,message:"Approved idle worker or eligible backlog task not available."});
    if (task.assigneeAgentId) return reply({ready:false,message:task.assigneeAgentId===agent.id?"ELO-1 is already assigned to the approved worker.":"ELO-1 already has an owner; no reassignment allowed."});
    return reply({ready:true,agent:{id:agent.id,name:agent.name},message:"ELO-1 is eligible for a parked assignment."});
  } catch { return reply({ready:false,message:"Could not verify assignment prerequisites."},502); }
}
export async function POST(request: Request) {
  if (!local(request) || request.headers.get("origin")!==Origin || !request.headers.get("content-type")?.startsWith("application/json")) return reply({error:"Local same-origin JSON only"},403);
  const c=config();
  if (!c) return reply({error:"Approved staging worker not configured"},403);
  if (busy) return reply({error:"Assignment already being checked"},409);
  busy=true;
  try {
    const body=await request.json();
    if (body?.confirm!==true || body?.agentId!==c.worker) return reply({error:"Explicit confirmation and approved worker required"},400);
    const {agent,task}=await snapshot(c);
    if (!agent || !task || task.status!=="backlog" || task.assigneeUserId || task.assigneeAgentId || typeof task.id!=="string" || !/^[a-f0-9-]{36}$/i.test(task.id)) return reply({error:"Task or worker no longer eligible; refresh before proceeding"},409);
    await upstream(`/api/issues/${task.id}`,c.token,{assigneeAgentId:agent.id,status:"backlog"});
    const after=await snapshot(c);
    if (after.task?.id!==task.id || after.task.status!=="backlog" || after.task.assigneeAgentId!==agent.id || after.task.assigneeUserId) return reply({error:"Write readback unconfirmed; inspect Paperclip before retrying"},502);
    return reply({verified:true,message:`ELO-1 assigned to ${agent.name}; status remains backlog. No execution requested.`});
  } catch (error) {
    const detail=error instanceof Error && /^Paperclip HTTP \d{3}$/.test(error.message)?error.message:"Assignment or readback failed";
    return reply({error:`${detail}; inspect Paperclip before retrying.`},502);
  } finally {busy=false;}
}
