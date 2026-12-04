import { NextResponse } from "next/server";
import { z } from "zod";

const Company = "7f9a569c-86ad-490b-844a-d30f670fcc14";
const Base = "https://staging.increaseai.tech";
const Count = z.number().int().nonnegative();
const Agent = z.object({
  id: z.string(), companyId: z.literal(Company), name: z.string(),
  role: z.string(), title: z.string().nullish(), status: z.string(),
});
const Issue = z.object({
  id: z.string(), companyId: z.literal(Company), title: z.string(),
  identifier: z.string().nullish(), status: z.string(), priority: z.string(),
  assigneeAgentId: z.string().nullish(), assigneeUserId: z.string().nullish(),
});
const Dashboard = z.object({
  companyId: z.literal(Company),
  agents: z.object({active: Count, running: Count, paused: Count, error: Count}),
  tasks: z.object({open: Count, inProgress: Count, blocked: Count, done: Count}),
  costs: z.object({monthSpendCents: Count, monthBudgetCents: Count}),
  pendingApprovals: Count,
});
function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: {"Cache-Control":"no-store"} });
}
export async function GET() {
  if (process.env.NODE_ENV !== "development") return json({connected:false,error:"Local development only"},403);
  const token = process.env.PAPERCLIP_API_KEY;
  if (!token || process.env.PAPERCLIP_BASE_URL !== Base || process.env.PAPERCLIP_COMPANY_ID !== Company) {
    return json({connected:false,error:"Missing or incorrect staging configuration"},503);
  }
  async function read(endpoint: "agents" | "issues" | "dashboard") {
    const response = await fetch(`${Base}/api/companies/${Company}/${endpoint}`, {
      headers: {Authorization:`Bearer ${token}`,Accept:"application/json"},
      cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`${endpoint} returned HTTP ${response.status}`);
    return response.json();
  }
  try {
    const [a,i,d] = await Promise.all([read("agents"),read("issues"),read("dashboard")]);
    const agents = z.array(Agent).parse(a).map(({id,name,role,title,status}) => ({id,name,role,title,status}));
    const tasks = z.array(Issue).parse(i).map(({id,title,identifier,status,priority,assigneeAgentId,assigneeUserId}) => ({id,title,identifier,status,priority,assigneeAgentId,assignedToHuman:Boolean(assigneeUserId)}));
    const dashboard = Dashboard.parse(d);
    return json({connected:true,environment:"staging",lastChecked:new Date().toISOString(),agents,tasks,dashboard});
  } catch (err) {
    const message = err instanceof Error && /^(agents|issues|dashboard) returned HTTP \d{3}$/.test(err.message) ? err.message : "Paperclip request failed or response did not match the expected schema";
    return json({connected:false,error:message},502);
  }
}
