import { z } from "zod";
import { friendly } from "@/lib/gemini/client";
import { Refusal } from "@/lib/gemini/scout";
import { grow } from "@/lib/grow";
import { allowed } from "@/lib/limit";
import type { GrowEvent } from "@/lib/types";

export const maxDuration = 180;

export async function POST(req: Request) {
  const body = z.object({ topic: z.string().trim().min(3).max(300) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ message: "Type a story first, in a few words." }, { status: 400 });
  if (!allowed(req, "grow", 5, 10)) return Response.json({ message: "That is a lot of searches. Wait a few minutes, or open a field we already grew." }, { status: 429 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(out) {
      const send = (e: GrowEvent) => out.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
      try {
        for await (const e of grow(body.data.topic)) send(e);
      } catch (e) {
        if (!(e instanceof Refusal)) console.error("grow", (e as Error).name, (e as { status?: number }).status ?? "", (e as Error).message?.slice(0, 200));
        send({ type: "error", message: e instanceof Refusal ? e.message : friendly(e) });
      }
      out.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}
