#!/usr/bin/env node
import "dotenv/config";
import { parseArgs } from "node:util";
import type { Address, Hex } from "viem";
import { IrysArweaveAdapter } from "./adapters/IrysArweaveAdapter.js";
import { ArchivePointerClient } from "./evm/ArchivePointerClient.js";
import { createIrysUploader } from "./irysClient.js";
import { IntegrityMismatchError, type Hex32 } from "./interfaces/IStorageAdapter.js";

function need(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`Missing env var ${name}`);
    process.exit(2);
  }
  return v;
}

function usage(): never {
  console.error(
    "Usage:\n  perma-archive upload <file> [--anchor]\n  perma-archive verify <txId> <sha256> [--chain]\n  perma-archive fund <ethAmount>",
  );
  process.exit(2);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { anchor: { type: "boolean" }, chain: { type: "boolean" } },
});
const [cmd, a, b] = positionals;
const gatewayUrl = process.env.GATEWAY_URL ?? "https://devnet.irys.xyz";

function pointerClient(withKey: boolean) {
  return new ArchivePointerClient({
    rpcUrl: need("SEPOLIA_RPC_URL"),
    address: need("ARCHIVE_POINTER_ADDRESS") as Address,
    privateKey: withKey ? (need("PRIVATE_KEY") as Hex) : undefined,
  });
}

async function main() {
  if (cmd === "upload" && a) {
    const uploader = await createIrysUploader({
      privateKey: need("PRIVATE_KEY"),
      rpcUrl: need("SEPOLIA_RPC_URL"),
    });
    const adapter = new IrysArweaveAdapter({ client: uploader as never, gatewayUrl });
    const receipt = await adapter.uploadFile(a);
    if (values.anchor) {
      receipt.evmTxHash = (await pointerClient(true).anchor(receipt.sha256, receipt.txId)) as Hex32;
    }
    console.log(JSON.stringify(receipt, null, 2));
    return;
  }

  if (cmd === "verify" && a && b) {
    // Verification is read-only: a no-op client is fine because upload() is never called.
    const adapter = new IrysArweaveAdapter({ client: { upload: async () => ({ id: "" }) }, gatewayUrl });
    try {
      const data = await adapter.verifyAndFetch(a, b as Hex32);
      if (values.chain) {
        const p = await pointerClient(false).getPointer(b as Hex);
        if (!p || p.txId !== a) {
          console.error("On-chain pointer missing or points to a different txId");
          process.exit(1);
        }
      }
      console.log(`OK (${data.length} bytes)${values.chain ? " and on-chain pointer matches" : ""}`);
    } catch (e) {
      if (e instanceof IntegrityMismatchError) {
        console.error(e.message);
        process.exit(1);
      }
      throw e;
    }
    return;
  }

  if (cmd === "fund" && a) {
    const uploader = await createIrysUploader({
      privateKey: need("PRIVATE_KEY"),
      rpcUrl: need("SEPOLIA_RPC_URL"),
    });
    const res = await uploader.fund(uploader.utils.toAtomic(Number(a)));
    console.log("Funded:", res);
    return;
  }

  usage();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(2);
});
