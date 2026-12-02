import { auth } from "@/auth";
import { prisma } from "@/lib/db";

function csvCell(value: unknown) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

export async function GET() {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") return new Response("Yetkisiz", { status: 403 });
  const rows = await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 5000 });
  const lines = [
    ["createdAt", "actorId", "action", "entityType", "entityId"].map(csvCell).join(","),
    ...rows.map((row) => [row.createdAt.toISOString(), row.actorId, row.action, row.entityType, row.entityId].map(csvCell).join(",")),
  ];
  return new Response("\uFEFF" + lines.join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=audit.csv" },
  });
}
