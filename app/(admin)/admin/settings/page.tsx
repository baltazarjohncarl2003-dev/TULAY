import { Notice, PageHeader } from "@/components/common";
import { canAdmin, requireRole } from "@/lib/auth";
import { listBannedTerms, listCommissionSchedules, listSearchSynonyms, listSettings, listTermsTemplates } from "@/lib/data/admin";
import { NeedsRole } from "../orders/list-controls";
import { SettingsClient } from "./settings-client";
import { TermsEditor } from "./terms-editor";

export const metadata = { title: "Settings" };

export default async function Page() {
  const user = await requireRole("admin");
  const can = { settings: canAdmin(user, "super_admin"), schedule: canAdmin(user, "finance"), synonyms: canAdmin(user, "verifier") };
  const header = <PageHeader eyebrow="Platform" title="Settings" description="Business values the app reads instead of hardcoding." />;
  if (!can.settings && !can.schedule && !can.synonyms) {
    return (
      <>
        {header}
        <NeedsRole role="super admin, finance or verifier" />
      </>
    );
  }

  // Each sub-role loads only its own part of the page.
  const [settings, schedules, synonyms, bannedTerms, terms] = await Promise.all([
    can.settings ? listSettings() : [],
    can.schedule ? listCommissionSchedules() : [],
    can.synonyms ? listSearchSynonyms() : [],
    can.synonyms ? listBannedTerms() : [],
    can.settings ? listTermsTemplates() : [],
  ]);
  return (
    <>
      {header}
      <div className="flex flex-col gap-6">
        <Notice>
          You see the settings your admin roles can change: super admins everything, finance the commission schedule,
          verifiers search synonyms and banned items. Every change is logged.
        </Notice>
        <SettingsClient settings={settings} schedules={schedules} synonyms={synonyms} bannedTerms={bannedTerms} can={can} />
        {can.settings && <TermsEditor terms={terms} canEdit />}
      </div>
    </>
  );
}
