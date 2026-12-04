"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { syncLogoFromAvatar } from "@/lib/actions/supplier";

let started = false; // once per page load, also under React's double-run of effects in development

/** Supplier workspace: gives a supplier without a logo its owner's profile picture as one. Renders nothing. */
export function LogoSync() {
  useEffect(() => {
    if (started) return;
    started = true;
    syncLogoFromAvatar().then((res) => {
      if (!res.ok) toast.error(res.error);
    });
  }, []);
  return null;
}
