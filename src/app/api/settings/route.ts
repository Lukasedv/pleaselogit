import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod/v4";

const updateSettingsSchema = z.object({
  defaultModel: z.string().min(1),
  githubToken: z.string().optional().nullable(),
});

export async function GET() {
  const settings = await prisma.settings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });

  return NextResponse.json(settings);
}

export async function PUT(request: NextRequest) {
  const body = await request.json();
  const parsed = updateSettingsSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const settings = await prisma.settings.upsert({
    where: { id: "default" },
    update: {
      defaultModel: parsed.data.defaultModel,
      githubToken: parsed.data.githubToken ?? null,
    },
    create: {
      id: "default",
      defaultModel: parsed.data.defaultModel,
      githubToken: parsed.data.githubToken ?? null,
    },
  });

  return NextResponse.json(settings);
}
