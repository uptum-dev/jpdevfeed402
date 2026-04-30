const QIITA_API_BASE = "https://qiita.com/api/v2";

export interface Article {
  title: string;
  url: string;
  tags: string[];
  published_at: string;
  source: "qiita" | "zenn";
  likes_count?: number;
}

interface QiitaItem {
  title: string;
  url: string;
  tags: Array<{ name: string }>;
  created_at: string;
  likes_count: number;
}

function buildQiitaHeaders(): Record<string, string> {
  const token = process.env.QIITA_TOKEN;
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}

export async function fetchQiitaArticles(options: {
  tag?: string;
  limit?: number;
}): Promise<Article[]> {
  const limit = Math.min(options.limit ?? 10, 20);
  const params = new URLSearchParams({
    per_page: String(limit),
    page: "1",
  });

  if (options.tag) {
    params.set("query", `tag:${options.tag}`);
  }

  const url = `${QIITA_API_BASE}/items?${params}`;
  const res = await fetch(url, {
    headers: buildQiitaHeaders(),
  });

  if (!res.ok) {
    throw new Error(`Qiita API error: ${res.status} ${res.statusText}`);
  }

  const items = (await res.json()) as QiitaItem[];

  return items.map((item) => ({
    title: item.title,
    url: item.url,
    tags: item.tags.map((t) => t.name),
    published_at: item.created_at,
    source: "qiita",
    likes_count: item.likes_count,
  }));
}

export async function fetchQiitaTrending(limit: number = 10): Promise<Article[]> {
  // Fetch recent items sorted by likes (Qiita v2 doesn't have a trending endpoint,
  // so we fetch a larger batch and sort by likes_count locally)
  const batchSize = Math.min(limit * 4, 100);
  const params = new URLSearchParams({
    per_page: String(batchSize),
    page: "1",
  });

  const url = `${QIITA_API_BASE}/items?${params}`;
  const res = await fetch(url, {
    headers: buildQiitaHeaders(),
  });

  if (!res.ok) {
    throw new Error(`Qiita API error: ${res.status} ${res.statusText}`);
  }

  const items = (await res.json()) as QiitaItem[];

  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

  return items
    .filter((item) => new Date(item.created_at) >= cutoff)
    .sort((a, b) => b.likes_count - a.likes_count)
    .slice(0, limit)
    .map((item) => ({
      title: item.title,
      url: item.url,
      tags: item.tags.map((t) => t.name),
      published_at: item.created_at,
      source: "qiita",
      likes_count: item.likes_count,
    }));
}
