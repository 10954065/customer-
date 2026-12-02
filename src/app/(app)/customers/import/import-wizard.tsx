"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import Papa from "papaparse";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { IMPORT_TARGETS, guessMapping, mapRow, type ImportTarget } from "@/lib/import/mapping";
import { importChunkAction, startImportAction } from "./actions";

const MAX_ROWS = 20_000;
const CHUNK = 250;
const MAX_BYTES = 10 * 1024 * 1024;

type Row = Record<string, unknown>;
type Step = "upload" | "map" | "importing" | "done";

export function ImportWizard({ customFields }: { customFields: { key: string; label: string }[] }) {
  const [step, setStep] = useState<Step>("upload");
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [mapping, setMapping] = useState<Record<string, ImportTarget>>({});
  const [duplicateStrategy, setDuplicateStrategy] = useState<"skip" | "update">("skip");
  const [progress, setProgress] = useState(0);
  const [isParsing, setIsParsing] = useState(false);
  const [summary, setSummary] = useState({ imported: 0, updated: 0, skipped: 0, errors: [] as { row: number; field: string; message: string }[] });

  const validation = useMemo(() => {
    if (step !== "map") return null;
    let valid = 0;
    const problems: { row: number; message: string }[] = [];
    rows.forEach((r, i) => {
      const res = mapRow(r, mapping);
      if (res.ok) valid++;
      else if (problems.length < 50) problems.push({ row: i + 2, message: res.errors.map((e) => e.message).join("; ") });
    });
    return { valid, invalid: rows.length - valid, problems };
  }, [rows, mapping, step]);

  async function onFile(file: File) {
    if (file.size > MAX_BYTES) return void toast.error("That file is larger than 10 MB. Split it into smaller files.");
    setIsParsing(true);
    try {
      let parsed: { headers: string[]; rows: Row[] };
      if (/\.xlsx$/i.test(file.name)) {
        const { readSheet } = await import("read-excel-file/browser");
        const data = await readSheet(file);
        const [head = [], ...body] = data as unknown[][];
        const hs = head.map((h, i) => String(h ?? `Column ${i + 1}`).trim() || `Column ${i + 1}`);
        parsed = {
          headers: hs,
          rows: body
            .filter((r) => r.some((c) => c !== null && c !== ""))
            .map((r) => Object.fromEntries(hs.map((h, i) => [h, r[i] ?? ""]))),
        };
      } else if (/\.csv$/i.test(file.name) || file.type === "text/csv") {
        const text = await file.text();
        const res = Papa.parse<Row>(text, { header: true, skipEmptyLines: "greedy", transformHeader: (h) => h.trim() });
        parsed = { headers: res.meta.fields ?? [], rows: res.data };
      } else {
        toast.error("Upload a .csv or .xlsx file.");
        return;
      }
      if (parsed.rows.length === 0) return void toast.error("We couldn't find any rows in that file.");
      if (parsed.rows.length > MAX_ROWS) return void toast.error(`Files can contain at most ${MAX_ROWS.toLocaleString()} rows.`);
      setFileName(file.name);
      setHeaders(parsed.headers);
      setRows(parsed.rows);
      setMapping(guessMapping(parsed.headers, customFields));
      setStep("map");
    } catch {
      toast.error("We couldn't read that file. Check that it's a valid CSV or Excel (.xlsx) file.");
    } finally {
      setIsParsing(false);
    }
  }

  async function runImport() {
    setStep("importing");
    setProgress(0);
    const start = await startImportAction({ fileName, totalRows: rows.length, mapping, duplicateStrategy });
    if (!start.ok) {
      toast.error(start.error);
      setStep("map");
      return;
    }
    const acc = { imported: 0, updated: 0, skipped: 0, errors: [] as typeof summary.errors };
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK).map((values, j) => ({ rowNumber: i + j + 2, values }));
      const res = await importChunkAction({ importId: start.data.id, rows: chunk, final: i + CHUNK >= rows.length });
      if (!res.ok) {
        toast.error(res.error);
        acc.errors.push({ row: i + 2, field: "chunk", message: res.error });
        break;
      }
      acc.imported += res.data.imported;
      acc.updated += res.data.updated;
      acc.skipped += res.data.skipped;
      acc.errors.push(...res.data.errors);
      setProgress(Math.min(100, Math.round(((i + CHUNK) / rows.length) * 100)));
    }
    setSummary(acc);
    setStep("done");
  }

  function downloadErrors() {
    const csv = Papa.unparse(summary.errors.map((e) => ({ Row: e.row, Field: e.field, Problem: e.message })));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `import-errors-${fileName.replace(/\.[^.]+$/, "")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (step === "upload") {
    return (
      <Card>
        <CardContent className="pt-6">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-16 text-center transition-colors hover:border-primary/50 hover:bg-accent/30">
            {isParsing ? <Loader2 className="size-8 animate-spin text-primary" /> : <Upload className="size-8 text-primary" />}
            <div>
              <p className="font-medium">Choose a CSV or Excel (.xlsx) file</p>
              <p className="text-sm text-muted-foreground">Up to {MAX_ROWS.toLocaleString()} rows. The first row must contain column names.</p>
            </div>
            <input
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onFile(f);
              }}
            />
          </label>
          <p className="mt-4 text-xs text-muted-foreground">
            Your file is read in your browser. Only the mapped columns are sent to CustomerLoop, and every row is validated before it is saved.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (step === "map" && validation) {
    const targets = [...Object.entries(IMPORT_TARGETS), ...customFields.map((f) => [`custom:${f.key}`, `Custom: ${f.label}`] as const)];
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="size-5 text-primary" /> {fileName}
            </CardTitle>
            <CardDescription>
              {rows.length.toLocaleString()} rows found. Match each column to a customer field.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Column in your file</TableHead>
                    <TableHead>Example</TableHead>
                    <TableHead className="w-64">Import as</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {headers.map((h) => (
                    <TableRow key={h}>
                      <TableCell className="font-medium">{h}</TableCell>
                      <TableCell className="max-w-48 truncate text-muted-foreground">{String(rows[0]?.[h] ?? "")}</TableCell>
                      <TableCell>
                        <NativeSelect
                          aria-label={`Map ${h}`}
                          value={mapping[h] ?? "ignore"}
                          onChange={(e) => setMapping((m) => ({ ...m, [h]: e.target.value as ImportTarget }))}
                        >
                          {targets.map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </NativeSelect>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Check &amp; import</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-6 text-sm">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-4 text-success" /> {validation.valid.toLocaleString()} ready to import
              </span>
              {validation.invalid > 0 && (
                <span className="inline-flex items-center gap-2 text-destructive">
                  <AlertTriangle className="size-4" /> {validation.invalid.toLocaleString()} rows have problems and will be skipped
                </span>
              )}
            </div>
            {validation.problems.length > 0 && (
              <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border bg-muted/30 p-3 text-xs">
                {validation.problems.map((p) => (
                  <li key={p.row}>
                    <span className="font-medium">Row {p.row}:</span> {p.message}
                  </li>
                ))}
              </ul>
            )}
            <div className="max-w-sm space-y-2">
              <label htmlFor="dupes" className="text-sm font-medium">
                If a customer already exists (same phone or email)
              </label>
              <NativeSelect id="dupes" value={duplicateStrategy} onChange={(e) => setDuplicateStrategy(e.target.value as "skip" | "update")}>
                <option value="skip">Skip the row</option>
                <option value="update">Update the existing customer with values from the file</option>
              </NativeSelect>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setStep("upload")}>
                Choose another file
              </Button>
              <Button onClick={runImport} disabled={validation.valid === 0}>
                Import {validation.valid.toLocaleString()} customers
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (step === "importing") {
    return (
      <Card>
        <CardContent className="space-y-4 py-10 text-center">
          <Loader2 className="mx-auto size-8 animate-spin text-primary" />
          <p className="font-medium">Importing customers… keep this tab open.</p>
          <Progress value={progress} className="mx-auto max-w-md" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CheckCircle2 className="size-5 text-success" /> Import finished
        </CardTitle>
        <CardDescription>{fileName}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            ["Added", summary.imported],
            ["Updated", summary.updated],
            ["Skipped (duplicates)", summary.skipped],
            ["Rows with errors", new Set(summary.errors.map((e) => e.row)).size],
          ].map(([label, n]) => (
            <div key={String(label)} className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-2xl font-semibold tabular-nums">{Number(n).toLocaleString()}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/customers">View customers</Link>
          </Button>
          {summary.errors.length > 0 && (
            <Button variant="outline" onClick={downloadErrors}>
              Download error report
            </Button>
          )}
          <Button variant="ghost" onClick={() => setStep("upload")}>
            Import another file
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
