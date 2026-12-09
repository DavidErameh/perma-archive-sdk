import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { sha256Hex } from "../util/hash.js";
import {
  IntegrityMismatchError,
  type Hex32,
  type IStorageAdapter,
  type StorageStatus,
  type UploadReceipt,
} from "../interfaces/IStorageAdapter.js";

/** The only slice of the Irys client this SDK needs. Easy to fake in tests. */
export interface IrysLike {
  upload(
    data: Buffer,
    opts?: { tags?: { name: string; value: string }[] },
  ): Promise<{ id: string }>;
}

export interface AdapterOptions {
  client: IrysLike;
  gatewayUrl?: string; // default https://devnet.irys.xyz
  fetchFn?: typeof fetch;
  now?: () => number; // unix seconds
}

const MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".json": "application/json",
  ".txt": "text/plain",
  ".md": "text/markdown",
};

export class IrysArweaveAdapter implements IStorageAdapter {
  private readonly client: IrysLike;
  private readonly gateway: string;
  private readonly fetchFn: typeof fetch;
  private readonly now: () => number;

  constructor(opts: AdapterOptions) {
    this.client = opts.client;
    this.gateway = (opts.gatewayUrl ?? "https://devnet.irys.xyz").replace(/\/+$/, "");
    this.fetchFn = opts.fetchFn ?? fetch;
    this.now = opts.now ?? (() => Math.floor(Date.now() / 1000));
  }

  private url(txId: string): string {
    return `${this.gateway}/${txId}`;
  }

  async uploadBuffer(data: Buffer, tags: Record<string, string> = {}): Promise<UploadReceipt> {
    const sha256 = sha256Hex(data);
    // Caller tags first; required tags last so they cannot be overridden.
    const merged: Record<string, string> = {
      ...tags,
      "App-Name": "perma-archive-sdk",
      "Content-Type": tags["Content-Type"] ?? "application/octet-stream",
      "SHA256-Checksum": sha256,
      "Schema-Version": "1",
    };
    const res = await this.client.upload(data, {
      tags: Object.entries(merged).map(([name, value]) => ({ name, value })),
    });
    return {
      provider: "arweave-irys",
      txId: res.id,
      gatewayUrl: this.url(res.id),
      sha256,
      timestamp: this.now(),
    };
  }

  async uploadFile(filePath: string, tags: Record<string, string> = {}): Promise<UploadReceipt> {
    const data = await readFile(filePath);
    const contentType = MIME[extname(filePath).toLowerCase()] ?? "application/octet-stream";
    return this.uploadBuffer(data, { "Content-Type": contentType, ...tags });
  }

  async fetchPayload(txId: string): Promise<Buffer> {
    const res = await this.fetchFn(this.url(txId));
    if (!res.ok) throw new Error(`Gateway returned ${res.status} for ${txId}`);
    return Buffer.from(await res.arrayBuffer());
  }

  async verifyAndFetch(txId: string, expectedSha256: Hex32): Promise<Buffer> {
    const data = await this.fetchPayload(txId);
    const actual = sha256Hex(data);
    if (actual.toLowerCase() !== expectedSha256.toLowerCase()) {
      throw new IntegrityMismatchError(txId, expectedSha256, actual);
    }
    return data;
  }

  async getStatus(txId: string): Promise<StorageStatus> {
    try {
      const res = await this.fetchFn(this.url(txId), { method: "HEAD" });
      if (res.ok) return "available";
      if (res.status === 404) return "not-found";
      return "unknown";
    } catch {
      return "unknown";
    }
  }
}
