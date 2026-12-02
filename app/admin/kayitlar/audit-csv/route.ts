import { prisma } from "@/lib/db";
import { requireRoleApi } from "@/lib/authz";

function csvCell(value: unknown) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

export async function GET() {
  const auth = await requireRoleApi("ADMIN");
  if (!auth.ok) return new Response("Yetkisiz", { status: auth.status });
  const rows = await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 5000 });
  const lines = [
    ["createdAt", "actorId", "action", "entityType", "entityId"].map(csvCell).join(","),
    ...rows.map((row) => [row.createdAt.toISOString(), row.actorId, row.action, row.entityType, row.entityId].map(csvCell).join(",")),
  ];
  return new Response("\uFEFF" + lines.join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=audit.csv" },
  });
}
