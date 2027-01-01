import { z } from "zod";
import { friendly, gemini, THINKER } from "@/lib/gemini/client";
import { GUIDE, TOOLS } from "@/lib/gemini/guide";
import { allowed } from "@/lib/limit";

export const maxDuration = 60;

const Body = z.union([
  z.object({ question: z.string().trim().min(1).max(300), dossier: z.string().max(40_000), previous: z.undefined().optional() }),
  z.object({ question: z.string().trim().min(1).max(300), previous: z.string().max(200) }),
  z.object({ results: z.array(z.object({ id: z.string().max(200), name: z.string().max(60), result: z.string().max(12_000) })).min(1).max(8), previous: z.string().max(200) }),
]);

/** One turn of the conversation. Answers with lines of JSON: text as it is written, then the moves Gemini wants. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ message: "That question could not be read." }, { status: 400 });
  if (!allowed(req, "guide", 60, 10)) return Response.json({ message: "That is a lot of questions. Give the guide a few minutes." }, { status: 429 });
  const b = parsed.data;

  const input =
    "results" in b
      ? b.results.map((r) => ({ type: "function_result" as const, call_id: r.id, name: r.name, result: [{ type: "text" as const, text: r.result }] }))
      : "dossier" in b
        ? `<dossier>\n${b.dossier}\n</dossier>\n\n<question>${b.question}</question>`
        : `<question>${b.question}</question>`;

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(out) {
      const send = (o: unknown) => out.enqueue(enc.encode(`${JSON.stringify(o)}\n`));
      try {
        const events = await gemini().interactions.create({
          model: THINKER,
          system_instruction: GUIDE,
          input,
          tools: TOOLS,
          generation_config: { thinking_level: "low" },
          stream: true,
          ...(b.previous ? { previous_interaction_id: b.previous } : {}),
        });
        const calls = new Map<number, { id: string; name: string; args: string; given: Record<string, unknown> }>();
        for await (const e of events) {
          if (e.event_type === "step.start" && e.step.type === "function_call") calls.set(e.index, { id: e.step.id, name: e.step.name, args: "", given: e.step.arguments ?? {} });
          if (e.event_type === "step.delta") {
            if (e.delta.type === "text") send({ text: e.delta.text });
            if (e.delta.type === "arguments_delta") { const c = calls.get(e.index); if (c) c.args += e.delta.arguments ?? ""; }
          }
          if (e.event_type === "error") throw Object.assign(new Error(e.error?.message ?? "stream error"), { status: /quota|rate|many/.test(String(e.error?.code)) ? 429 : 500 });
          if (e.event_type === "interaction.completed") {
            for (const c of calls.values()) {
              let args = c.given;
              if (c.args) try { args = JSON.parse(c.args) as Record<string, unknown>; } catch { /* keep what came with the step */ }
              send({ call: { id: c.id, name: c.name, args } });
            }
            send({ done: e.interaction.id });
          }
        }
      } catch (e) {
        console.error("guide", (e as { status?: number }).status ?? "", (e as Error).message?.slice(0, 200));
        send({ error: friendly(e) });
      }
      out.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}
