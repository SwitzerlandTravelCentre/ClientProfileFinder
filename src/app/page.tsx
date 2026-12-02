import { Finder } from "@/features/preference-finder/components/Finder";
import { session } from "@/lib/auth/session";
export default async function Home() {
  return <Finder authenticated={Boolean(await session())} />;
}
