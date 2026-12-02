import { prisma } from "@/lib/db";

const CACHE_MS = 60_000;
let cached: { value: boolean; at: number } | null = null;

export async function getStudentSignupEnabled(): Promise<boolean> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const setting = await prisma.appSetting.findUnique({
    where: { key: "STUDENT_SIGNUP_ENABLED" },
  }).catch(() => null);
  const value = typeof setting?.value === "boolean"
    ? setting.value
    : process.env.STUDENT_SIGNUP_ENABLED === "true";
  cached = { value, at: Date.now() };
  return value;
}

export function invalidateStudentSignupCache(): void {
  cached = null;
}

export async function setStudentSignupEnabled(value: boolean, updatedById: string): Promise<void> {
  await prisma.appSetting.upsert({
    where: { key: "STUDENT_SIGNUP_ENABLED" },
    update: { value, updatedById },
    create: { key: "STUDENT_SIGNUP_ENABLED", value, updatedById },
  });
  invalidateStudentSignupCache();
}
