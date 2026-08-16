import { auth, enabledProviderIds } from "@/auth";
import { Landing } from "@/components/landing";
import { Studio } from "@/components/studio";

export default async function Home() {
  const session = await auth();

  if (!session) {
    return <Landing enabledProviders={enabledProviderIds} />;
  }

  return (
    <Studio
      userName={session.user?.name ?? "Signed in"}
      connections={session.connections ?? []}
      enabledProviders={enabledProviderIds}
    />
  );
}
