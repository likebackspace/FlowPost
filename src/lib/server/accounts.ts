import { prisma } from "@/lib/prisma";
import type { PlatformId } from "@/lib/platforms";
import type { Connection } from "@/lib/types";

/**
 * Load a user's connection for a platform, transparently refreshing the
 * access token when it is about to expire (X and Reddit issue refresh
 * tokens; refreshed tokens are persisted back to the database).
 */
export async function getConnection(
  userId: string,
  platform: PlatformId
): Promise<Connection | null> {
  const account = await prisma.account.findFirst({
    where: { userId, provider: platform },
  });
  if (!account?.access_token) return null;

  let conn: Connection = {
    provider: platform,
    accessToken: account.access_token,
    refreshToken: account.refresh_token ?? undefined,
    expiresAt: account.expires_at ?? undefined,
    username: account.username ?? undefined,
    accountId: account.providerAccountId,
  };

  const now = Math.floor(Date.now() / 1000);
  if (conn.expiresAt && conn.expiresAt < now + 60) {
    conn = await refreshConnection(conn);
    if (!conn.error) {
      await prisma.account.update({
        where: { id: account.id },
        data: {
          access_token: conn.accessToken,
          refresh_token: conn.refreshToken ?? null,
          expires_at: conn.expiresAt ?? null,
        },
      });
    }
  }
  return conn;
}

async function refreshConnection(conn: Connection): Promise<Connection> {
  if (!conn.refreshToken) return { ...conn, error: "expired" };
  try {
    let res: Response;
    if (conn.provider === "twitter") {
      res = await fetch("https://api.x.com/2/oauth2/token", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          authorization: `Basic ${Buffer.from(
            `${process.env.AUTH_TWITTER_ID}:${process.env.AUTH_TWITTER_SECRET}`
          ).toString("base64")}`,
        },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: conn.refreshToken,
          client_id: process.env.AUTH_TWITTER_ID!,
        }),
      });
    } else if (conn.provider === "reddit") {
      res = await fetch("https://www.reddit.com/api/v1/access_token", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          authorization: `Basic ${Buffer.from(
            `${process.env.AUTH_REDDIT_ID}:${process.env.AUTH_REDDIT_SECRET}`
          ).toString("base64")}`,
          "user-agent": "postcrafter/1.0",
        },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: conn.refreshToken,
        }),
      });
    } else {
      // LinkedIn/Instagram tokens last ~60 days; user reconnects when expired.
      return { ...conn, error: "expired" };
    }
    if (!res.ok) return { ...conn, error: "refresh_failed" };
    const data = await res.json();
    return {
      ...conn,
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? conn.refreshToken,
      expiresAt: Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
      error: undefined,
    };
  } catch {
    return { ...conn, error: "refresh_failed" };
  }
}
