# perma-archive-sdk

TypeScript SDK, CLI, and Sepolia on-chain pointer registry for uploading files to **Arweave via Irys**, enforcing standardized metadata tags, verifying downloaded payloads by recomputing SHA-256 (`IntegrityMismatchError`), and anchoring `(sha256, arweaveTxId)` on-chain in `ArchivePointer.sol`.

![ci](https://github.com/DavidErameh/perma-archive-sdk/actions/workflows/ci.yml/badge.svg)

## Architecture

```mermaid
flowchart TB
  CLI[CLI: upload / verify / fund] --> SDK
  subgraph SDK[SDK]
    IF[[IStorageAdapter]]
    AD[IrysArweaveAdapter]
    PC[ArchivePointerClient]
    H[sha256Hex]
    AD -.implements.-> IF
    AD --> H
  end
  AD -->|upload buffer + tags| IR[Irys devnet]
  IR -->|bundles to| AR[(Arweave)]
  AD -->|GET gateway/txId| GW[Irys gateway]
  PC -->|anchor / getPointer| CT[(ArchivePointer.sol<br/>Sepolia)]
  FUT[Future: IpfsAdapter, FilecoinAdapter] -.plug in.-> IF
```

### Upload, Anchor & Verify Sequence

```mermaid
sequenceDiagram
  participant U as User / CLI
  participant A as IrysArweaveAdapter
  participant I as Irys devnet
  participant P as ArchivePointerClient
  participant C as ArchivePointer (Sepolia)
  participant G as Gateway
  U->>A: uploadFile(doc.pdf)
  A->>A: sha256(buffer) and build 4 tags
  A->>I: upload(buffer, tags)
  I-->>A: txId (43 chars)
  A-->>U: UploadReceipt
  U->>P: anchor(sha256, txId) [--anchor]
  P->>C: anchor(hash, txId)
  C-->>P: tx hash
  Note over U,G: Later: verify
  U->>A: verifyAndFetch(txId, sha256)
  A->>G: GET /txId
  G-->>A: bytes
  A->>A: recompute sha256
  alt match
    A-->>U: Buffer
  else mismatch
    A-->>U: throw IntegrityMismatchError
  end
  U->>P: getPointer(sha256) [--chain]
  P-->>U: txId must equal the one fetched
```

## Install & CLI Usage

Prerequisites: Node.js `>= 20`, Foundry (only needed if recompiling contracts or running `forge test`).

```bash
git clone --recursive https://github.com/DavidErameh/perma-archive-sdk.git
cd perma-archive-sdk
npm ci
npm run build
```

Configure `.env` from `.env.example` (never commit `.env`):

```bash
SEPOLIA_RPC_URL=https://...
PRIVATE_KEY=0x...
ETHERSCAN_API_KEY=...
ARCHIVE_POINTER_ADDRESS=0x...
GATEWAY_URL=https://devnet.irys.xyz
```

### Commands

```bash
# Fund Irys devnet balance (with Sepolia ETH) if needed
npm run cli -- fund 0.01

# Upload a file to Irys devnet and anchor (sha256, txId) on Sepolia
npm run cli -- upload ./doc.pdf --anchor

# Fetch from gateway, recompute SHA-256, and verify against ArchivePointer.sol
npm run cli -- verify <txId> <sha256> --chain
```

Exit codes: `0` OK, `1` integrity mismatch or missing/mismatched on-chain pointer, `2` usage or configuration error.

Example `upload --anchor` receipt:

```json
{
  "provider": "arweave-irys",
  "txId": "<43-char-arweave-txId>",
  "gatewayUrl": "https://devnet.irys.xyz/<43-char-arweave-txId>",
  "sha256": "0x...",
  "timestamp": 1700000000,
  "evmTxHash": "0x..."
}
```

Example `verify --chain` output:

```text
OK (<n> bytes) and on-chain pointer matches
```

## SDK Usage

```ts
import {
  ArchivePointerClient,
  IrysArweaveAdapter,
  createIrysClient,
} from "perma-archive-sdk";

const client = await createIrysClient({
  privateKey: process.env.PRIVATE_KEY!,
  rpcUrl: process.env.SEPOLIA_RPC_URL!,
});

const adapter = new IrysArweaveAdapter({ client });

// 1. Upload with automatic SHA-256 checksum & standard tags
const receipt = await adapter.uploadFile("./doc.pdf");

// 2. Anchor (sha256 -> txId) on Sepolia
const pointer = new ArchivePointerClient({
  rpcUrl: process.env.SEPOLIA_RPC_URL!,
  address: process.env.ARCHIVE_POINTER_ADDRESS! as `0x${string}`,
  privateKey: process.env.PRIVATE_KEY! as `0x${string}`,
});
await pointer.anchor(receipt.sha256, receipt.txId);

// 3. Download and verify integrity (throws IntegrityMismatchError on tampering)
const bytes = await adapter.verifyAndFetch(receipt.txId, receipt.sha256);
```

### Standard Upload Tags

Every upload attaches four non-overridable metadata tags:
- `App-Name`: `perma-archive-sdk`
- `Content-Type`: inferred from file extension (or `application/octet-stream` fallback)
- `SHA256-Checksum`: `0x`-prefixed 32-byte SHA-256 hex digest
- `Schema-Version`: `1`

## Deployed `ArchivePointer` Contract

- **Network:** Ethereum Sepolia
- **Address:** _pending Sepolia deployment_ (`https://sepolia.etherscan.io/address/0x...`)

## Storage Models Comparison

| | **IPFS** | **Arweave (via Irys)** | **Filecoin** |
|---|---|---|---|
| Addressing | Content hash (CID) | Transaction ID | Content hash (CID) + deal/sector IDs |
| Persistence model | Only while at least one node pins it; pinning services are paid and recurring | One-time upfront fee funding an endowment, designed for long-term permanence | Time-bound storage deals that must be renewed |
| Guarantee mechanism | None built in; relies on pinning | Economic endowment and miner incentives | Cryptographic proofs of replication and spacetime, enforced on-chain |
| Cost shape | Recurring | Pay once | Per-deal, per-duration |
| Retrieval | Gateways and DHT, speed varies | Gateways, fast on Irys-bundled data | Separate retrieval market; deal sealing adds delay |
| Good for | Content addressing, caching, sharing | "Write once, keep" archives and receipts | Large-scale, contract-backed cold storage |

## Design Decisions & Limits

- **Irys devnet data is temporary.** Devnet is for testing and has limited retention; mainnet Irys/Arweave is the permanent storage path.
- **Sepolia pointers are test-grade.** `ArchivePointer.sol` maps `bytes32 contentHash` to a 43-character Arweave `txId` once (`AlreadyAnchored` prevents overwriting).
- **Caller-supplied hash verification.** `verifyAndFetch(txId, expectedSha256)` compares against the caller-supplied SHA-256 (and `--chain` cross-checks `ArchivePointer.sol`). Tag-based GraphQL verification is not yet implemented.
- **Offline unit tests.** `npm test` (`vitest run`) injects mocked `IrysLike` and `fetchFn` implementations with zero network calls; live devnet tests run only with `RUN_LIVE=1` (`npm run test:live`).

## Testing

```bash
forge test -vvv        # ArchivePointer.sol unit + fuzz tests (1,000 runs)
npm run typecheck      # tsc --noEmit
npm test               # Vitest unit tests (offline)
npm run build          # Emit dist/ + .d.ts
```

### Verified Test Metrics

- **TypeScript (`vitest run`):** `9` passing (`1` skipped in `tests/live.test.ts` offline)
- **Foundry (`ArchivePointer.sol`):** `6` passing (`5` unit tests, `1` fuzz test at `1,000` runs)
