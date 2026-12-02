import { prisma } from "@/lib/db";
import { requireRoleApi } from "@/lib/authz";

function csvCell(value: unknown) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

export async function GET() {
  const auth = await requireRoleApi("ADMIN");
  if (!auth.ok) return new Response("Yetkisiz", { status: auth.status });
  const rows = await prisma.usageLog.findMany({ orderBy: { createdAt: "desc" }, take: 5000, include: { user: { select: { email: true } }, profile: { include: { user: { select: { email: true } } } } } });
  const lines = [
    ["createdAt", "email", "kind", "model", "promptTokens", "completionTokens", "cost"].map(csvCell).join(","),
    ...rows.map((row) => [
      row.createdAt.toISOString(), row.user?.email || row.profile?.user.email || "sistem", row.kind, row.model, row.promptTokens, row.completionTokens, row.cost,
    ].map(csvCell).join(",")),
  ];
  return new Response("\uFEFF" + lines.join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=usage.csv" },
  });
}
