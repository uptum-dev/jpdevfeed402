/**
 * x402 payment test script
 * Usage:
 *   $env:PRIVATE_KEY="0xYourPrivateKeyHere"
 *   node scripts/test-payment.mjs
 */

import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";
import { createPaymentHeader, selectPaymentRequirements } from "x402/client";

const API_URL = "https://techfeed402.vercel.app";
let PRIVATE_KEY = process.env.PRIVATE_KEY;

if (!PRIVATE_KEY) {
  console.error("❌ PRIVATE_KEY が設定されていません");
  console.error('   PowerShell: $env:PRIVATE_KEY="秘密鍵"');
  process.exit(1);
}

// MetaMask は 0x なしでコピーされるので自動補完
if (!PRIVATE_KEY.startsWith("0x")) {
  PRIVATE_KEY = "0x" + PRIVATE_KEY;
}

const account = privateKeyToAccount(PRIVATE_KEY);
console.log("✅ Wallet:", account.address);

const walletClient = createWalletClient({
  account,
  chain: baseSepolia,
  transport: http(),
});

async function fetchWithPayment(url) {
  // 1回目: 402 を受け取って支払い情報を取得
  const res402 = await fetch(url);
  if (res402.status !== 402) return res402;

  const encoded = res402.headers.get("payment-required");
  if (!encoded) throw new Error("payment-required header missing");

  const paymentRequired = JSON.parse(
    Buffer.from(encoded, "base64").toString("utf-8")
  );

  // 支払い方法を選択（Base Sepolia USDC）
  const requirements = selectPaymentRequirements(paymentRequired.accepts);

  // 署名付き支払いヘッダーを作成
  const paymentHeader = await createPaymentHeader(
    walletClient,
    paymentRequired.x402Version,
    requirements
  );

  // 2回目: 支払いヘッダー付きでリクエスト
  return fetch(url, {
    headers: { "X-PAYMENT": paymentHeader },
  });
}

async function test(label, url) {
  console.log(`\n--- ${label} ---`);
  try {
    const res = await fetchWithPayment(url);
    const data = await res.json();
    console.log("Status:", res.status);
    if (data.articles && data.articles.length > 0) {
      data.articles.forEach((a, i) => {
        console.log(`\n[${i + 1}] ${a.title}`);
        console.log(`    ${a.url}`);
        console.log(`    source: ${a.source}  tags: ${a.tags.slice(0, 3).join(", ")}`);
      });
    } else {
      console.log(JSON.stringify(data, null, 2));
    }
  } catch (err) {
    console.error("Error:", err.message);
  }
}

await test("GET /feed?tag=llm&limit=3", `${API_URL}/feed?tag=llm&limit=3`);
await test("GET /feed/trending?limit=3", `${API_URL}/feed/trending?limit=3`);
