import {
  createPublicClient,
  createWalletClient,
  http,
  zeroAddress,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { archivePointerAbi } from "./abi.js";

export interface PointerConfig {
  rpcUrl: string;
  address: Address;
  privateKey?: Hex; // required only for anchor()
}

export interface OnChainPointer {
  submitter: Address;
  timestamp: number;
  txId: string;
}

export class ArchivePointerClient {
  private readonly pub;
  constructor(private readonly cfg: PointerConfig) {
    this.pub = createPublicClient({ chain: sepolia, transport: http(cfg.rpcUrl) });
  }

  async anchor(contentHash: Hex, txId: string): Promise<Hex> {
    if (!this.cfg.privateKey) throw new Error("PRIVATE_KEY is required to anchor");
    const wallet = createWalletClient({
      account: privateKeyToAccount(this.cfg.privateKey),
      chain: sepolia,
      transport: http(this.cfg.rpcUrl),
    });
    const hash = await wallet.writeContract({
      address: this.cfg.address,
      abi: archivePointerAbi,
      functionName: "anchor",
      args: [contentHash, txId],
    });
    await this.pub.waitForTransactionReceipt({ hash });
    return hash;
  }

  async getPointer(contentHash: Hex): Promise<OnChainPointer | null> {
    const p = await this.pub.readContract({
      address: this.cfg.address,
      abi: archivePointerAbi,
      functionName: "getPointer",
      args: [contentHash],
    });
    if (p.submitter === zeroAddress) return null;
    return { submitter: p.submitter, timestamp: Number(p.timestamp), txId: p.txId };
  }
}
