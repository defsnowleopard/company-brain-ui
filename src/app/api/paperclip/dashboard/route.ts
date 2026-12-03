import { NextResponse } from "next/server";

export async function GET() {
  // Restrict this initial integration to local development.
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      { connected: false, error: "Endpoint unavailable" },
      { status: 403 }
    );
  }

  const baseUrl = process.env.PAPERCLIP_BASE_URL;
  const companyId = process.env.PAPERCLIP_COMPANY_ID;
  const apiKey = process.env.PAPERCLIP_API_KEY;

  if (!baseUrl || !companyId || !apiKey) {
    return NextResponse.json(
      {
        connected: false,
        service: "Paperclip",
        error: "Missing Paperclip configuration"
      },
      { status: 503 }
    );
  }

  if (baseUrl !== "https://staging.increaseai.tech") {
    return NextResponse.json(
      { connected: false, error: "Only staging is permitted" },
      { status: 403 }
    );
  }

  try {
    const response = await fetch(
      `${baseUrl}/api/companies/${companyId}/dashboard`,
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json"
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
        redirect: "error"
      }
    );

    if (!response.ok) {
      return NextResponse.json(
        {
          connected: false,
          service: "Paperclip",
          upstreamStatus: response.status
        },
        { status: 502 }
      );
    }

    const data = await response.json();

    return NextResponse.json(
      {
        connected: true,
        service: "Paperclip",
        environment: "staging",
        lastChecked: new Date().toISOString(),
        data
      },
      {
        headers: { "Cache-Control": "no-store" }
      }
    );

  } catch {
    return NextResponse.json(
      {
        connected: false,
        service: "Paperclip",
        error: "Unable to reach Paperclip"
      },
      { status: 502 }
    );
  }
}
