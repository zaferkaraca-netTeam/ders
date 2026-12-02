import type { Prisma } from "@prisma/client";

export const PUBLISHED = "PUBLISHED" as const;

export function publishedLevelWhere(extra: Prisma.LevelWhereInput = {}): Prisma.LevelWhereInput {
  return { ...extra, status: PUBLISHED, educationSystem: { status: PUBLISHED } };
}

export function publishedSubjectWhere(extra: Prisma.SubjectWhereInput = {}): Prisma.SubjectWhereInput {
  return { ...extra, status: PUBLISHED, level: publishedLevelWhere() };
}

export function publishedUnitWhere(extra: Prisma.UnitWhereInput = {}): Prisma.UnitWhereInput {
  return { ...extra, status: PUBLISHED, subject: publishedSubjectWhere() };
}

export function publishedTopicWhere(extra: Prisma.TopicWhereInput = {}): Prisma.TopicWhereInput {
  return { ...extra, status: PUBLISHED, unit: publishedUnitWhere() };
}

export function publishedOutcomeWhere(extra: Prisma.OutcomeWhereInput = {}): Prisma.OutcomeWhereInput {
  return { ...extra, status: PUBLISHED, topic: publishedTopicWhere() };
}
