import { Hono } from "hono";
import type { Context, Next } from "hono";
import { fetchQiitaArticles, fetchQiitaTrending } from "./qiita";
import { fetchZennArticles, fetchZennTrending } from "./zenn";
import type { Article } from "./qiita";

const PRICE = "$0.003";
const FACILITATOR_URL =
  process.env.FACILITATOR_URL ?? "https://x402.org/facilitator";
const NETWORK = process.env.X402_NETWORK ?? "base-sepolia";
// USDC on Base Sepolia
const USDC_ADDRESS = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
// Amount in USDC micro-units: $0.003 = 3000
const AMOUNT = "3000";
const MAX_TIMEOUT = 300;

function getWalletAddress(): string {
  const addr = process.env.WALLET_ADDRESS;
  if (!addr || !addr.startsWith("0x")) {
    throw new Error("WALLET_ADDRESS env var must be set to a valid 0x address");
  }
  return addr;
}

function parseLimit(raw: string | undefined): number {
  const n = parseInt(raw ?? "10", 10);
  if (isNaN(n) || n < 1) return 10;
  return Math.min(n, 20);
}

function deduplicateArticles(articles: Article[]): Article[] {
  const seen = new Set<string>();
  return articles.filter((a) => {
    if (seen.has(a.url)) return false;
    seen.add(a.url);
    return true;
  });
}

const walletAddress = getWalletAddress();

function buildPaymentRequired(url: string, description: string) {
  return {
    x402Version: 1,
    error: "Payment required",
    accepts: [
      {
        scheme: "exact",
        network: NETWORK,
        maxAmountRequired: AMOUNT,
        resource: url,
        description,
        mimeType: "",
        payTo: walletAddress,
        maxTimeoutSeconds: MAX_TIMEOUT,
        asset: USDC_ADDRESS,
        extra: { name: "USDC", version: "2" },
      },
    ],
  };
}

async function verifyAndSettle(
  paymentHeader: string,
  url: string,
  description: string
): Promise<{ ok: boolean; error?: string }> {
  let paymentPayload: unknown;
  try {
    paymentPayload = JSON.parse(
      Buffer.from(paymentHeader, "base64").toString("utf-8")
    );
  } catch {
    return { ok: false, error: "Invalid payment header encoding" };
  }

  const paymentRequirements = {
    scheme: "exact",
    network: NETWORK,
    maxAmountRequired: AMOUNT,
    resource: url,
    description,
    mimeType: "",
    payTo: walletAddress,
    maxTimeoutSeconds: MAX_TIMEOUT,
    asset: USDC_ADDRESS,
    extra: { name: "USDC", version: "2" },
  };

  // Verify
  const verifyRes = await fetch(`${FACILITATOR_URL}/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paymentPayload, paymentRequirements }),
  });

  if (!verifyRes.ok) {
    const body = await verifyRes.text().catch(() => "");
    return { ok: false, error: `Facilitator verify error: ${verifyRes.status} ${body}` };
  }

  const verifyResult = (await verifyRes.json()) as { isValid: boolean; invalidReason?: string };
  if (!verifyResult.isValid) {
    return { ok: false, error: verifyResult.invalidReason ?? "Payment invalid" };
  }

  // Settle
  const settleRes = await fetch(`${FACILITATOR_URL}/settle`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paymentPayload, paymentRequirements }),
  });

  if (!settleRes.ok) {
    return { ok: false, error: `Facilitator settle error: ${settleRes.status}` };
  }

  const settleResult = (await settleRes.json()) as { success: boolean; error?: string };
  if (!settleResult.success) {
    return { ok: false, error: settleResult.error ?? "Settlement failed" };
  }

  return { ok: true };
}

function x402Guard(description: string) {
  return async (c: Context, next: Next) => {
    const paymentHeader = c.req.header("X-PAYMENT");

    if (!paymentHeader) {
      const paymentRequired = buildPaymentRequired(c.req.url, description);
      const encoded = Buffer.from(JSON.stringify(paymentRequired)).toString("base64");
      return c.newResponse("{}", 402, {
        "content-type": "application/json",
        "payment-required": encoded,
      });
    }

    try {
      const result = await verifyAndSettle(paymentHeader, c.req.url, description);
      if (!result.ok) {
        return c.json({ error: result.error ?? "Payment verification failed" }, 402);
      }
    } catch (err) {
      console.error("Payment processing error:", err);
      return c.json({ error: "Payment processing failed" }, 500);
    }

    await next();
  };
}

const app = new Hono();

app.get("/", (c) =>
  c.json({
    name: "JpDevFeed402",
    version: "1.0.0",
    description: "x402-enabled tech article feed API (Zenn + Qiita)",
    endpoints: {
      "GET /feed": "Latest articles (query: tag, limit)",
      "GET /feed/trending": "Trending articles from the last 24h",
    },
    price: PRICE,
    network: NETWORK,
    facilitator: FACILITATOR_URL,
  })
);

app.use("/feed", x402Guard("Latest tech articles from Zenn and Qiita"));
app.use(
  "/feed/trending",
  x402Guard("Trending tech articles from the last 24 hours")
);

app.get("/feed", async (c) => {
  const tag = c.req.query("tag") || undefined;
  const limit = parseLimit(c.req.query("limit"));

  const [qiitaResult, zennResult] = await Promise.allSettled([
    fetchQiitaArticles({ tag, limit }),
    fetchZennArticles({ tag, limit }),
  ]);

  const articles: Article[] = [];
  if (qiitaResult.status === "fulfilled") articles.push(...qiitaResult.value);
  else console.error("Qiita fetch failed:", qiitaResult.reason);

  if (zennResult.status === "fulfilled") articles.push(...zennResult.value);
  else console.error("Zenn fetch failed:", zennResult.reason);

  if (articles.length === 0) {
    return c.json({ error: "Failed to fetch articles from all sources" }, 502);
  }

  const sorted = deduplicateArticles(articles).sort(
    (a, b) =>
      new Date(b.published_at).getTime() - new Date(a.published_at).getTime()
  );

  return c.json({ articles: sorted.slice(0, limit) });
});

app.get("/feed/trending", async (c) => {
  const limit = parseLimit(c.req.query("limit"));

  const [qiitaResult, zennResult] = await Promise.allSettled([
    fetchQiitaTrending(limit),
    fetchZennTrending(limit),
  ]);

  const articles: Article[] = [];
  if (qiitaResult.status === "fulfilled") articles.push(...qiitaResult.value);
  else console.error("Qiita trending fetch failed:", qiitaResult.reason);

  if (zennResult.status === "fulfilled") articles.push(...zennResult.value);
  else console.error("Zenn trending fetch failed:", zennResult.reason);

  if (articles.length === 0) {
    return c.json(
      { error: "No trending articles found in the last 24 hours" },
      404
    );
  }

  const sorted = deduplicateArticles(articles).sort(
    (a, b) => (b.likes_count ?? 0) - (a.likes_count ?? 0)
  );

  return c.json({ articles: sorted.slice(0, limit) });
});

app.notFound((c) =>
  c.json(
    { error: "Not found. Available: GET /feed, GET /feed/trending" },
    404
  )
);

app.onError((err, c) => {
  console.error("Unhandled error:", err);
  return c.json({ error: "Internal server error" }, 500);
});

export { app, NETWORK, FACILITATOR_URL, PRICE, walletAddress };
