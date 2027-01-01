import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { memoryStatusSchema } from "./memory-schema";

type Client = Database["public"]["Tables"]["campaign_memories"]["Row"];

const memoryIdSchema = z.object({ id: z.string().uuid() });

export const listCampaignMemories = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("campaign_memories")
      .select("*")
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as Client[];
  });

export const saveCampaignMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        brand_name: z.string().trim().min(1).max(120),
        content: z.string().trim().min(1).max(500),
        status: memoryStatusSchema.default("active"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const payload = {
      user_id: context.userId,
      brand_name: data.brand_name,
      content: data.content,
      status: data.status,
    };

    if (data.id) {
      const { data: updated, error } = await context.supabase
        .from("campaign_memories")
        .update(payload)
        .eq("id", data.id)
        .eq("user_id", context.userId)
        .select()
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!updated) throw new Error("Memory not found");
      return updated as Client;
    }

    const { data: created, error } = await context.supabase
      .from("campaign_memories")
      .insert(payload)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return created as Client;
  });

export const setCampaignMemoryStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: memoryStatusSchema,
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: updated, error } = await context.supabase
      .from("campaign_memories")
      .update({ status: data.status })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .select()
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!updated) throw new Error("Memory not found");
    return updated as Client;
  });

export const deleteCampaignMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => memoryIdSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("campaign_memories")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { deleted: true };
  });
