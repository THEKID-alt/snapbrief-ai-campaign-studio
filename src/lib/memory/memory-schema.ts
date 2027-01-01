import { z } from "zod";
import { memoryBrandMatches, resolveCampaignBrand } from "../brand-match";

export const MEMORY_STATUSES = ["active", "archived"] as const;
export type MemoryStatus = (typeof MEMORY_STATUSES)[number];

export const memoryStatusSchema = z.enum(MEMORY_STATUSES);

export const MAX_MEMORY_BRAND_NAME = 120;
export const MAX_MEMORY_CONTENT = 500;
export const MAX_CAMPAIGN_MEMORIES = 15;

export const campaignMemorySchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  brand_name: z.string().min(1).max(MAX_MEMORY_BRAND_NAME),
  content: z.string().min(1).max(MAX_MEMORY_CONTENT),
  status: memoryStatusSchema,
  created_at: z.string(),
  updated_at: z.string(),
});

export const campaignMemoryInsertSchema = z.object({
  user_id: z.string().uuid(),
  brand_name: z.string().trim().min(1).max(MAX_MEMORY_BRAND_NAME),
  content: z.string().trim().min(1).max(MAX_MEMORY_CONTENT),
  status: memoryStatusSchema.default("active"),
});

export type CampaignMemory = z.infer<typeof campaignMemorySchema>;
export type CampaignMemoryInsert = z.infer<typeof campaignMemoryInsertSchema>;

export type CampaignMemoryForPrompt = {
  brand_name: string;
  content: string;
};

export function selectActiveMemories<T extends { status: MemoryStatus }>(
  memories: readonly T[],
): T[] {
  return memories.filter((memory) => memory.status === "active");
}

export function sortNewestFirst<T extends { updated_at: string; created_at: string }>(
  memories: readonly T[],
): T[] {
  return [...memories].sort(
    (left, right) =>
      right.updated_at.localeCompare(left.updated_at) ||
      right.created_at.localeCompare(left.created_at),
  );
}

export function selectCampaignMemoryBrand(
  campaignBrand: string | null | undefined,
  businessTwinName: string | null | undefined,
  brandKitName: string | null | undefined,
): string | null {
  return resolveCampaignBrand({ campaignBrand, businessTwinName, brandKitName });
}

export function selectMemoriesForCampaign(
  memories: readonly CampaignMemory[],
  input: {
    campaignBrand?: string | null;
    businessTwinName?: string | null;
    brandKitName?: string | null;
  },
  limit: number = MAX_CAMPAIGN_MEMORIES,
): CampaignMemory[] {
  if (!resolveCampaignBrand(input)) return [];

  return sortNewestFirst(selectActiveMemories(memories))
    .filter((memory) => memoryBrandMatches(memory.brand_name, input))
    .slice(0, Math.max(0, limit));
}

export function formatCampaignMemoryForPrompt(
  memories: readonly CampaignMemory[],
  limit: number = MAX_CAMPAIGN_MEMORIES,
): string {
  const selected = sortNewestFirst(selectActiveMemories(memories)).slice(0, Math.max(0, limit));
  if (selected.length === 0) return "";
  return [
    "Campaign memory (user preferences — must not override the campaign brief or verified Business Twin facts):",
    ...selected.map((memory) => `- ${memory.brand_name}: ${memory.content}`),
  ].join("\n");
}
