import NextAuth, { type NextAuthConfig } from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import type { OAuthConfig, Provider } from "next-auth/providers";
import Twitter from "next-auth/providers/twitter";
import Reddit from "next-auth/providers/reddit";
import LinkedIn from "next-auth/providers/linkedin";
import { prisma } from "@/lib/prisma";
import { isPlatformId, type PlatformId } from "@/lib/platforms";
import type { SafeConnection } from "@/lib/types";

interface InstagramProfile {
  user_id: string;
  username: string;
  name?: string;
  profile_picture_url?: string;
}

/**
 * Custom provider for the "Instagram API with Instagram Login" (professional
 * accounts). The built-in Auth.js provider targets the retired Basic Display
 * API and cannot publish content, so we define our own.
 */
function InstagramBusiness(): OAuthConfig<InstagramProfile> {
  return {
    id: "instagram",
    name: "Instagram",
    type: "oauth",
    checks: ["state"],
    authorization: {
      url: "https://www.instagram.com/oauth/authorize",
      params: {
        scope: "instagram_business_basic,instagram_business_content_publish",
      },
    },
    token: {
      url: "https://api.instagram.com/oauth/access_token",
      // Instagram's token response omits token_type, which the strict OAuth
      // client rejects. Patch the response into spec compliance.
      async conform(response: Response) {
        const body = await response.json();
        return new Response(
          JSON.stringify({ token_type: "bearer", expires_in: 3600, ...body }),
          { status: response.status, headers: { "content-type": "application/json" } }
        );
      },
    },
    client: { token_endpoint_auth_method: "client_secret_post" },
    userinfo:
      "https://graph.instagram.com/me?fields=user_id,username,name,profile_picture_url",
    profile(profile) {
      return {
        // Becomes the account's providerAccountId — the IG user id used by
        // the content publishing API.
        id: String(profile.user_id),
        name: profile.name ?? profile.username,
        email: null,
        image: profile.profile_picture_url ?? null,
      };
    },
    clientId: process.env.AUTH_INSTAGRAM_ID,
    clientSecret: process.env.AUTH_INSTAGRAM_SECRET,
  };
}

/** Providers are only enabled when their credentials are configured. */
function buildProviders(): Provider[] {
  const providers: Provider[] = [];
  if (process.env.AUTH_TWITTER_ID && process.env.AUTH_TWITTER_SECRET) {
    providers.push(
      Twitter({
        clientId: process.env.AUTH_TWITTER_ID,
        clientSecret: process.env.AUTH_TWITTER_SECRET,
        authorization: {
          url: "https://x.com/i/oauth2/authorize",
          params: {
            scope: "users.read tweet.read tweet.write media.write offline.access",
          },
        },
      })
    );
  }
  if (process.env.AUTH_REDDIT_ID && process.env.AUTH_REDDIT_SECRET) {
    providers.push(
      Reddit({
        clientId: process.env.AUTH_REDDIT_ID,
        clientSecret: process.env.AUTH_REDDIT_SECRET,
        authorization: {
          params: { scope: "identity submit", duration: "permanent" },
        },
      })
    );
  }
  if (process.env.AUTH_LINKEDIN_ID && process.env.AUTH_LINKEDIN_SECRET) {
    providers.push(
      LinkedIn({
        clientId: process.env.AUTH_LINKEDIN_ID,
        clientSecret: process.env.AUTH_LINKEDIN_SECRET,
        authorization: {
          params: { scope: "openid profile email w_member_social" },
        },
      })
    );
  }
  if (process.env.AUTH_INSTAGRAM_ID && process.env.AUTH_INSTAGRAM_SECRET) {
    providers.push(InstagramBusiness());
  }
  return providers;
}

export const enabledProviderIds = buildProviders().map(
  (p) => (typeof p === "function" ? p({}) : p).id
) as PlatformId[];

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Extract the platform username/handle from the raw OAuth profile. */
function usernameFromProfile(provider: PlatformId, profile: any): string | undefined {
  switch (provider) {
    case "twitter":
      return profile?.data?.username;
    case "reddit":
      return profile?.name;
    case "linkedin":
      return profile?.name;
    case "instagram":
      return profile?.username;
  }
}

/** Exchange Instagram's short-lived (1h) token for a long-lived (60d) one. */
async function exchangeInstagramToken(
  shortLivedToken: string
): Promise<{ accessToken: string; expiresAt: number } | null> {
  try {
    const url = new URL("https://graph.instagram.com/access_token");
    url.searchParams.set("grant_type", "ig_exchange_token");
    url.searchParams.set("client_secret", process.env.AUTH_INSTAGRAM_SECRET!);
    url.searchParams.set("access_token", shortLivedToken);
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    return {
      accessToken: data.access_token,
      expiresAt: Math.floor(Date.now() / 1000) + (data.expires_in ?? 5184000),
    };
  } catch {
    return null;
  }
}

const config: NextAuthConfig = {
  adapter: PrismaAdapter(prisma),
  providers: buildProviders(),
  session: { strategy: "database" },
  trustHost: true,
  events: {
    // Fires on every successful OAuth callback (first sign-in AND when a
    // signed-in user links an additional platform). Enrich the stored
    // account with the platform handle and upgrade Instagram tokens.
    async signIn({ account, profile }) {
      if (!account || !isPlatformId(account.provider)) return;
      const provider = account.provider;
      const data: Record<string, unknown> = {};

      const username = usernameFromProfile(provider, profile);
      if (username) data.username = username;

      if (provider === "instagram" && account.access_token) {
        const exchanged = await exchangeInstagramToken(account.access_token);
        if (exchanged) {
          data.access_token = exchanged.accessToken;
          data.expires_at = exchanged.expiresAt;
        }
      }

      if (Object.keys(data).length > 0) {
        await prisma.account
          .update({
            where: {
              provider_providerAccountId: {
                provider,
                providerAccountId: account.providerAccountId,
              },
            },
            data,
          })
          .catch(() => {});
      }
    },
  },
  callbacks: {
    async session({ session, user }) {
      const accounts = await prisma.account.findMany({
        where: { userId: user.id },
        select: { provider: true, username: true, expires_at: true, refresh_token: true },
      });
      const now = Math.floor(Date.now() / 1000);
      const connections = accounts
        .filter((a) => isPlatformId(a.provider))
        .map(
          (a): SafeConnection => ({
            provider: a.provider as PlatformId,
            username: a.username ?? undefined,
            // Without a refresh token an expired access token means the user
            // has to reconnect; with one it gets refreshed at publish time.
            error:
              a.expires_at && a.expires_at < now && !a.refresh_token
                ? "expired"
                : undefined,
          })
        );
      // Shape explicitly — never expose internal fields like sessionToken.
      return {
        expires: session.expires,
        connections,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      } as typeof session;
    },
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth(config);
