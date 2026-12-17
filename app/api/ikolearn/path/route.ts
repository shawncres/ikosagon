import { pathFor, prepare } from "@/lib/ikolearn/service";
import { reply, reqMeta, state } from "../_shared";

export const runtime = "nodejs";
export const maxDuration = 60;

/** POST { name, focus, trail?, known?, cloud, parents } -> { ok, path: { steps: [names in learning order], next } } (one model call). */
export async function POST(request: Request) {
  const p = prepare({ rawBody: await request.text(), ...reqMeta(request), headers: request.headers, env: process.env, state, requireFocus: true });
  if (!p.ok) return reply(p.out);
  return reply(await pathFor(p.input, p.env));
}
