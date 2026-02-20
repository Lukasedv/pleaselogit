import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod/v4";

const updateTriggerSchema = z.object({
  channelType: z.enum(["email", "teams_chat", "teams_channel", "meeting"]).optional(),
  label: z.string().min(1, "Label is required").optional(),
  prompt: z.string().min(1, "Prompt is required").optional(),
  enabled: z.boolean().optional(),
});

type RouteParams = { params: Promise<{ id: string; triggerId: string }> };

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const { id, triggerId } = await params;
  const body = await request.json();
  const parsed = updateTriggerSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const existing = await prisma.trigger.findFirst({
    where: { id: triggerId, projectId: id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Trigger not found" }, { status: 404 });
  }

  const trigger = await prisma.trigger.update({
    where: { id: triggerId },
    data: parsed.data,
  });

  return NextResponse.json(trigger);
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { id, triggerId } = await params;

  const existing = await prisma.trigger.findFirst({
    where: { id: triggerId, projectId: id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Trigger not found" }, { status: 404 });
  }

  await prisma.trigger.delete({ where: { id: triggerId } });

  return NextResponse.json({ success: true });
}
