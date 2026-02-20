import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; scanRunId: string }> }
) {
  const { scanRunId } = await params;

  const scanRun = await prisma.scanRun.findUnique({
    where: { id: scanRunId },
    include: {
      logs: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!scanRun) {
    return NextResponse.json({ error: "Scan run not found" }, { status: 404 });
  }

  return NextResponse.json(scanRun);
}
