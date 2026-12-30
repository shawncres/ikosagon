type RedisConfig = { url: string; token: string };

export function getRedisConfig(): RedisConfig | null {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
  if (!url.trim() || !token.trim()) return null;
  return { url: url.replace(/\/$/, ""), token };
}

export function ratingsConfigured(): boolean {
  return getRedisConfig() !== null;
}

async function redisFetch(path: string, body: unknown): Promise<unknown> {
  const config = getRedisConfig();
  if (!config) throw new Error("Redis is not configured");
  const response = await fetch(`${config.url}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Redis HTTP ${response.status}`);
  }
  return response.json();
}

export async function redisCommand(command: (string | number)[]): Promise<unknown> {
  const payload = (await redisFetch("", command)) as { result?: unknown; error?: string };
  if (payload && typeof payload === "object" && "error" in payload && payload.error) {
    throw new Error(String(payload.error));
  }
  return payload?.result;
}

export async function redisPipeline(commands: (string | number)[][]): Promise<unknown[]> {
  const payload = (await redisFetch("/pipeline", commands)) as Array<{ result?: unknown; error?: string }>;
  if (!Array.isArray(payload)) throw new Error("Redis pipeline returned a non-array");
  return payload.map((entry) => {
    if (entry?.error) throw new Error(String(entry.error));
    return entry?.result;
  });
}

export function hashFields(result: unknown): Record<string, string> {
  if (!result) return {};
  if (Array.isArray(result)) {
    const out: Record<string, string> = {};
    for (let i = 0; i < result.length; i += 2) {
      const key = result[i];
      const value = result[i + 1];
      if (typeof key === "string") out[key] = value == null ? "" : String(value);
    }
    return out;
  }
  if (typeof result === "object") {
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(result as Record<string, unknown>)) {
      out[key] = value == null ? "" : String(value);
    }
    return out;
  }
  return {};
}
