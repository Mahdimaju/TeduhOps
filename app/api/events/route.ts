import { connection } from "next/server";
import { readStore, storeEvents } from "@/lib/store";

export async function GET(request: Request) {
  await connection();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const initial = readStore();
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({ type: "connected", revision: initial.revision })}\n\n`
        )
      );

      const onChange = (payload: {
        type: string;
        revision: number;
        at: string;
      }) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        } catch {
          storeEvents.off("change", onChange);
        }
      };

      storeEvents.on("change", onChange);

      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          clearInterval(keepAlive);
        }
      }, 15_000);

      request.signal.addEventListener("abort", () => {
        clearInterval(keepAlive);
        storeEvents.off("change", onChange);
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
