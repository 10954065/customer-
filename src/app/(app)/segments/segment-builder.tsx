"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Eye, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { HEALTH_META, HEALTH_STATUSES } from "@/lib/health";
import {
  OPERATOR_LABELS,
  SEGMENT_FIELDS,
  type Operator,
  type SegmentCondition,
  type SegmentField,
  type SegmentRuleGroup,
} from "@/lib/segments/rules";
import { previewSegmentAction, saveSegmentAction } from "./actions";

type FieldKind = (typeof SEGMENT_FIELDS)[SegmentField]["kind"];

const OPS_BY_KIND: Record<FieldKind, Operator[]> = {
  number: ["gte", "lte", "gt", "lt", "eq", "neq", "between", "is_empty", "is_not_empty"],
  boolean: ["eq"],
  enum: ["eq", "neq", "in"],
  tag: ["eq", "neq", "is_empty", "is_not_empty"],
  text: ["eq", "neq", "contains", "is_empty", "is_not_empty"],
  window: ["lte"],
  consent: ["eq", "neq"],
  custom: ["eq", "neq", "contains", "gte", "lte", "is_empty", "is_not_empty"],
};

type Props = {
  segmentId: string | null;
  initial: { name: string; description: string; rules: SegmentRuleGroup };
  customFields: { key: string; label: string }[];
  tagNames: string[];
};

function newCondition(): SegmentCondition {
  return { type: "condition", field: "last_purchase_days_ago", op: "gte", value: 30 };
}

