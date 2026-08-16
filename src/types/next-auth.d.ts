import type { DefaultSession } from "next-auth";
import type { SafeConnection } from "@/lib/types";

declare module "next-auth" {
  interface Session {
    connections: SafeConnection[];
    user: {
      id: string;
    } & DefaultSession["user"];
  }
}
