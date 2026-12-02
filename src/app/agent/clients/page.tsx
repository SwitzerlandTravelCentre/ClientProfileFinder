import Link from "next/link";
import { getAgentWorkspace } from "@/features/client-profiles/services/profiles";
import { ClientList } from "@/features/client-profiles/components/ClientList";
import { content } from "@/config/content";
export default async function Clients() {
  const { profiles, requests, activity } = await getAgentWorkspace();
  return (
    <div className="stack">
      <div className="actions">
        <h1>{content.workspace}</h1>
        <Link href="/agent/clients/new" className="button">
          {content.add}
        </Link>
      </div>
      <ClientList profiles={profiles} requests={requests} activity={activity} />
    </div>
  );
}
