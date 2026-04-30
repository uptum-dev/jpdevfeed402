# Techfeed402

> **x402-enabled tech article feed API** — pay $0.003 USDC per request to get the latest articles from Zenn and Qiita as JSON.

Techfeed402 is an [x402](https://x402.org) compatible HTTP API that aggregates Japanese tech articles from [Zenn](https://zenn.dev) and [Qiita](https://qiita.com). AI agents and programmatic clients pay micropayments on the Base network to access fresh article feeds.

---

## Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/` | Free | Health check & service info |
| `GET` | `/feed` | x402 | Latest articles, sorted by date |
| `GET` | `/feed/trending` | x402 | Trending articles from the last 24 hours |

### Query Parameters (`/feed` and `/feed/trending`)

| Parameter | Default | Max | Description |
|-----------|---------|-----|-------------|
| `tag` | — | — | Filter by tag (e.g. `llm`, `python`, `react`) |
| `limit` | `10` | `20` | Number of articles to return |

### Response Format

```json
{
  "articles": [
    {
      "title": "Article title",
      "url": "https://...",
      "tags": ["python", "llm"],
      "published_at": "2025-01-01T00:00:00Z",
      "source": "qiita",
      "likes_count": 42
    }
  ]
}
```

---

## Payment

- **Price**: `$0.003 USDC` per request
- **Default network**: Base Sepolia testnet (`eip155:84532`) — works with the [public x402 facilitator](https://x402.org)
- **Mainnet**: Set `X402_NETWORK=eip155:8453` with a self-hosted facilitator
- **Protocol**: [x402](https://x402.org)

When a request is made without a valid payment, the server responds with `402 Payment Required` and a `payment-required` header containing a Base64-encoded JSON payload with payment instructions. The client attaches proof of payment in the `X-PAYMENT` header on the next request.

---

## Usage

### Free health check

```bash
curl https://your-deployment.vercel.app/
```

### Trigger 402 — see payment requirements

```bash
curl -i https://your-deployment.vercel.app/feed
# HTTP/1.1 402 Payment Required
# payment-required: eyJ4NDAyV...  (Base64 JSON with payment instructions)
```

Decode the payment-required header to inspect it:

```bash
curl -si https://your-deployment.vercel.app/feed \
  | grep payment-required \
  | awk '{print $2}' \
  | base64 -d | jq .
```

### With x402 payment (using x402 TypeScript/JS SDK)

```typescript
import { wrapFetchWithPayment } from "@x402/client";
import { toClientEvmSigner } from "@x402/evm";
import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

const account = privateKeyToAccount("0xYOUR_PRIVATE_KEY");
const walletClient = createWalletClient({ account, chain: baseSepolia, transport: http() });
const signer = await toClientEvmSigner(walletClient);

const fetchWithPayment = wrapFetchWithPayment(fetch, signer);

const res = await fetchWithPayment("https://your-deployment.vercel.app/feed?tag=llm&limit=5");
const { articles } = await res.json();
console.log(articles);
```

### Filter by tag

```typescript
const res = await fetchWithPayment(
  "https://your-deployment.vercel.app/feed?tag=react&limit=10"
);
```

### Trending articles

```typescript
const res = await fetchWithPayment(
  "https://your-deployment.vercel.app/feed/trending?limit=5"
);
```

---

## Development

### Prerequisites

- Node.js >= 20
- A wallet address on Base (Sepolia or mainnet) to receive payments
- (Optional) Qiita API token to avoid rate limits

### Setup

```bash
git clone https://github.com/yourname/techfeed402
cd techfeed402
cp .env.example .env
# Edit .env: set WALLET_ADDRESS (and optionally QIITA_TOKEN)
npm install
npm run dev
```

The server starts at `http://localhost:3000`.

Test the health endpoint:

```bash
curl http://localhost:3000/
```

Test the 402 flow:

```bash
curl -i http://localhost:3000/feed
# → 402 Payment Required with payment-required header
```

### Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `WALLET_ADDRESS` | **Yes** | — | `0x...` address to receive USDC |
| `X402_NETWORK` | No | `eip155:84532` | CAIP-2 network ID (`eip155:84532` = Base Sepolia, `eip155:8453` = Base mainnet) |
| `FACILITATOR_URL` | No | `https://x402.org/facilitator` | x402 facilitator endpoint |
| `QIITA_TOKEN` | No | — | Qiita personal access token |
| `PORT` | No | `3000` | HTTP port |

### Network Notes

| Network | CAIP-2 ID | Facilitator |
|---------|-----------|-------------|
| Base Sepolia (testnet) | `eip155:84532` | Public (`https://x402.org/facilitator`) |
| Base mainnet | `eip155:8453` | Self-hosted or Coinbase CDP |

---

## Deploy to Vercel

```bash
npm i -g vercel
vercel

# Add environment secrets
vercel env add WALLET_ADDRESS
vercel env add QIITA_TOKEN
# Optionally: vercel env add X402_NETWORK  (e.g. eip155:8453 for mainnet)

vercel --prod
```

---

## x402list Registration

> **Name**: Techfeed402  
> **Description**: Aggregates the latest Japanese tech articles from Zenn and Qiita into a single JSON feed. Filter by tag (e.g. `llm`, `python`, `react`) and fetch up to 20 articles per request. The `/feed/trending` endpoint returns the highest-liked articles from the last 24 hours.  
> **Price**: $0.003 USDC  
> **Network**: Base Sepolia (`eip155:84532`) / Base mainnet (`eip155:8453`)  
> **Endpoints**: `GET /feed?tag=<tag>&limit=<n>`, `GET /feed/trending?limit=<n>`  
> **Response**: `{ articles: [{ title, url, tags, published_at, source, likes_count? }] }`

---

## Data Sources

- **[Zenn](https://zenn.dev)** — RSS feed (`https://zenn.dev/feed`)
- **[Qiita](https://qiita.com)** — REST API v2 (`https://qiita.com/api/v2/items`)

---

## License

MIT
