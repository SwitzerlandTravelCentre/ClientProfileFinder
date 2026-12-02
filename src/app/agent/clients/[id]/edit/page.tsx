import { ui } from "@/config/ui";
import Link from "next/link";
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
      <Link href="/agent/clients">{ui.backToMyClients}</Link>
      <h1>
        {ui.edit}
        {p.display_name}
      </h1>
      <ProfileEditor profile={p} />
    </>
  );
}
