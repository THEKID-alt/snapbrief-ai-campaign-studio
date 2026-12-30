import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { MAX_URLS } from "./constants";
import { researchCompetitors, type ResearchFact } from "./research.server";

const urlsSchema = z.array(z.string().min(1).max(2000)).min(1).max(MAX_URLS);

/** Fetches public competitor pages and returns short, sourced research facts.
 * Requires a signed-in user. Every fact is labelled "researched" and backed by
 * a URL the server actually fetched. No Firecrawl or paid service is used. */
export const researchUrls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => urlsSchema.parse(input))
  .handler(
    async ({
      data,
    }): Promise<{
      facts: ResearchFact[];
      fetched: Array<{ url: string; status: number; bytes: number }>;
      errors: Array<{ url: string; message: string }>;
    }> => {
      return researchCompetitors(data);
    },
  );
