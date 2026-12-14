"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { Menu } from "@base-ui/react/menu";
import { ArrowLeftRightIcon, ChevronDownIcon, LogOutIcon } from "lucide-react";
import { signOut } from "@/app/(auth)/login/actions";
import { guardSwitch } from "@/components/workspace-switch";
import { cn } from "@/lib/utils";

export type AccountMenuLink = { href: string; label: string; newTab?: boolean };

const ITEM =
  "flex min-h-11 w-full cursor-default items-center gap-2 rounded-md px-3 text-sm outline-none select-none data-highlighted:bg-muted";

/**
 * The avatar button and its menu: the account's pages, the workspace switch (or Start Selling) and Sign Out.
 * On phones this is the switch's home: two taps (open, choose).
 */
export function AccountMenu({
  name,
  avatar,
  caption,
  links,
  switchTo,
}: {
  name: string;
  avatar: string | null;
  /** Shown under the name inside the menu, e.g. "Buying as Juan Dela Cruz". */
  caption: string;
  links: AccountMenuLink[];
  switchTo: { href: string; label: string } | null;
}) {
  const signOutForm = useRef<HTMLFormElement>(null);
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`Account menu: ${name}`}
        data-account-menu-trigger
        className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-1 text-sm hover:bg-muted data-popup-open:bg-muted"
      >
        {avatar ? (
          <Image src={avatar} alt="" width={32} height={32} className="size-8 rounded-full object-cover" />
        ) : (
          <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-primary font-semibold text-primary-foreground">
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span aria-hidden="true" className="hidden max-w-40 truncate xl:inline">
          {name}
        </span>
        <ChevronDownIcon aria-hidden="true" className="hidden size-4 text-muted-foreground sm:block" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="end" className="z-50 outline-none">
          <Menu.Popup className="w-72 max-w-[calc(100vw-1rem)] rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg outline-none">
            <div className="px-3 py-2">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="truncate text-xs text-muted-foreground">{caption}</p>
            </div>
            <Menu.Separator className="my-1 h-px bg-border" />
            {links.map((l) => (
              <Menu.LinkItem
                key={l.href}
                closeOnClick
                className={ITEM}
                render={<Link href={l.href} target={l.newTab ? "_blank" : undefined} rel={l.newTab ? "noopener" : undefined} />}
              >
                {l.label}
                {l.newTab && <span className="sr-only"> (opens in a new tab)</span>}
              </Menu.LinkItem>
            ))}
            {switchTo && (
              <>
                <Menu.Separator className="my-1 h-px bg-border" />
                <Menu.LinkItem
                  closeOnClick
                  data-workspace-switch
                  className={cn(ITEM, "font-semibold text-primary")}
                  render={<Link href={switchTo.href} prefetch={false} onClick={(e) => guardSwitch(e, switchTo.href, switchTo.label)} />}
                >
                  <ArrowLeftRightIcon aria-hidden="true" className="size-4" />
                  {switchTo.label}
                </Menu.LinkItem>
              </>
            )}
            <Menu.Separator className="my-1 h-px bg-border" />
            <Menu.Item className={ITEM} onClick={() => signOutForm.current?.requestSubmit()}>
              <LogOutIcon aria-hidden="true" className="size-4" />
              Sign Out
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
      <form ref={signOutForm} action={signOut} hidden />
    </Menu.Root>
  );
}
