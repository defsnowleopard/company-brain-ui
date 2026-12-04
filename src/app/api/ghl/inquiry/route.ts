// Local synthetic demonstration only. Never deploy this as a public lead endpoint.
const Website = "http://127.0.0.1:3002";
const Host = "127.0.0.1:3001";
const Gateway = "https://increase-roas-oauth-gateway.increase-roas.workers.dev";
const Location = "wwetjji8EqcGpqol6JY3";
const Fixture = {
  name: "Elostirion Demo", email: "elostirion-demo@example.invalid",
  company_name: "Demo Company", employee_count: "10", monthly_revenue: "50000-100000",
  service: "Custom CRM", message: "Synthetic ecosystem demonstration. No outreach requested.",
} as const;
const cors = { "Access-Control-Allow-Origin": Website, "Vary": "Origin", "Cache-Control": "no-store" };
function local(request: Request) {
  return process.env.NODE_ENV === "development" && request.headers.get("host") === Host && request.headers.get("origin") === Website;
}
function json(body: object, status = 200) {
  return Response.json(body, {status, headers: cors});
}
export async function OPTIONS(request: Request) {
  if (!local(request)) return new Response(null, {status: 403});
  return new Response(null, {status: 204, headers: {...cors,
    "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type"}});
}
type Obj = Record<string, unknown>;
function obj(x: unknown): Obj | undefined { return x && typeof x === "object" && !Array.isArray(x) ? x as Obj : undefined; }
function failed(x: unknown): boolean {
  const o = obj(x);
  if (!o) return false;
  return o.ok === false || o.success === false || Boolean(o.error) || [o.data,o.result,o.response].some(v => {
    const p = obj(v); return p && (p.ok === false || p.success === false || Boolean(p.error));
  });
}
function contacts(x: unknown): unknown[] | undefined {
  if (failed(x)) return undefined;
  if (Array.isArray(x)) return x;
  const o = obj(x);
  if (!o) return undefined;
  for (const v of [o.contacts, obj(o.data)?.contacts, obj(o.result)?.contacts,
    obj(o.response)?.contacts, obj(obj(o.result)?.data)?.contacts, o.data, o.result]) {
    if (Array.isArray(v)) return v;
  }
  return undefined;
}
// Match only records inside the expected, location-scoped action result.
function verifiedContacts(x: unknown): Obj[] {
  const envelope = obj(x);
  if (!envelope || failed(x) || envelope.ok !== true ||
      envelope.action !== "find_contact" || envelope.locationId !== Location) return [];
  const matches = new Map<string, Obj>();
  let unsafe = false;
  function visit(v: unknown, depth = 0) {
    if (depth > 12) { unsafe = true; return; }
    if (Array.isArray(v)) { for (const item of v) visit(item, depth + 1); return; }
    const o = obj(v);
    if (!o) return;
    if (failed(o)) { unsafe = true; return; }
    if (o.email === Fixture.email && typeof o.id === "string" && o.id.trim() &&
        (o.locationId === undefined || o.locationId === Location)) {
      matches.set(o.id, o);
      return;
    }
    for (const child of Object.values(o)) visit(child, depth + 1);
  }
  visit(envelope.result);
  return unsafe ? [] : [...matches.values()];
}
function shape(x: unknown) {
  const keys = (v: unknown) => Object.keys(obj(v) ?? {}).filter(k => /^[a-zA-Z_][a-zA-Z0-9_]{0,40}$/.test(k)).slice(0,20);
  const o = obj(x);
  return { root: Array.isArray(x) ? ["array"] : keys(x), data: keys(o?.data), result: keys(o?.result), response: keys(o?.response) };
}
// Verify the already-created staging handoff; never create or activate an agent here.
async function readHandoff() {
  const base = "https://staging.increaseai.tech";
  const company = "7f9a569c-86ad-490b-844a-d30f670fcc14";
  const token = process.env.PAPERCLIP_API_KEY;
  if (!token || process.env.PAPERCLIP_BASE_URL !== base || process.env.PAPERCLIP_COMPANY_ID !== company)
    return {verified:false, reason:"Staging configuration mismatch"};
  try {
    const response = await fetch(`${base}/api/companies/${company}/issues`, {
      method:"GET", headers:{Authorization:`Bearer ${token}`, Accept:"application/json"},
      cache:"no-store", redirect:"error", signal:AbortSignal.timeout(10000)
    });
    if (!response.ok) return {verified:false, reason:`Paperclip lookup HTTP ${response.status}`};
    const items: unknown = await response.json();
    if (!Array.isArray(items)) return {verified:false, reason:"Unexpected task inventory"};
    const matching = items.map(obj).filter(t => t?.title === "[DEMO] Review Elostirion CRM inquiry");
    const t = matching[0];
    if (matching.length !== 1 || !t || t.identifier !== "ELO-1" || typeof t.id !== "string" || !t.id ||
        (t.companyId !== undefined && t.companyId !== company) || typeof t.description !== "string" ||
        !t.description.includes("Reference: GBrain SOP 02-client-onboarding.") ||
        !t.description.includes("Synthetic Elostirion website inquiry."))
      return {verified:false, reason:"Expected unique staging task or SOP reference not verified"};
    const approvedWorker = process.env.PAPERCLIP_DEMO_ASSIGN_AGENT_ID;
    const assigned = Boolean(approvedWorker && approvedWorker !== "dc15f983-c8dd-4164-aad7-a66d3ee0eacb" && t.assigneeAgentId === approvedWorker);
    if (t.status !== "backlog" || (t.assigneeAgentId !== null && !assigned) || t.assigneeUserId != null)
      return {verified:false, reason:"Task is no longer in the expected backlog ownership state"};
    return {verified:true, identifier:"ELO-1", status:"backlog", sop:"02-client-onboarding", assigned};
  } catch { return {verified:false, reason:"Paperclip lookup failed"}; }
}
export async function POST(request: Request) {
  if (!local(request)) return new Response(null, {status: 403});
  if (!request.headers.get("content-type")?.startsWith("application/json")) return json({ok:false,error:"JSON required"},415);
  const token = process.env.GHL_GATEWAY_KEY;
  if (!token || process.env.GHL_GATEWAY_URL !== Gateway || process.env.GHL_LOCATION_ID !== Location)
    return json({ok:false,error:"Test CRM configuration mismatch"},503);
  let mode: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return json({ok:false,error:"Request too large"},413);
    const body = obj(JSON.parse(raw));
    const form = obj(body?.form);
    mode = body?.mode;
    if (!form || (mode !== "preview" && mode !== "create") ||
      Object.keys(form).length !== Object.keys(Fixture).length ||
      !Object.entries(Fixture).every(([k,v]) => form[k] === v))
      return json({ok:false,error:"Use the supplied synthetic demo inquiry only"},400);
  } catch { return json({ok:false,error:"Invalid inquiry"},400); }
  const headers = {Authorization:`Bearer ${token}`,Accept:"application/json","Content-Type":"application/json"};
  const call = async (path: string, params?: object) => {
    const res = await fetch(Gateway + path, {method:params ? "POST" : "GET",headers,
      ...(params ? {body:JSON.stringify({locationId:Location,params})} : {}),
      cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
    let data: unknown;
    try { data = await res.json(); } catch { data = null; }
    return {status:res.status,ok:res.ok && data !== null && !failed(data),data};
  };
  const contact = {firstName:"Elostirion",lastName:"Demo",email:Fixture.email,source:"Elostirion synthetic demo",dnd:true};
  const note = `Synthetic inquiry\nCompany: ${Fixture.company_name}\nEmployees: ${Fixture.employee_count}\nMonthly revenue: ${Fixture.monthly_revenue}\nService: ${Fixture.service}\nMessage: ${Fixture.message}`;
  let writeAttempted = false;
  try {
    const identity = await call("/api/whoami");
    const policy = obj(obj(identity.data)?.policy);
    if (!identity.ok || !policy || !Array.isArray(policy.locations) || !policy.locations.includes(Location))
      return json({ok:false,error:"Test account read permission not verified"},403);
    const permitted = policy.mode === "write" && Array.isArray(policy.writeLocations) && policy.writeLocations.includes(Location) &&
      policy.allowOutbound === false && policy.allowSpend === false && policy.allowDelete === false && policy.allowAgencyWrite === false && policy.allowWorkflowPublish === false;
    const ownerEnabled = process.env.ELOSTIRION_TEST_WRITES === "approved-workflows-disabled";
    const lookup = await call("/api/actions/find_contact", {email:Fixture.email,limit:1});
    if (!lookup.ok) return json({ok:false,error:`CRM lookup failed (HTTP ${lookup.status})`},502);
    const found = contacts(lookup.data);
    const matches = verifiedContacts(lookup.data);
    const existingVerified = matches.length === 1 && matches[0].dnd === true;
    // This checkpoint is read-only: the one approved synthetic write already ran.
    // Keep the creation path disabled even when lookup indexing is delayed.
    const checkpointReadOnly = true;
    const available = Array.isArray(found) && found.length === 0 && matches.length === 0;
    const writeEnabled = Boolean(!checkpointReadOnly && ownerEnabled && permitted && available);
    if (mode === "preview") return json({ok:true,mode:"preview",crmWritten:false,
      lookupStatus:lookup.status,lookupCount:matches.length || (found?.length ?? null),lookupShape:shape(lookup.data),
      existingVerified,
      handoff: existingVerified ? await readHandoff() : {verified:false,reason:"CRM contact not verified"},
      writeEnabled,contact,preparedNote:note,location:"AI Agent Test Account"});
    if (!writeEnabled) return json({ok:false,error:"Write disabled, permission not verified, or lookup not empty/recognized"},409);
    // Only after owner confirms test workflows and external side effects are disabled.
    // Do not retry a write automatically; a timeout can occur after the record is saved.
    writeAttempted = true;
    const saved = await call("/api/actions/upsert_contact", {contact});
    if (!saved.ok) return json({ok:false,error:`CRM write unconfirmed (HTTP ${saved.status}); check GHL before retrying`,writeAttempted:true},502);
    const verify = await call("/api/actions/find_contact", {email:Fixture.email,limit:1});
    const confirmed = verifiedContacts(verify.data);
    const verified = verify.ok && confirmed.length === 1 && confirmed[0].dnd === true;
    if (!verified) return json({ok:false,error:"Write accepted but readback unconfirmed; check GHL before retrying",writeAttempted:true},502);
    return json({ok:true,mode:"create",crmWritten:true,location:"AI Agent Test Account",noteSaved:false});
  } catch { return json({ok:false,error:writeAttempted ? "Write outcome unknown; check GHL before retrying" : "Gateway request failed",writeAttempted},502); }
}
