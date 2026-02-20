import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: RouteParams) {
  const { id } = await params;

  const project = await prisma.project.findUnique({ where: { id } });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const url = request.nextUrl;
  const status = url.searchParams.get("status");
  const sentiment = url.searchParams.get("sentiment");
  const priority = url.searchParams.get("priority");
  const scanRunId = url.searchParams.get("scanRunId");
  const sort = url.searchParams.get("sort") || "createdAt";
  const order = url.searchParams.get("order") || "desc";
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "50", 10)));

  const where: Record<string, unknown> = { projectId: id };
  if (status) where.status = status;
  if (sentiment) where.sentiment = sentiment;
  if (priority) where.priority = priority;
  if (scanRunId) where.scanRunId = scanRunId;

  const orderBy: Record<string, string> = {};
  if (sort === "priority") {
    orderBy.priority = order === "asc" ? "asc" : "desc";
  } else {
    orderBy.createdAt = order === "asc" ? "asc" : "desc";
  }

  const [items, total] = await Promise.all([
    prisma.feedbackItem.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.feedbackItem.count({ where }),
  ]);

  return NextResponse.json({
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}
