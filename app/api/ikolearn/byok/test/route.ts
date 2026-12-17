import { byokTest } from "@/lib/ikolearn/byok";
import { clientIp, reply } from "../../_shared";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * POST with headers x-ikolearn-provider, x-ikolearn-key, optional x-ikolearn-model -> { ok: true, provider, model }
 * or { ok: false, error }. One minimal completion on the learner's own provider. The key is never stored or logged.
 */
export async function POST(request: Request) {
  const rawBody = await request.text().catch(() => "");
  return reply(await byokTest({
    headers: request.headers,
    rawBody,
    origin: request.headers.get("origin"),
    host: request.headers.get("x-forwarded-host") || request.headers.get("host"),
    ip: clientIp(request),
    env: process.env,
  }));
}
