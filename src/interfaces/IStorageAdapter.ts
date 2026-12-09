import type { Hex32 } from "../util/hash.js";
export type { Hex32 };

export interface UploadReceipt {
  provider: "arweave-irys";
  txId: string;
  gatewayUrl: string;
  sha256: Hex32;
  timestamp: number; // unix seconds
  evmTxHash?: Hex32;
}

export type StorageStatus = "available" | "not-found" | "unknown";

export class IntegrityMismatchError extends Error {
  constructor(
    public readonly txId: string,
    public readonly expected: Hex32,
    public readonly actual: Hex32,
  ) {
    super(`Integrity mismatch for ${txId}: expected ${expected}, got ${actual}`);
    this.name = "IntegrityMismatchError";
  }
}

export interface IStorageAdapter {
  uploadBuffer(data: Buffer, tags?: Record<string, string>): Promise<UploadReceipt>;
  uploadFile(filePath: string, tags?: Record<string, string>): Promise<UploadReceipt>;
  /** Raw download. No integrity check. */
  fetchPayload(txId: string): Promise<Buffer>;
  /** Download, recompute SHA-256, throw IntegrityMismatchError if it differs. */
  verifyAndFetch(txId: string, expectedSha256: Hex32): Promise<Buffer>;
  getStatus(txId: string): Promise<StorageStatus>;
}
