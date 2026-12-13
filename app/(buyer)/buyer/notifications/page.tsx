import { PageHeader } from "@/components/common";
import { NotificationsList } from "@/components/notifications-list";
import { listMyNotifications } from "@/lib/data/notifications";

export const metadata = { title: "Notifications" };

export default async function BuyerNotificationsPage() {
  const notifications = await listMyNotifications("buyer");
  return (
    <>
      <PageHeader
        eyebrow="Messages"
        title="Notifications"
        description="Your latest 50 notifications, newest first. Opening this page marks them read."
      />
      <NotificationsList notifications={notifications} side="buyer" />
    </>
  );
}
