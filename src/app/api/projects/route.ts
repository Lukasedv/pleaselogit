import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod/v4";

const createProjectSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
  githubRepo: z
    .string()
    .min(1, "GitHub repo is required")
    .regex(/^[^/]+\/[^/]+$/, 'Must be in "owner/repo" format'),
});

export async function GET() {
  const projects = await prisma.project.findMany({
    include: {
      _count: { select: { triggers: true } },
      scanRuns: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { status: true, createdAt: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const result = projects.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    githubRepo: p.githubRepo,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    triggerCount: p._count.triggers,
    lastScanRun: p.scanRuns[0] ?? null,
  }));

  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const parsed = createProjectSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const project = await prisma.project.create({
    data: parsed.data,
  });

  return NextResponse.json(project, { status: 201 });
}
