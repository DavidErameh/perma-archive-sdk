import { createHash } from "node:crypto";

export type Hex32 = `0x${string}`;

export function sha256Hex(data: Buffer | Uint8Array): Hex32 {
  return `0x${createHash("sha256").update(data).digest("hex")}`;
}
