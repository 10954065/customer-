import type { Metadata } from "next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { listCustomFields } from "@/server/customers/query";
import { listImports } from "@/server/customers/import";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";
import { ImportWizard } from "./import-wizard";

export const metadata: Metadata = { title: "Import customers" };

export default async function ImportPage() {
  const ctx = await requireTenantPage("customers.import");
  const profile = ctx.profile!;
  const [fields, history] = await tenantTx(ctx, async (tx) => [await listCustomFields(tx), await listImports(tx)] as const);
  const fmt = (d: Date) => new Intl.DateTimeFormat(profile.locale, { dateStyle: "medium", timeStyle: "short", timeZone: profile.timezone }).format(d);
  return (
    <PageBody className="max-w-5xl">
      <PageHeader title="Import customers" description="Bring in an existing customer list. Phone numbers are normalised to international format and duplicates are detected." />
      <ImportWizard customFields={fields.map((f) => ({ key: f.key, label: f.label }))} />
      {history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Import history</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>File</TableHead>
                  <TableHead>When</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Imported</TableHead>
                  <TableHead className="text-right">Skipped</TableHead>
                  <TableHead className="text-right">Errors</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell className="font-medium">{h.fileName}</TableCell>
                    <TableCell className="text-muted-foreground">{fmt(h.createdAt)}</TableCell>
                    <TableCell>
                      <Badge variant={h.status === "completed" ? "secondary" : "outline"}>{h.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{h.importedRows}</TableCell>
                    <TableCell className="text-right tabular-nums">{h.skippedRows}</TableCell>
                    <TableCell className="text-right tabular-nums">{h.errorRows}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </PageBody>
  );
}
