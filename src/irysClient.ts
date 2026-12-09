import type { IrysLike } from "./adapters/IrysArweaveAdapter.js";

export interface IrysConfig {
  privateKey: string; // 0x-prefixed
  rpcUrl: string; // Sepolia RPC
}

/** Returns the full Irys uploader (also has fund/getLoadedBalance/utils). */
export async function createIrysUploader(cfg: IrysConfig) {
  const { Uploader } = await import("@irys/upload");
  const { Ethereum } = await import("@irys/upload-ethereum");
  return Uploader(Ethereum).withWallet(cfg.privateKey).withRpc(cfg.rpcUrl).devnet();
}

export async function createIrysClient(cfg: IrysConfig): Promise<IrysLike> {
  return (await createIrysUploader(cfg)) as unknown as IrysLike;
}