export function SegmentBuilder({ segmentId, initial, customFields, tagNames }: Props) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [rules, setRules] = useState<SegmentRuleGroup>(initial.rules);
  const [preview, setPreview] = useState<{ count: number; sample: { id: string; fullName: string }[] } | null>(null);
  const [isPending, startTransition] = useTransition();

  function updateAt(path: number[], updater: (node: SegmentCondition | SegmentRuleGroup) => SegmentCondition | SegmentRuleGroup | null) {
    function rec(group: SegmentRuleGroup, depth: number): SegmentRuleGroup {
      const idx = path[depth];
      const children = group.children
        .map((child, i) => {
          if (i !== idx) return child;
          if (depth === path.length - 1) return updater(child);
          return child.type === "group" ? rec(child, depth + 1) : child;
        })
        .filter((c): c is SegmentCondition | SegmentRuleGroup => c !== null);
      return { ...group, children };
    }
    setRules((r) => rec(r, 0));
    setPreview(null);
  }

  function addTo(path: number[], node: SegmentCondition | SegmentRuleGroup) {
    function rec(group: SegmentRuleGroup, depth: number): SegmentRuleGroup {
      if (depth === path.length) return { ...group, children: [...group.children, node] };
      return {
        ...group,
        children: group.children.map((c, i) => (i === path[depth] && c.type === "group" ? rec(c, depth + 1) : c)),
      };
    }
    setRules((r) => rec(r, 0));
    setPreview(null);
  }

  function setCombinator(path: number[], combinator: "and" | "or") {
    if (path.length === 0) {
      setRules((r) => ({ ...r, combinator }));
      return;
    }
    updateAt(path, (n) => (n.type === "group" ? { ...n, combinator } : n));
  }

  function runPreview() {
    startTransition(async () => {
      const res = await previewSegmentAction(rules);
      if (!res.ok) return void toast.error(res.error);
      setPreview(res.data);
    });
  }

  function save() {
    startTransition(async () => {
      const res = await saveSegmentAction(segmentId, { name, description, rules });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Segment saved.");
      router.push("/segments");
      router.refresh();
    });
  }

  function renderCondition(c: SegmentCondition, path: number[]) {
    const kind = SEGMENT_FIELDS[c.field].kind;
    const ops = OPS_BY_KIND[kind];
    const noValue = c.op === "is_empty" || c.op === "is_not_empty";
    return (
      <div className="grid items-start gap-2 rounded-lg border bg-background p-3 md:grid-cols-[1.4fr_1fr_1.4fr_auto]">
        <div className="space-y-1">
          <NativeSelect
            aria-label="Field"
            value={c.field}
            onChange={(e) => {
              const field = e.target.value as SegmentField;
              const k = SEGMENT_FIELDS[field].kind;
              const defaults: Record<FieldKind, SegmentCondition["value"]> = {
                number: 0, boolean: true, enum: "active", tag: tagNames[0] ?? "", text: "", window: 7, consent: "granted", custom: "",
              };
              updateAt(path, () => ({ type: "condition", field, op: OPS_BY_KIND[k][0], value: defaults[k], ...(k === "custom" ? { key: customFields[0]?.key } : {}) }));
            }}
          >
            {(Object.keys(SEGMENT_FIELDS) as SegmentField[])
              .filter((f) => f !== "custom_field" || customFields.length > 0)
              .map((f) => (
                <option key={f} value={f}>
                  {SEGMENT_FIELDS[f].label}
                </option>
              ))}
          </NativeSelect>
          {kind === "custom" && (
            <NativeSelect aria-label="Custom field" value={c.key ?? ""} onChange={(e) => updateAt(path, (n) => ({ ...(n as SegmentCondition), key: e.target.value }))}>
              {customFields.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </NativeSelect>
          )}
        </div>
        {kind === "window" ? (
          <span className="flex h-9 items-center text-sm text-muted-foreground">within</span>
        ) : (
          <NativeSelect aria-label="Operator" value={c.op} onChange={(e) => updateAt(path, (n) => ({ ...(n as SegmentCondition), op: e.target.value as Operator }))}>
            {ops.map((o) => (
              <option key={o} value={o}>
                {OPERATOR_LABELS[o]}
              </option>
            ))}
          </NativeSelect>
        )}
        <div>{noValue ? null : renderValue(c, path, kind)}</div>
        <Button type="button" variant="ghost" size="icon" aria-label="Remove condition" onClick={() => updateAt(path, () => null)}>
          <Trash2 className="size-4" />
        </Button>
      </div>
    );
  }

  function renderValue(c: SegmentCondition, path: number[], kind: FieldKind) {
    const set = (value: SegmentCondition["value"]) => updateAt(path, (n) => ({ ...(n as SegmentCondition), value }));
    if (kind === "boolean") {
      return (
        <NativeSelect aria-label="Value" value={String(c.value)} onChange={(e) => set(e.target.value === "true")}>
          <option value="true">Yes</option>
          <option value="false">No</option>
        </NativeSelect>
      );
    }
    if (kind === "enum") {
      return (
        <NativeSelect aria-label="Value" value={String(c.value)} onChange={(e) => set(e.target.value)}>
          {HEALTH_STATUSES.map((h) => (
            <option key={h} value={h}>
              {HEALTH_META[h].label}
            </option>
          ))}
        </NativeSelect>
      );
    }
    if (kind === "consent") {
      return (
        <NativeSelect aria-label="Value" value={String(c.value)} onChange={(e) => set(e.target.value)}>
          <option value="granted">Opted in</option>
          <option value="withdrawn">Opted out</option>
          <option value="unknown">Not recorded</option>
        </NativeSelect>
      );
    }
    if (kind === "tag") {
      return (
        <NativeSelect aria-label="Tag" value={String(c.value ?? "")} onChange={(e) => set(e.target.value)}>
          {tagNames.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </NativeSelect>
      );
    }
    if (c.op === "between") {
      const [a, b] = Array.isArray(c.value) ? c.value : [0, 0];
      return (
        <div className="flex items-center gap-2">
          <Input type="number" aria-label="From" value={String(a)} onChange={(e) => set([Number(e.target.value), b as number])} />
          <span className="text-sm text-muted-foreground">and</span>
          <Input type="number" aria-label="To" value={String(b)} onChange={(e) => set([a as number, Number(e.target.value)])} />
        </div>
      );
    }
    const numeric = kind === "number" || kind === "window";
    return (
      <div className="flex items-center gap-2">
        <Input
          aria-label="Value"
          type={numeric ? "number" : "text"}
          value={String(c.value ?? "")}
          onChange={(e) => set(numeric ? Number(e.target.value) : e.target.value)}
        />
        {kind === "window" && <span className="text-sm whitespace-nowrap text-muted-foreground">days</span>}
      </div>
    );
  }

  function renderGroup(g: SegmentRuleGroup, path: number[]) {
    return (
      <div className={path.length ? "space-y-3 rounded-xl border border-dashed bg-muted/30 p-3" : "space-y-3"}>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Match</span>
          <div className="inline-flex rounded-md border p-0.5" role="group" aria-label="Combine conditions">
            {(["and", "or"] as const).map((comb) => (
              <button
                key={comb}
                type="button"
                onClick={() => setCombinator(path, comb)}
                aria-pressed={g.combinator === comb}
                className={`rounded px-3 py-1 text-xs font-medium ${g.combinator === comb ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                {comb === "and" ? "ALL conditions" : "ANY condition"}
              </button>
            ))}
          </div>
          {path.length > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={() => updateAt(path, () => null)}>
              Remove group
            </Button>
          )}
        </div>
        {g.children.map((child, i) =>
          child.type === "group" ? (
            <div key={i}>{renderGroup(child, [...path, i])}</div>
          ) : (
            <div key={i}>{renderCondition(child, [...path, i])}</div>
          ),
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => addTo(path, newCondition())}>
            <Plus /> Condition
          </Button>
          {path.length < 2 && (
            <Button type="button" variant="ghost" size="sm" onClick={() => addTo(path, { type: "group", combinator: "or", children: [newCondition()] })}>
              <Plus /> Group
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Segment</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="seg-name">Name</Label>
              <Input id="seg-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="seg-desc">Description</Label>
              <Input id="seg-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Rules</CardTitle>
            <CardDescription>Customers who match these conditions are in the segment.</CardDescription>
          </CardHeader>
          <CardContent>{renderGroup(rules, [])}</CardContent>
        </Card>
      </div>
      <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Preview</CardTitle>
            <CardDescription>See who matches before saving.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button type="button" variant="secondary" className="w-full" onClick={runPreview} disabled={isPending}>
              {isPending ? <Loader2 className="animate-spin" /> : <Eye />} Preview matches
            </Button>
            {preview && (
              <div className="space-y-2">
                <p className="text-3xl font-semibold tabular-nums">{preview.count.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">matching customers</p>
                <ul className="space-y-1 text-sm">
                  {preview.sample.map((s) => (
                    <li key={s.id}>
                      <Link href={`/customers/${s.id}`} className="hover:text-primary hover:underline">
                        {s.fullName}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
        <Button className="w-full" onClick={save} disabled={isPending || name.trim().length < 2}>
          Save segment
        </Button>
      </div>
    </div>
  );
}
