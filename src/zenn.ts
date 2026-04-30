import Parser from "rss-parser";
import type { Article } from "./qiita.js";

const ZENN_RSS_URL = "https://zenn.dev/feed";

interface ZennRssItem {
  title?: string;
  link?: string;
  categories?: string[];
  pubDate?: string;
  isoDate?: string;
}

const parser = new Parser<Record<string, unknown>, ZennRssItem>({
  customFields: {
    item: ["categories"],
  },
});

export async function fetchZennArticles(options: {
  tag?: string;
  limit?: number;
}): Promise<Article[]> {
  const limit = Math.min(options.limit ?? 10, 20);

  const feed = await parser.parseURL(ZENN_RSS_URL);

  let items = feed.items as ZennRssItem[];

  if (options.tag) {
    const tagLower = options.tag.toLowerCase();
    items = items.filter((item) =>
      item.categories?.some((c) => c.toLowerCase().includes(tagLower)) ||
      item.title?.toLowerCase().includes(tagLower)
    );
  }

  return items.slice(0, limit).map((item) => ({
    title: item.title ?? "(no title)",
    url: item.link ?? "",
    tags: item.categories ?? [],
    published_at: item.isoDate ?? item.pubDate ?? new Date().toISOString(),
    source: "zenn" as const,
  }));
}

export async function fetchZennTrending(limit: number = 10): Promise<Article[]> {
  // Zenn RSS feed is already sorted by recency/popularity
  // Filter to last 24h as a proxy for trending
  const feed = await parser.parseURL(ZENN_RSS_URL);
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const items = (feed.items as ZennRssItem[]).filter((item) => {
    const date = item.isoDate ?? item.pubDate;
    return date ? new Date(date) >= cutoff : false;
  });

  return items.slice(0, limit).map((item) => ({
    title: item.title ?? "(no title)",
    url: item.link ?? "",
    tags: item.categories ?? [],
    published_at: item.isoDate ?? item.pubDate ?? new Date().toISOString(),
    source: "zenn" as const,
  }));
}
