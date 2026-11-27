import { Shell } from "@/components/shell";
import { requireAdministrator } from "@/features/admin/authorization";
import { readAdminState } from "@/features/admin/store";
import { AIConfigurationPanel } from "@/features/admin/panel";

export default async function AdminPage() {
  const { user } = await requireAdministrator();
  const state = await readAdminState(user.id);
  return <Shell active="admin"><div className="page-heading"><div><span className="eyebrow">OWNER SETTINGS</span><h1>Administration</h1>
    <p className="muted">Configure the AI route for your local learning application.</p></div></div><AIConfigurationPanel initial={state}/></Shell>;
}
