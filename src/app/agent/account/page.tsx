import { ui } from "@/config/ui";
import Link from "next/link";
import { getAgentWorkspace } from "@/features/client-profiles/services/profiles";
import { AccountForm } from "@/features/agents/AccountForm";
export default async function Account() {
  const { agent } = await getAgentWorkspace();
  return (
    <div className="narrow">
      <Link className="back-link" href="/agent/clients">
        {ui.backToMyClients}
      </Link>
      <h1>{ui.myAccount}</h1>
      <AccountForm agent={agent} />
    </div>
  );
}
