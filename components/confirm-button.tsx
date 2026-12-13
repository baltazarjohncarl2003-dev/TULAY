"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * A button that asks before an action that moves money, books a courier or cannot be undone. The dialog names the
 * object and the consequence; `onConfirm` runs only from the dialog's confirm button, and the dialog closes itself.
 */
export function ConfirmButton({
  label,
  title,
  children,
  confirmLabel,
  cancelLabel = "Cancel",
  variant = "default",
  size = "default",
  disabled,
  pending,
  onConfirm,
}: {
  label: React.ReactNode;
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: "default" | "outline" | "destructive";
  size?: "default" | "sm";
  disabled?: boolean;
  pending?: boolean;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant={variant} size={size} disabled={disabled || pending} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription render={<div />}>{children}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {cancelLabel}
            </Button>
            <Button
              type="button"
              variant={variant === "destructive" ? "destructive" : "default"}
              disabled={pending}
              onClick={() => {
                setOpen(false);
                onConfirm();
              }}
            >
              {confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
