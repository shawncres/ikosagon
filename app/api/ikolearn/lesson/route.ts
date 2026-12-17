import { budgetSpend, eventStream, lessonEvents, NO_STORE, prepare } from "@/lib/ikolearn/service";
import { reply, reqMeta, state } from "../_shared";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * POST { name, focus, trail?, known?, wantPath?, ahead?, cloud, parents } -> NDJSON stream (one model call):
 * {t:"start"} {t:"delta",text}... [{t:"path",steps,next,choices,end?}] {t:"done"}  or  {t:"error",reason}.
 */
export async function POST(request: Request) {
  const p = prepare({ rawBody: await request.text(), ...reqMeta(request), headers: request.headers, env: process.env, state, requireFocus: true });
  if (!p.ok) return reply(p.out);
  return new Response(eventStream(lessonEvents(p.input, p.env, fetch, { spend: budgetSpend(state, process.env, p.byok) })), {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "X-Accel-Buffering": "no", ...NO_STORE },
  });
}
