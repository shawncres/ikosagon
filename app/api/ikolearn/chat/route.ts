import { budgetSpend, chatEvents, eventStream, NO_STORE, prepare } from "@/lib/ikolearn/service";
import { reply, reqMeta, state } from "../_shared";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST { mode: "chat" | "notice" | "clarify", clarify? ("simpler" | "example" | "question"), lesson? (excerpt), name, focus?, focusParent?, messages, cloud, parents } -> NDJSON stream:
 * {t:"start"} {t:"delta",text}... {t:"cloud",topics,ghosts} {t:"done"}  or  {t:"error",reason}.
 */
export async function POST(request: Request) {
  const p = prepare({ rawBody: await request.text(), ...reqMeta(request), headers: request.headers, env: process.env, state });
  if (!p.ok) return reply(p.out);
  return new Response(eventStream(chatEvents(p.input, p.env, fetch, { spend: budgetSpend(state, process.env, p.byok) })), {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "X-Accel-Buffering": "no", ...NO_STORE },
  });
}
