import { describe, expect, it } from "vitest";
import { IrysArweaveAdapter } from "../src/adapters/IrysArweaveAdapter.js";
import { createIrysClient } from "../src/irysClient.js";

describe.skipIf(!process.env.RUN_LIVE)("live Irys devnet", () => {
  it("uploads a tiny buffer and fetches it back with integrity check", async () => {
    const client = await createIrysClient({
      privateKey: process.env.PRIVATE_KEY!,
      rpcUrl: process.env.SEPOLIA_RPC_URL!,
    });
    const adapter = new IrysArweaveAdapter({ client });
    const receipt = await adapter.uploadBuffer(Buffer.from(`perma-archive live ${Date.now()}`));
    expect(receipt.txId).toHaveLength(43);
    // Gateway propagation can take a few seconds.
    let ok = false;
    for (let i = 0; i < 10 && !ok; i++) {
      try {
        await adapter.verifyAndFetch(receipt.txId, receipt.sha256);
        ok = true;
      } catch {
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
    expect(ok).toBe(true);
  }, 60_000);
});
