import { prisma } from "@/lib/prisma";
import { clampDailyCap, DEFAULT_DAILY_CAP } from "@/lib/outreach/policy";

export interface OutreachSettings {
  /** Off by default: an admin must deliberately switch cold email on. */
  enabled: boolean;
  dailyCap: number;
  /** Crawl company websites for published hiring addresses. */
  discoverEnabled: boolean;
}

const DEFAULTS: OutreachSettings = { enabled: false, dailyCap: DEFAULT_DAILY_CAP, discoverEnabled: true };

export async function getOutreachSettings(): Promise<OutreachSettings> {
  const row = await prisma.appSetting.findUnique({ where: { key: "outreach" } });
  const v = (row?.value ?? {}) as Partial<OutreachSettings>;
  return {
    enabled: typeof v.enabled === "boolean" ? v.enabled : DEFAULTS.enabled,
    dailyCap: v.dailyCap === undefined ? DEFAULTS.dailyCap : clampDailyCap(v.dailyCap),
    discoverEnabled: typeof v.discoverEnabled === "boolean" ? v.discoverEnabled : DEFAULTS.discoverEnabled,
  };
}

export async function saveOutreachSettings(patch: Partial<OutreachSettings>): Promise<OutreachSettings> {
  const current = await getOutreachSettings();
  const next: OutreachSettings = {
    enabled: typeof patch.enabled === "boolean" ? patch.enabled : current.enabled,
    dailyCap: patch.dailyCap === undefined ? current.dailyCap : clampDailyCap(patch.dailyCap),
    discoverEnabled: typeof patch.discoverEnabled === "boolean" ? patch.discoverEnabled : current.discoverEnabled,
  };
  await prisma.appSetting.upsert({
    where: { key: "outreach" },
    update: { value: { ...next } },
    create: { key: "outreach", value: { ...next } },
  });
  return next;
}
