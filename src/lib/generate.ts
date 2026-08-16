import OpenAI from "openai";
import { PLATFORMS, type PlatformId } from "./platforms";

export interface GenerateOptions {
  topic: string;
  tone: string;
  /** Platform whose conventions/length limits the copy should follow */
  targetPlatform: PlatformId;
  includeImage: boolean;
}

export interface GenerationResult {
  text: string;
  image?: { buffer: Buffer; mimeType: string };
  demo: boolean;
}

export async function generatePost(opts: GenerateOptions): Promise<GenerationResult> {
  if (process.env.OPENAI_API_KEY) {
    return generateWithOpenAI(opts);
  }
  return generateDemo(opts);
}

async function generateWithOpenAI(opts: GenerateOptions): Promise<GenerationResult> {
  const openai = new OpenAI();
  const platform = PLATFORMS[opts.targetPlatform];

  const textModel = process.env.OPENAI_TEXT_MODEL ?? "gpt-4o-mini";
  const completion = await openai.chat.completions.create({
    model: textModel,
    messages: [
      {
        role: "system",
        content: [
          "You are an expert social media copywriter.",
          `Write a single ready-to-publish post for ${platform.name}.`,
          `Tone: ${opts.tone}.`,
          `Hard limit: ${Math.min(platform.maxChars, 2000)} characters including hashtags.`,
          "Include 2-4 relevant hashtags at the end.",
          "Return ONLY the post text. No quotes, no preamble, no markdown.",
        ].join(" "),
      },
      { role: "user", content: `Topic: ${opts.topic}` },
    ],
    temperature: 0.8,
  });
  const text = completion.choices[0]?.message?.content?.trim() ?? "";

  let image: GenerationResult["image"];
  if (opts.includeImage) {
    const imageModel = process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-1";
    const result = await openai.images.generate({
      model: imageModel,
      prompt: `Eye-catching social media illustration about: ${opts.topic}. Vibrant, modern, no text overlay.`,
      size: "1024x1024",
      // dall-e models return URLs by default; gpt-image-1 is always base64
      ...(imageModel.startsWith("dall-e")
        ? { response_format: "b64_json" as const }
        : {}),
    });
    const b64 = result.data?.[0]?.b64_json;
    if (b64) image = { buffer: Buffer.from(b64, "base64"), mimeType: "image/png" };
  }

  return { text, image, demo: false };
}

/* ------------------------------------------------------------------ */
/* Demo mode: keeps the whole app usable without an OpenAI API key     */
/* ------------------------------------------------------------------ */

const DEMO_HOOKS = [
  "Here's something worth your attention:",
  "Hot take of the day:",
  "Let's talk about",
  "A quick thought on",
  "Why everyone is talking about",
];

function generateDemo(opts: GenerateOptions): GenerationResult {
  const platform = PLATFORMS[opts.targetPlatform];
  const hook = DEMO_HOOKS[Math.floor(Math.random() * DEMO_HOOKS.length)];
  const tag = opts.topic
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, ""))
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");

  let text =
    `${hook} ${opts.topic}. ` +
    `In a ${opts.tone} nutshell — this matters more than most people realize, ` +
    `and the best time to pay attention was yesterday. The second best time is now. ` +
    `\n\n#${tag || "Trending"} #SocialMedia`;
  if (text.length > platform.maxChars) {
    text = text.slice(0, platform.maxChars - 1) + "…";
  }

  return {
    text,
    image: opts.includeImage
      ? { buffer: Buffer.from(demoSvg(opts.topic)), mimeType: "image/svg+xml" }
      : undefined,
    demo: true,
  };
}

/** Simple branded SVG placeholder so the UI flow can be tested end-to-end. */
function demoSvg(topic: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const words = topic.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > 20) {
      if (line) lines.push(line.trim());
      line = w;
    } else {
      line = `${line} ${w}`;
    }
  }
  if (line.trim()) lines.push(line.trim());
  const textSpans = lines
    .slice(0, 4)
    .map(
      (l, i) =>
        `<tspan x="512" dy="${i === 0 ? 0 : 78}">${esc(l)}</tspan>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#4f46e5"/>
      <stop offset="50%" stop-color="#9333ea"/>
      <stop offset="100%" stop-color="#db2777"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <circle cx="150" cy="180" r="220" fill="#ffffff" opacity="0.08"/>
  <circle cx="880" cy="860" r="280" fill="#ffffff" opacity="0.08"/>
  <circle cx="820" cy="160" r="90" fill="#ffffff" opacity="0.12"/>
  <text x="512" y="${512 - (Math.min(lines.length, 4) - 1) * 39}" font-family="Arial, Helvetica, sans-serif" font-size="64" font-weight="bold" fill="#ffffff" text-anchor="middle">${textSpans}</text>
  <text x="512" y="960" font-family="Arial, Helvetica, sans-serif" font-size="28" fill="#ffffff" opacity="0.7" text-anchor="middle">Demo image — add OPENAI_API_KEY for AI images</text>
</svg>`;
}
