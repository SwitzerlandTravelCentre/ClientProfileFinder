import { getAgentWorkspace } from "@/features/client-profiles/services/profiles";
import { AccountForm } from "@/features/agents/AccountForm";
export default async function Account() {
  const { agent } = await getAgentWorkspace();
  return (
    <div className="narrow">
      <h1>My Account</h1>
      <AccountForm agent={agent} />
    </div>
  );
}
