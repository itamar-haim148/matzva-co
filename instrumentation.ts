/** Partial leads: email the owner about forms abandoned after name + phone (kill switch PARTIAL_LEADS=0). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.PARTIAL_LEADS === "0") return;
  const g = globalThis as typeof globalThis & { __partialSweep?: NodeJS.Timeout };
  if (g.__partialSweep) return;
  // Dynamic import inside the runtime check keeps node-only code out of the edge bundle.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { sweepPartials } = await import("@/lib/partial-leads");
    g.__partialSweep = setInterval(() => {
      sweepPartials().catch((err: unknown) => console.error("[partial] sweep failed", (err as Error).message));
    }, 60_000);
    g.__partialSweep.unref();
  }
}
