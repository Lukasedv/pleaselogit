import { prisma } from "./prisma";

export class ScanLogger {
  constructor(private scanRunId: string) {}

  async log(message: string, detail?: string, level = "info") {
    await prisma.scanLog.create({
      data: {
        scanRunId: this.scanRunId,
        level,
        message,
        detail,
      },
    });
  }

  async info(message: string, detail?: string) {
    await this.log(message, detail, "info");
  }

  async warn(message: string, detail?: string) {
    await this.log(message, detail, "warn");
  }

  async error(message: string, detail?: string) {
    await this.log(message, detail, "error");
  }

  async step(stepName: string) {
    await prisma.scanRun.update({
      where: { id: this.scanRunId },
      data: { currentStep: stepName },
    });
    await this.info(stepName);
  }
}
