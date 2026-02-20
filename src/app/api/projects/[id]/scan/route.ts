import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { runScan } from "@/lib/scanner";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const project = await prisma.project.findUnique({ where: { id } });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  const model = body.model as string | undefined;

  // Run scan in background — runScan creates its own ScanRun record
  runScan({ projectId: id, model }).catch((err) => {
    console.error("Scan failed:", err);
  });

  return NextResponse.json({ projectId: id, status: "started" }, { status: 202 });
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const scanRuns = await prisma.scanRun.findMany({
    where: { projectId: id },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { feedbackItems: true } },
    },
  });

  return NextResponse.json(scanRuns);
}
