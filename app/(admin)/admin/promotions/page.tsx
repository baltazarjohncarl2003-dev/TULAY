import { EmptyState, PageHeader } from "@/components/common";

// Not in the admin menu (feature-decisions D-03); the route is kept for when campaigns are built.
export const metadata = { title: "Campaigns" };

export default function AdminPromotionsPage() {
  return (
    <>
      <PageHeader title="Campaigns" />
      <EmptyState title="Campaigns are not available yet">
        <p>Homepage campaign banners have not been built. Nothing can be set up here, and nothing from this page shows on the home page.</p>
      </EmptyState>
    </>
  );
}
