import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod/v4";

const createTriggerSchema = z.object({
  channelType: z.enum(["email", "teams_chat", "teams_channel", "meeting"]),
  label: z.string().min(1, "Label is required"),
  prompt: z.string().min(1, "Prompt is required"),
  enabled: z.boolean().optional().default(true),
});

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params;

  const project = await prisma.project.findUnique({ where: { id } });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const triggers = await prisma.trigger.findMany({
    where: { projectId: id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(triggers);
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  const body = await request.json();
  const parsed = createTriggerSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const project = await prisma.project.findUnique({ where: { id } });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const trigger = await prisma.trigger.create({
    data: {
      projectId: id,
      ...parsed.data,
    },
  });

  return NextResponse.json(trigger, { status: 201 });
}
