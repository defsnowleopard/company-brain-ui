import { NextResponse } from "next/server";
import { z } from "zod";

const Base = "https://increase-roas-oauth-gateway.increase-roas.workers.dev";
const Location = "wwetjji8EqcGpqol6JY3";
const Identity = z.object({ kind: z.string(), policy: z.object({
  mode: z.string(), locations: z.array(z.string()),
  writeLocations: z.array(z.string()).optional(), allowOutbound: z.boolean(),
  scopes: z.array(z.string()).optional(),
}) });
const Health = z.object({ locationId: z.literal(Location), name: z.literal("AI Agent Test Account"),
  flags: z.array(z.string()), errors: z.union([
    z.array(z.unknown()), z.record(z.string(), z.unknown()),
    z.number().int().nonnegative(), z.null(),
  ]).optional(),
});
const Pipelines = z.array(z.object({ id: z.string(), name: z.string() }));
function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  if (process.env.NODE_ENV !== "development") return json({ connected: false, error: "Local development only" }, 403);
  const token = process.env.GHL_GATEWAY_KEY;
  if (process.env.GHL_GATEWAY_URL !== Base || process.env.GHL_LOCATION_ID !== Location || !token?.trim()) {
    return json({ connected: false, error: "Missing or mismatched test-account configuration" }, 503);
  }
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
  const read = (path: string) => fetch(Base + path, { headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
  let stage = "gateway identity request";
  try {
    const identity = await read("/api/whoami");
    if (!identity.ok) return json({ connected: false, error: `Gateway identity HTTP ${identity.status}` }, 502);
    stage = "gateway identity response";
    const { policy } = Identity.parse(await identity.json());
    if (!policy.locations.includes(Location)) return json({ connected: false, error: "Test-account read access not confirmed" }, 403);
    stage = "test account health request";
    const response = await read(`/api/health/${Location}`);
    if (!response.ok) return json({ connected: false, error: `Test account health HTTP ${response.status}` }, 502);
    stage = "test account health response";
    const health = Health.parse(await response.json());
    // A numeric count is valid. Null/omitted means the count is not reported,
    // not proof that the underlying CRM is healthy.
    const errorCount = health.errors == null ? null
      : typeof health.errors === "number" ? health.errors
      : Object.keys(health.errors).length;
    if (errorCount !== null && errorCount > 0) return json({ connected: false, error: `Test account reports ${errorCount} health errors` }, 502);

    // The gateway documents list_pipelines as a read-only action despite its POST method.
    // Return only a validated count, not customer data or raw gateway responses.
    let pipelineRead = "Not verified";
    try {
      const pipelines = await fetch(Base + "/api/actions/list_pipelines", {
        method: "POST", headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ locationId: Location }), cache: "no-store",
        redirect: "error", signal: AbortSignal.timeout(10000),
      });
      if (!pipelines.ok) pipelineRead = `HTTP ${pipelines.status}`;
      else {
        const body = await pipelines.json();
        const candidate = Array.isArray(body) ? body : body?.pipelines ?? body?.data?.pipelines ?? body?.result?.pipelines;
        const parsed = Pipelines.safeParse(candidate);
        pipelineRead = parsed.success && body?.ok !== false && body?.success !== false && !body?.error
          ? `${parsed.data.length} pipelines returned` : "Response received; pipeline schema unverified";
      }
    } catch { pipelineRead = "Request failed"; }

    return json({ connected: true, service: "GoHighLevel", location: health.name,
      mode: policy.mode, writeAllowed: policy.writeLocations?.includes(Location) ?? false,
      outboundAllowed: policy.allowOutbound, scopeCount: policy.scopes?.length ?? null,
      flagCount: health.flags.length, errorCount, pipelineRead, lastChecked: new Date().toISOString(),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      const fields = error.issues.map(issue => issue.path.join(".") || "root").join(", ");
      return json({ connected: false, error: `Invalid ${stage}: ${fields}` }, 502);
    }
    const kind = error instanceof Error && ["TimeoutError", "AbortError", "SyntaxError", "TypeError"].includes(error.name)
      ? error.name : "Unexpected error";
    return json({ connected: false, error: `${stage} failed (${kind})` }, 502);
  }
}
