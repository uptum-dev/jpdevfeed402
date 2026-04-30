import { serve } from "@hono/node-server";
import { app, NETWORK, PRICE, walletAddress } from "./app";

const port = parseInt(process.env.PORT ?? "3000", 10);

serve({ fetch: app.fetch, port }, () => {
  console.log(`JpDevFeed402 running on http://localhost:${port}`);
  console.log(`Payment receiver: ${walletAddress}`);
  console.log(`Network: ${NETWORK}`);
  console.log(`Price: ${PRICE} per request`);
});
