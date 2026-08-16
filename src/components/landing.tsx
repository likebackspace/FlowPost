"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { PLATFORMS, type PlatformId } from "@/lib/platforms";
import { PlatformIcon, SparklesIcon } from "./icons";

export function Landing({ enabledProviders }: { enabledProviders: PlatformId[] }) {
  const [pending, setPending] = useState<PlatformId | null>(null);

  return (
    <main className="flex-1 flex items-center justify-center px-6 py-16">
      <div className="max-w-lg w-full text-center fade-up">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-xs text-zinc-400 mb-8">
          <SparklesIcon className="w-3.5 h-3.5 text-purple-400" />
          AI-powered social publishing
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight bg-gradient-to-br from-white via-white to-purple-300 bg-clip-text text-transparent">
          PostCrafter
        </h1>
        <p className="mt-4 text-zinc-400 leading-relaxed">
          Type a topic. Get a polished post and a matching image. Publish it to
          X, Reddit, LinkedIn or Instagram — without leaving this page.
        </p>

        <div className="mt-10">
          {enabledProviders.length === 0 ? (
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-5 text-left text-sm text-amber-200/90">
              <p className="font-semibold text-amber-200">No sign-in providers configured yet</p>
              <p className="mt-2 text-amber-200/70">
                Add OAuth credentials for at least one platform to{" "}
                <code className="text-amber-100">.env.local</code> (see{" "}
                <code className="text-amber-100">.env.example</code> and the
                README), then restart the dev server.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs uppercase tracking-widest text-zinc-500 mb-4">
                Sign in with
              </p>
              {enabledProviders.map((p) => (
                <button
                  key={p}
                  disabled={pending !== null}
                  onClick={() => {
                    setPending(p);
                    signIn(p, { redirectTo: "/" });
                  }}
                  className="w-full flex items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/20 transition-colors px-5 py-3.5 text-sm font-medium disabled:opacity-50"
                >
                  <PlatformIcon platform={p} className="w-4.5 h-4.5" />
                  {pending === p ? "Redirecting…" : `Continue with ${PLATFORMS[p].name}`}
                </button>
              ))}
            </div>
          )}
        </div>

        <p className="mt-10 text-xs text-zinc-600">
          You can connect more platforms after signing in and publish to all of
          them at once.
        </p>
      </div>
    </main>
  );
}
