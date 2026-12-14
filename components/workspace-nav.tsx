"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ClipboardListIcon,
  FileTextIcon,
  HomeIcon,
  MenuIcon,
  MessageSquareIcon,
  PackageIcon,
  ShoppingBagIcon,
  UserIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { activeNav, type MobileTab, type NavGroup, type NavItem } from "@/components/nav";

// usePathname is request-time data under cacheComponents: the prerendered shell shows the links unmarked and the
// current-page marker streams in inside Suspense.

type Active = ReturnType<typeof activeNav>;

function useActive(groups: NavGroup[]): Active {
  return activeNav(groups, usePathname());
}

function ItemLink({ item, active, className, onClick }: { item: NavItem; active: boolean; className: string; onClick?: () => void }) {
  return (
    <Link
      href={item.href}
      target={item.newTab ? "_blank" : undefined}
      rel={item.newTab ? "noopener" : undefined}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={className}
    >
      {item.label}
      {item.newTab && <span className="sr-only"> (opens in a new tab)</span>}
    </Link>
  );
}

const SIDE_LINK =
  "flex min-h-11 items-center rounded-md px-3 text-sm font-medium lg:min-h-9 hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground";

function GroupedLinks({ groups, active, onNavigate }: { groups: NavGroup[]; active: Active; onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-3">
      {groups.map((g) => (
        <li key={g.label}>
          {g.items.length > 1 && (
            <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g.label}</p>
          )}
          <ul className="flex flex-col gap-0.5">
            {g.items.map((item) => (
              <li key={item.href}>
                <ItemLink item={item} active={active?.item === item} className={SIDE_LINK} onClick={onNavigate} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/** Desktop sidebar (lg and up): every destination, grouped. */
export function WorkspaceSidebar({ groups, label }: { groups: NavGroup[]; label: string }) {
  return (
    <nav aria-label={label} className="sticky top-20">
      <Suspense fallback={<GroupedLinks groups={groups} active={undefined} />}>
        <ActiveSidebar groups={groups} />
      </Suspense>
    </nav>
  );
}

function ActiveSidebar({ groups }: { groups: NavGroup[] }) {
  return <GroupedLinks groups={groups} active={useActive(groups)} />;
}

/** Below lg: the pages of the current destination as a scrolling row (nothing when it has one page). */
export function WorkspaceSubnav({ groups, label }: { groups: NavGroup[]; label: string }) {
  return (
    <Suspense fallback={null}>
      <ActiveSubnav groups={groups} label={label} />
    </Suspense>
  );
}

function ActiveSubnav({ groups, label }: { groups: NavGroup[]; label: string }) {
  const active = useActive(groups);
  const ref = useRef<HTMLElement>(null);
  const activeHref = active?.item.href;
  // Keeps the current page's link in view on phones, where the strip scrolls sideways (F-SHR-024).
  useEffect(() => {
    ref.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeHref]);
  const group = active?.group ?? (groups.length === 1 ? groups[0] : undefined);
  if (!group || group.items.length < 2) return null;
  return (
    <nav ref={ref} aria-label={group.label === label ? label : `${label}: ${group.label}`} className="relative flex gap-1 overflow-x-auto border-t px-2 py-1 lg:hidden">
      {group.items.map((item) => (
        <ItemLink
          key={item.href}
          item={item}
          active={active?.item === item}
          className={cn(buttonVariants({ variant: "ghost" }), "h-11 shrink-0 aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground")}
        />
      ))}
    </nav>
  );
}

const TAB_ICONS: Record<MobileTab["icon"], LucideIcon> = {
  home: HomeIcon,
  quotes: FileTextIcon,
  purchases: ShoppingBagIcon,
  messages: MessageSquareIcon,
  account: UserIcon,
  products: PackageIcon,
  orders: ClipboardListIcon,
};

const TAB =
  "flex h-full w-full flex-col items-center justify-center gap-1 text-micro leading-none text-muted-foreground hover:text-foreground aria-[current=page]:font-semibold aria-[current=page]:text-primary";

/**
 * Phone and tablet bottom bar (below lg). `moreGroups`: adds a fifth "More" tab that opens every destination.
 * The tab of the current destination is marked, also on its inner pages.
 */
export function WorkspaceBottomBar({
  tabs,
  groups,
  label,
  more,
  moreBadge,
  hideFrom = "lg",
}: {
  tabs: MobileTab[];
  groups: NavGroup[];
  label: string;
  more: boolean;
  /** Unread marker for the More tab (server-rendered). */
  moreBadge?: ReactNode;
  /** Where the desktop navigation takes over: lg in the workspace shell, md on the public pages. */
  hideFrom?: "md" | "lg";
}) {
  return (
    <nav
      aria-label={`${label} tabs`}
      className={cn("fixed inset-x-0 bottom-0 z-40 h-16 border-t bg-background", hideFrom === "md" ? "md:hidden" : "lg:hidden")}
    >
      <Suspense fallback={<BottomTabs tabs={tabs} groups={groups} more={more} moreBadge={moreBadge} active={undefined} />}>
        <ActiveBottomTabs tabs={tabs} groups={groups} more={more} moreBadge={moreBadge} />
      </Suspense>
    </nav>
  );
}

function ActiveBottomTabs(props: { tabs: MobileTab[]; groups: NavGroup[]; more: boolean; moreBadge?: ReactNode }) {
  return <BottomTabs {...props} active={useActive(props.groups)} />;
}

function BottomTabs({
  tabs,
  groups,
  more,
  moreBadge,
  active,
}: {
  tabs: MobileTab[];
  groups: NavGroup[];
  more: boolean;
  moreBadge?: ReactNode;
  active: Active;
}) {
  const [open, setOpen] = useState(false);
  const inTabs = tabs.some((t) => t.group === active?.group.label);
  return (
    <ul className="grid h-full grid-cols-5">
      {tabs.map((t) => {
        const Icon = TAB_ICONS[t.icon];
        return (
          <li key={t.label}>
            <Link href={t.href} aria-current={active?.group.label === t.group ? "page" : undefined} className={TAB}>
              <Icon className="size-5" aria-hidden="true" />
              <span className="whitespace-nowrap">{t.label}</span>
            </Link>
          </li>
        );
      })}
      {more && (
        <li>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger className={cn(TAB, "relative")} aria-current={active && !inTabs ? "true" : undefined}>
              <MenuIcon className="size-5" aria-hidden="true" />
              <span>More</span>
              {moreBadge}
            </DialogTrigger>
            <DialogContent className="max-h-[85dvh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>All Seller Pages</DialogTitle>
              </DialogHeader>
              <nav aria-label="All seller pages">
                <GroupedLinks groups={groups} active={active} onNavigate={() => setOpen(false)} />
              </nav>
            </DialogContent>
          </Dialog>
        </li>
      )}
    </ul>
  );
}
