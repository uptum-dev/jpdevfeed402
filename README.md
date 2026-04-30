# JpDevFeed402

> **x402-enabled tech article feed API** — pay $0.003 USDC per request to get the latest articles from Zenn and Qiita as JSON.

JpDevFeed402 is an [x402](https://x402.org) compatible HTTP API that aggregates developer articles from **[Zenn](https://zenn.dev)** and **[Qiita](https://qiita.com)** — the two largest Japanese developer platforms. AI agents and programmatic clients pay micropayments on the Base network to access fresh article feeds in JSON format.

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
- **Network**: Base mainnet (`base`) — powered by [PayAI facilitator](https://facilitator.payai.network)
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

### With x402 payment (using `x402` + `viem`)

```javascript
import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base } from "viem/chains";
import { createPaymentHeader, selectPaymentRequirements } from "x402/client";

const account = privateKeyToAccount("0xYOUR_PRIVATE_KEY");
const walletClient = createWalletClient({ account, chain: base, transport: http() });

async function fetchWithPayment(url) {
  const res402 = await fetch(url);
  if (res402.status !== 402) return res402;

  const encoded = res402.headers.get("payment-required");
  const paymentRequired = JSON.parse(Buffer.from(encoded, "base64").toString("utf-8"));
  const requirements = selectPaymentRequirements(paymentRequired.accepts);
  const paymentHeader = await createPaymentHeader(walletClient, paymentRequired.x402Version, requirements);

  return fetch(url, { headers: { "X-PAYMENT": paymentHeader } });
}

const res = await fetchWithPayment("https://techfeed402.vercel.app/feed?tag=llm&limit=5");
const { articles } = await res.json();
console.log(articles);
```

### Filter by tag

```javascript
const res = await fetchWithPayment("https://techfeed402.vercel.app/feed?tag=react&limit=10");
```

### Trending articles

```javascript
const res = await fetchWithPayment("https://techfeed402.vercel.app/feed/trending?limit=5");
```

---

## Development

### Prerequisites

- Node.js >= 20
- A wallet address on Base (Sepolia or mainnet) to receive payments
- (Optional) Qiita API token to avoid rate limits

### Setup

```bash
git clone https://github.com/uptum-dev/jpdevfeed402
cd jpdevfeed402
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
| `X402_NETWORK` | No | `base-sepolia` | Network name (`base-sepolia` = Base Sepolia testnet, `base` = Base mainnet) |
| `FACILITATOR_URL` | No | `https://facilitator.payai.network` | x402 facilitator endpoint |
| `QIITA_TOKEN` | No | — | Qiita personal access token |
| `PORT` | No | `3000` | HTTP port |

### Network Notes

| Network | Name | Facilitator |
|---------|------|-------------|
| Base mainnet | `base` | [PayAI](https://facilitator.payai.network) |
| Base Sepolia (testnet) | `base-sepolia` | Public (`https://x402.org/facilitator`) |

---

## Deploy to Vercel

```bash
npm i -g vercel
vercel

# Add environment secrets
vercel env add WALLET_ADDRESS
vercel env add QIITA_TOKEN
# Optionally: vercel env add X402_NETWORK  (base = mainnet, base-sepolia = testnet)
# Optionally: vercel env add FACILITATOR_URL  (default: https://facilitator.payai.network)

vercel --prod
```

---

## x402list Registration

> **Name**: JpDevFeed402  
> **Description**: Aggregates developer articles from Zenn and Qiita — the two largest Japanese developer platforms — into a single JSON feed. Filter by tag (e.g. `llm`, `python`, `react`) and fetch up to 20 articles per request. The `/feed/trending` endpoint returns the highest-liked articles from the last 24 hours.  
> **Price**: $0.003 USDC  
> **Network**: Base Sepolia (`base-sepolia`) / Base mainnet (`base`)  
> **Endpoints**: `GET /feed?tag=<tag>&limit=<n>`, `GET /feed/trending?limit=<n>`  
> **Response**: `{ articles: [{ title, url, tags, published_at, source, likes_count? }] }`

---

## Data Sources

- **[Zenn](https://zenn.dev)** — RSS feed (`https://zenn.dev/feed`)
- **[Qiita](https://qiita.com)** — REST API v2 (`https://qiita.com/api/v2/items`)

---

## License

MIT
