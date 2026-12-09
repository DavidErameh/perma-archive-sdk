import { describe, expect, it, vi } from "vitest";
import { IrysArweaveAdapter, type IrysLike } from "../src/adapters/IrysArweaveAdapter.js";
import { IntegrityMismatchError } from "../src/interfaces/IStorageAdapter.js";
import { sha256Hex } from "../src/util/hash.js";

const TX = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ";
const payload = Buffer.from("hello permanent web");

function makeAdapter(fetchImpl: typeof fetch) {
  const upload = vi.fn(async () => ({ id: TX }));
  const client: IrysLike = { upload };
  const adapter = new IrysArweaveAdapter({
    client,
    gatewayUrl: "https://gw.test/",
    fetchFn: fetchImpl,
    now: () => 1_700_000_000,
  });
  return { adapter, upload };
}

describe("IrysArweaveAdapter", () => {
  it("uploadBuffer attaches the 4 required tags and returns a receipt", async () => {
    const { adapter, upload } = makeAdapter(vi.fn() as never);
    const r = await adapter.uploadBuffer(payload, { "Content-Type": "text/plain", "App-Name": "evil" });
    const tags = Object.fromEntries(
      (upload.mock.calls[0] as unknown as [Buffer, { tags: { name: string; value: string }[] }])[1].tags.map(
        (t) => [t.name, t.value],
      ),
    );
    expect(tags["App-Name"]).toBe("perma-archive-sdk"); // cannot be overridden
    expect(tags["Content-Type"]).toBe("text/plain");
    expect(tags["SHA256-Checksum"]).toBe(sha256Hex(payload));
    expect(tags["Schema-Version"]).toBe("1");
    expect(r).toMatchObject({
      provider: "arweave-irys",
      txId: TX,
      gatewayUrl: `https://gw.test/${TX}`,
      sha256: sha256Hex(payload),
      timestamp: 1_700_000_000,
    });
  });

  it("verifyAndFetch returns data when the hash matches", async () => {
    const f = vi.fn(async () => new Response(payload as unknown as BodyInit, { status: 200 }));
    const { adapter } = makeAdapter(f as never);
    const out = await adapter.verifyAndFetch(TX, sha256Hex(payload));
    expect(out.equals(payload)).toBe(true);
  });

  it("verifyAndFetch throws IntegrityMismatchError on tampered payload", async () => {
    const f = vi.fn(async () => new Response(Buffer.from("tampered") as unknown as BodyInit, { status: 200 }));
    const { adapter } = makeAdapter(f as never);
    await expect(adapter.verifyAndFetch(TX, sha256Hex(payload))).rejects.toBeInstanceOf(
      IntegrityMismatchError,
    );
  });

  it("fetchPayload throws on non-2xx", async () => {
    const f = vi.fn(async () => new Response("nope", { status: 404 }));
    const { adapter } = makeAdapter(f as never);
    await expect(adapter.fetchPayload(TX)).rejects.toThrow(/404/);
  });

  it.each([
    [200, "available"],
    [404, "not-found"],
    [500, "unknown"],
  ])("getStatus maps HTTP %i to %s", async (status, expected) => {
    const f = vi.fn(async () => new Response(null, { status }));
    const { adapter } = makeAdapter(f as never);
    expect(await adapter.getStatus(TX)).toBe(expected);
  });

  it("getStatus returns unknown when fetch throws", async () => {
    const f = vi.fn(async () => {
      throw new Error("network down");
    });
    const { adapter } = makeAdapter(f as never);
    expect(await adapter.getStatus(TX)).toBe("unknown");
  });
});
