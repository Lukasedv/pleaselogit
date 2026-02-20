import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteParams = { params: Promise<{ id: string; feedbackId: string }> };

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const { id, feedbackId } = await params;

  const item = await prisma.feedbackItem.findFirst({
    where: { id: feedbackId, projectId: id },
  });
  if (!item) {
    return NextResponse.json({ error: "Feedback item not found" }, { status: 404 });
  }

  const body = await request.json();
  const data: Record<string, unknown> = {};

  if (body.status === "dismissed" || body.status === "new" || body.status === "linked") {
    data.status = body.status;
  }
  if (typeof body.githubIssueNumber === "number") {
    data.githubIssueNumber = body.githubIssueNumber;
    data.status = "linked";
  }
  if (typeof body.githubIssueUrl === "string") {
    data.githubIssueUrl = body.githubIssueUrl;
  }

  const updated = await prisma.feedbackItem.update({
    where: { id: feedbackId },
    data,
  });

  return NextResponse.json(updated);
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { id, feedbackId } = await params;

  const item = await prisma.feedbackItem.findFirst({
    where: { id: feedbackId, projectId: id },
  });
  if (!item) {
    return NextResponse.json({ error: "Feedback item not found" }, { status: 404 });
  }

  await prisma.feedbackItem.delete({ where: { id: feedbackId } });

  return NextResponse.json({ success: true });
}
