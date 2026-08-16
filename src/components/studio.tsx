"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { signIn, signOut } from "next-auth/react";
import { PLATFORMS, PLATFORM_IDS, type PlatformId } from "@/lib/platforms";
import type { GeneratedPost, PublishResult, SafeConnection } from "@/lib/types";
import { PlatformIcon, SparklesIcon } from "./icons";

const TONES = [
  "engaging",
  "professional",
  "casual",
  "witty",
  "inspirational",
  "informative",
];

interface StudioProps {
  userName: string;
  connections: SafeConnection[];
  enabledProviders: PlatformId[];
}

export function Studio({ userName, connections, enabledProviders }: StudioProps) {
  const router = useRouter();

  // --- generation state ---
  const [topic, setTopic] = useState("");
  const [tone, setTone] = useState(TONES[0]);
  const [targetPlatform, setTargetPlatform] = useState<PlatformId>("twitter");
  const [includeImage, setIncludeImage] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [post, setPost] = useState<GeneratedPost | null>(null);
  const [text, setText] = useState("");

  // --- publish state ---
  const [selected, setSelected] = useState<Set<PlatformId>>(new Set());
  const [subreddit, setSubreddit] = useState("");
  const [redditTitle, setRedditTitle] = useState("");
  const [igImageUrl, setIgImageUrl] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [results, setResults] = useState<PublishResult[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const connected = useMemo(
    () => new Map(connections.map((c) => [c.provider, c])),
    [connections]
  );

  async function generate() {
    if (!topic.trim() || generating) return;
    setGenerating(true);
    setGenError(null);
    setResults([]);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ topic, tone, targetPlatform, includeImage }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Generation failed");
      setPost(data);
      setText(data.text);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  }

  async function publish() {
    if (selected.size === 0 || publishing || !text.trim()) return;
    setPublishing(true);
    setResults([]);
    const collected: PublishResult[] = [];
    for (const platform of selected) {
      const res = await fetch("/api/publish", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          platform,
          text,
          imageId: PLATFORMS[platform].supportsImage ? post?.imageId : undefined,
          ...(platform === "reddit" ? { subreddit, title: redditTitle } : {}),
          ...(platform === "instagram" ? { imageUrl: igImageUrl } : {}),
        }),
      }).catch(() => null);
      const data = res ? await res.json().catch(() => null) : null;
      collected.push(
        data?.platform
          ? data
          : { ok: false, platform, error: data?.error ?? "Request failed" }
      );
      setResults([...collected]);
    }
    setPublishing(false);
  }

  async function disconnect(provider: PlatformId) {
    setBusy(provider);
    await fetch("/api/connections/disconnect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider }),
    });
    setSelected((prev) => {
      const next = new Set(prev);
      next.delete(provider);
      return next;
    });
    setBusy(null);
    router.refresh();
  }

  function copyText() {
    navigator.clipboard.writeText(text);
  }

  function downloadImage() {
    if (!post?.imageDataUrl) return;
    const a = document.createElement("a");
    a.href = post.imageDataUrl;
    a.download = "post-image";
    a.click();
  }

  const charLimit = PLATFORMS[targetPlatform].maxChars;

  return (
    <div className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pb-16">
      {/* Header */}
      <header className="flex items-center justify-between py-5 border-b border-white/10 mb-8">
        <div className="flex items-center gap-2.5">
          <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-pink-500">
            <SparklesIcon className="w-4 h-4 text-white" />
          </span>
          <span className="font-semibold tracking-tight">PostCrafter</span>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-zinc-400 hidden sm:inline">{userName}</span>
          <button
            onClick={() => signOut({ redirectTo: "/" })}
            className="text-zinc-400 hover:text-white transition-colors"
          >
            Sign out
          </button>
        </div>
      </header>

      {/* Connections */}
      <section className="mb-8 fade-up">
        <h2 className="text-xs uppercase tracking-widest text-zinc-500 mb-3">
          Connected accounts
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {PLATFORM_IDS.map((p) => {
            const conn = connected.get(p);
            const enabled = enabledProviders.includes(p);
            return (
              <div
                key={p}
                className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-sm transition-colors ${
                  conn
                    ? "border-emerald-500/30 bg-emerald-500/10"
                    : "border-white/10 bg-white/5"
                }`}
              >
                <PlatformIcon
                  platform={p}
                  className="w-4 h-4"
                />
                <span className={conn ? "" : "text-zinc-400"}>
                  {PLATFORMS[p].name}
                  {conn?.username ? (
                    <span className="text-emerald-300/80"> · {conn.username}</span>
                  ) : null}
                </span>
                {conn ? (
                  <button
                    onClick={() => disconnect(p)}
                    disabled={busy === p}
                    className="text-xs text-zinc-500 hover:text-red-300 transition-colors disabled:opacity-50"
                  >
                    {busy === p ? "…" : "disconnect"}
                  </button>
                ) : enabled ? (
                  <button
                    onClick={() => signIn(p, { redirectTo: "/" })}
                    className="text-xs text-indigo-300 hover:text-indigo-200 transition-colors"
                  >
                    connect
                  </button>
                ) : (
                  <span className="text-xs text-zinc-600" title="Add OAuth credentials in .env.local to enable">
                    not configured
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Compose */}
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 fade-up">
          <h2 className="font-semibold mb-5 flex items-center gap-2">
            <span className="flex items-center justify-center w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-300 text-xs">1</span>
            What&apos;s your post about?
          </h2>

          <label className="block text-sm text-zinc-400 mb-1.5">Topic</label>
          <textarea
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. Why remote teams should do async standups"
            rows={3}
            className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-indigo-400/60 resize-none"
          />

          <div className="grid grid-cols-2 gap-4 mt-4">
            <div>
              <label className="block text-sm text-zinc-400 mb-1.5">Tone</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-400/60"
              >
                {TONES.map((t) => (
                  <option key={t} value={t} className="bg-zinc-900">
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm text-zinc-400 mb-1.5">
                Optimize for
              </label>
              <select
                value={targetPlatform}
                onChange={(e) => setTargetPlatform(e.target.value as PlatformId)}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-400/60"
              >
                {PLATFORM_IDS.map((p) => (
                  <option key={p} value={p} className="bg-zinc-900">
                    {PLATFORMS[p].name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 mt-4 text-sm text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeImage}
              onChange={(e) => setIncludeImage(e.target.checked)}
              className="accent-indigo-500 w-4 h-4"
            />
            Generate a matching image
          </label>

          <button
            onClick={generate}
            disabled={!topic.trim() || generating}
            className="mt-6 w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 transition-colors px-5 py-3 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <SparklesIcon className="w-4 h-4" />
            {generating ? "Generating…" : post ? "Regenerate" : "Generate post"}
          </button>

          {genError && (
            <p className="mt-3 text-sm text-red-300 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">
              {genError}
            </p>
          )}
        </section>

        {/* Preview */}
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 fade-up">
          <h2 className="font-semibold mb-5 flex items-center gap-2">
            <span className="flex items-center justify-center w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-300 text-xs">2</span>
            Review &amp; edit
          </h2>

          {!post ? (
            <div className="h-64 flex flex-col items-center justify-center text-center text-sm text-zinc-600 border border-dashed border-white/10 rounded-xl">
              <SparklesIcon className="w-6 h-6 mb-3 text-zinc-700" />
              Your generated post will appear here
            </div>
          ) : (
            <div className="space-y-4">
              {post.demo && (
                <p className="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2">
                  Demo mode — set <code>OPENAI_API_KEY</code> for real AI
                  generation.
                </p>
              )}
              <div>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={7}
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm leading-relaxed focus:outline-none focus:border-indigo-400/60 resize-y"
                />
                <div className="flex items-center justify-between mt-1.5 text-xs text-zinc-500">
                  <span className={text.length > charLimit ? "text-red-400" : ""}>
                    {text.length}/{charLimit} chars ({PLATFORMS[targetPlatform].name})
                  </span>
                  <button onClick={copyText} className="hover:text-white transition-colors">
                    Copy text
                  </button>
                </div>
              </div>

              {post.imageDataUrl && (
                <div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.imageDataUrl}
                    alt="Generated post visual"
                    className="w-full rounded-xl border border-white/10"
                  />
                  <div className="flex justify-end mt-1.5">
                    <button
                      onClick={downloadImage}
                      className="text-xs text-zinc-500 hover:text-white transition-colors"
                    >
                      Download image
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Publish */}
      <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-6 fade-up">
        <h2 className="font-semibold mb-5 flex items-center gap-2">
          <span className="flex items-center justify-center w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-300 text-xs">3</span>
          Publish
        </h2>

        <div className="flex flex-wrap gap-2.5 mb-5">
          {PLATFORM_IDS.map((p) => {
            const conn = connected.get(p);
            const isSelected = selected.has(p);
            return (
              <button
                key={p}
                disabled={!conn || !!conn.error}
                onClick={() =>
                  setSelected((prev) => {
                    const next = new Set(prev);
                    if (next.has(p)) next.delete(p);
                    else next.add(p);
                    return next;
                  })
                }
                title={
                  !conn
                    ? "Connect this account first"
                    : conn.error
                      ? "Session expired — reconnect"
                      : PLATFORMS[p].note
                }
                className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${
                  isSelected
                    ? "border-indigo-400/70 bg-indigo-500/20 text-white"
                    : "border-white/10 bg-white/5 text-zinc-300 hover:border-white/25"
                }`}
              >
                <PlatformIcon platform={p} className="w-4 h-4" />
                {PLATFORMS[p].name}
              </button>
            );
          })}
        </div>

        {selected.has("reddit") && (
          <div className="grid sm:grid-cols-2 gap-4 mb-5">
            <div>
              <label className="block text-sm text-zinc-400 mb-1.5">
                Subreddit <span className="text-zinc-600">(blank = your profile)</span>
              </label>
              <input
                value={subreddit}
                onChange={(e) => setSubreddit(e.target.value)}
                placeholder="e.g. test"
                className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-indigo-400/60"
              />
            </div>
            <div>
              <label className="block text-sm text-zinc-400 mb-1.5">
                Reddit title <span className="text-zinc-600">(blank = first line)</span>
              </label>
              <input
                value={redditTitle}
                onChange={(e) => setRedditTitle(e.target.value)}
                placeholder="Post title"
                className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-indigo-400/60"
              />
            </div>
          </div>
        )}

        {selected.has("instagram") && (
          <div className="mb-5">
            <label className="block text-sm text-zinc-400 mb-1.5">
              Instagram image URL override{" "}
              <span className="text-zinc-600">
                (optional — when the app runs on a public https domain, the
                generated image is auto-hosted for you)
              </span>
            </label>
            <input
              value={igImageUrl}
              onChange={(e) => setIgImageUrl(e.target.value)}
              placeholder="https://…/image.jpg"
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-indigo-400/60"
            />
          </div>
        )}

        <button
          onClick={publish}
          disabled={selected.size === 0 || !text.trim() || publishing}
          className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 transition-colors px-8 py-3 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {publishing
            ? "Publishing…"
            : `Publish to ${selected.size || "…"} platform${selected.size === 1 ? "" : "s"}`}
        </button>

        {results.length > 0 && (
          <ul className="mt-5 space-y-2">
            {results.map((r) => (
              <li
                key={r.platform}
                className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
                  r.ok
                    ? "border-emerald-500/30 bg-emerald-500/10"
                    : "border-red-500/30 bg-red-500/10"
                }`}
              >
                <PlatformIcon platform={r.platform} className="w-4 h-4 mt-0.5 shrink-0" />
                {r.ok ? (
                  <span>
                    Published to {PLATFORMS[r.platform].name}
                    {r.url && (
                      <>
                        {" — "}
                        <a
                          href={r.url}
                          target="_blank"
                          rel="noreferrer"
                          className="underline text-emerald-300 hover:text-emerald-200"
                        >
                          view post
                        </a>
                      </>
                    )}
                  </span>
                ) : (
                  <span className="text-red-200">
                    {PLATFORMS[r.platform].name}: {r.error}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}

        <p className="mt-5 text-xs text-zinc-600">
          Want to post somewhere else? Use “Copy text” and “Download image”
          above — the content works anywhere.
        </p>
      </section>
    </div>
  );
}
