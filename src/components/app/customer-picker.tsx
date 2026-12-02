"use client";

import { useEffect, useState } from "react";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { searchCustomersAction } from "@/app/(app)/customers/actions";
import { cn } from "@/lib/utils";

export type PickedCustomer = { id: string; fullName: string };

/** Searchable customer selector backed by a permission-checked server action. */
export function CustomerPicker({
  value,
  onChange,
  id,
}: {
  value: PickedCustomer | null;
  onChange: (c: PickedCustomer | null) => void;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ id: string; fullName: string; phone: string | null }[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setIsLoading(true);
      const res = await searchCustomersAction(query);
      if (!cancelled) {
        setResults(res.ok ? res.data : []);
        setIsLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, open]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between font-normal">
          <span className={cn("truncate", !value && "text-muted-foreground")}>{value ? value.fullName : "Choose a customer…"}</span>
          <ChevronsUpDown className="size-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Search name, phone or email" value={query} onValueChange={setQuery} />
          <CommandList>
            {isLoading ? (
              <div className="flex justify-center p-4">
                <Loader2 className="size-4 animate-spin" />
              </div>
            ) : (
              <>
                <CommandEmpty>No customers found.</CommandEmpty>
                <CommandGroup>
                  {results.map((r) => (
                    <CommandItem
                      key={r.id}
                      value={r.id}
                      onSelect={() => {
                        onChange({ id: r.id, fullName: r.fullName });
                        setOpen(false);
                      }}
                    >
                      <Check className={cn("size-4", value?.id === r.id ? "opacity-100" : "opacity-0")} />
                      <span className="truncate">{r.fullName}</span>
                      {r.phone && <span className="ml-auto text-xs text-muted-foreground">{r.phone}</span>}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
