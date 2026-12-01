import { Finder } from "@/features/preference-finder/components/Finder";
export default async function New({
  searchParams,
}: {
  searchParams: Promise<{ resume?: string }>;
}) {
  const p = await searchParams;
  return (
    <>
      <h1>Create New Client Profile</h1>
      <p>Start a separate profile for another client.</p>
      <Finder
        authenticated
        resume={p.resume === "1"}
        fresh={p.resume !== "1"}
      />
    </>
  );
}
