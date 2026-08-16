import type { Connection, PublishResult } from "@/lib/types";

const USER_AGENT = "web:postcrafter:1.0 (by /u/postcrafter)";

export async function publishToReddit(
  conn: Connection,
  text: string,
  options: { title?: string; subreddit?: string }
): Promise<PublishResult> {
  try {
    const sr =
      options.subreddit?.trim().replace(/^\/?r\//, "") ||
      (conn.username ? `u_${conn.username}` : undefined);
    if (!sr) throw new Error("No subreddit specified");

    const title =
      options.title?.trim() ||
      (text.length > 280 ? `${text.slice(0, 277)}...` : text.split("\n")[0]);

    const res = await fetch("https://oauth.reddit.com/api/submit", {
      method: "POST",
      headers: {
        authorization: `Bearer ${conn.accessToken}`,
        "content-type": "application/x-www-form-urlencoded",
        "user-agent": USER_AGENT,
      },
      body: new URLSearchParams({
        api_type: "json",
        sr,
        kind: "self",
        title: title.slice(0, 300),
        text,
        resubmit: "true",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Reddit submit failed (${res.status})`);
    const errors = data?.json?.errors;
    if (Array.isArray(errors) && errors.length > 0) {
      throw new Error(errors.map((e: string[]) => e[1] ?? e[0]).join("; "));
    }
    const url = data?.json?.data?.url as string | undefined;
    return { ok: true, platform: "reddit", url, id: data?.json?.data?.name };
  } catch (err) {
    return {
      ok: false,
      platform: "reddit",
      error: err instanceof Error ? err.message : "Failed to post to Reddit",
    };
  }
}
