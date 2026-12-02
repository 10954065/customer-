"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { deleteSegmentAction, refreshSegmentAction } from "./actions";

export function SegmentRowActions({ id, canWrite, isSystem }: { id: string; canWrite: boolean; isSystem: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const act = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) =>
    startTransition(async () => {
      const res = await fn();
      if (res.ok) toast.success(res.message ?? "Done.");
      else toast.error(res.error ?? "Failed.");
      router.refresh();
    });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8" aria-label="Segment actions" disabled={isPending}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => act(() => refreshSegmentAction(id))}>Refresh now</DropdownMenuItem>
        {canWrite && (
          <DropdownMenuItem asChild>
            <Link href={`/segments/${id}`}>Edit rules</Link>
          </DropdownMenuItem>
        )}
        {canWrite && !isSystem && (
          <DropdownMenuItem
            className="text-destructive"
            onSelect={() => {
              if (window.confirm("Delete this segment? Campaigns and automations using it will need a new audience.")) {
                act(() => deleteSegmentAction(id));
              }
            }}
          >
            Delete
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
