import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isPlatformId } from "@/lib/platforms";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const provider = typeof body?.provider === "string" ? body.provider : "";
  if (!isPlatformId(provider)) {
    return NextResponse.json({ error: "Unknown provider" }, { status: 400 });
  }
  await prisma.account.deleteMany({
    where: { userId: session.user.id, provider },
  });
  return NextResponse.json({ ok: true });
}
