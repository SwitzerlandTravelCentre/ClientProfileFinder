import { getClientProfile } from "@/features/client-profiles/services/profiles";
import { ProfileEditor } from "@/features/client-profiles/components/ProfileEditor";
export default async function Edit({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = await getClientProfile((await params).id);
  return (
    <>
      <h1>Edit {p.display_name}</h1>
      <ProfileEditor profile={p} />
    </>
  );
}
