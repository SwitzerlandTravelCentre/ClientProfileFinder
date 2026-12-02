import { Finder } from "@/features/preference-finder/components/Finder";
import { content } from "@/config/content";
import { session } from "@/lib/auth/session";
export default async function Home() {
  return (
    <>
      <div className="hero">
        <h1>{content.headline}</h1>
        <p>{content.intro}</p>
      </div>
      <Finder authenticated={Boolean(await session())} />
    </>
  );
}
