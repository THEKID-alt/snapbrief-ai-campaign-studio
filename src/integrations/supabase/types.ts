export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15";
  };
  public: {
    Tables: {
      business_twins: {
        Row: {
          audience_profile: NonNullable<Json>;
          business_profile: NonNullable<Json>;
          competitors: NonNullable<Json>;
          created_at: string;
          evidence_sources: NonNullable<Json>;
          id: string;
          market_insights: NonNullable<Json>;
          positioning: NonNullable<Json>;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          audience_profile?: NonNullable<Json>;
          business_profile?: NonNullable<Json>;
          competitors?: NonNullable<Json>;
          created_at?: string;
          evidence_sources?: NonNullable<Json>;
          id?: string;
          market_insights?: NonNullable<Json>;
          positioning?: NonNullable<Json>;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          audience_profile?: NonNullable<Json>;
          business_profile?: NonNullable<Json>;
          competitors?: NonNullable<Json>;
          created_at?: string;
          evidence_sources?: NonNullable<Json>;
          id?: string;
          market_insights?: NonNullable<Json>;
          positioning?: NonNullable<Json>;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "business_twins_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      campaign_assets: {
        Row: {
          aspect_ratio: string | null;
          campaign_id: string;
          created_at: string;
          duration_seconds: number | null;
          error: string | null;
          external_job_id: string | null;
          id: string;
          is_selected: boolean;
          kind: string;
          metadata: NonNullable<Json>;
          mime_type: string | null;
          model: string | null;
          name: string;
          parent_asset_id: string | null;
          prompt: string | null;
          provider: string | null;
          purpose: string;
          size_bytes: number | null;
          status: string;
          storage_path: string | null;
          updated_at: string;
          user_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          aspect_ratio?: string | null;
          campaign_id: string;
          created_at?: string;
          duration_seconds?: number | null;
          error?: string | null;
          external_job_id?: string | null;
          id?: string;
          is_selected?: boolean;
          kind: string;
          metadata?: NonNullable<Json>;
          mime_type?: string | null;
          model?: string | null;
          name: string;
          parent_asset_id?: string | null;
          prompt?: string | null;
          provider?: string | null;
          purpose?: string;
          size_bytes?: number | null;
          status?: string;
          storage_path?: string | null;
          updated_at?: string;
          user_id: string;
          version?: number;
        };
        Update: {
          aspect_ratio?: string | null;
          campaign_id?: string;
          created_at?: string;
          duration_seconds?: number | null;
          error?: string | null;
          external_job_id?: string | null;
          id?: string;
          is_selected?: boolean;
          kind?: string;
          metadata?: NonNullable<Json>;
          mime_type?: string | null;
          model?: string | null;
          name?: string;
          parent_asset_id?: string | null;
          prompt?: string | null;
          provider?: string | null;
          purpose?: string;
          size_bytes?: number | null;
          status?: string;
          storage_path?: string | null;
          updated_at?: string;
          user_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "campaign_assets_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "campaign_assets_parent_asset_id_fkey";
            columns: ["parent_asset_id"];
            isOneToOne: false;
            referencedRelation: "campaign_assets";
            referencedColumns: ["id"];
          },
        ];
      };
      campaign_images: {
        Row: {
          campaign_id: string | null;
          content_type: string | null;
          created_at: string;
          file_name: string;
          id: string;
          size_bytes: number | null;
          storage_path: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          campaign_id?: string | null;
          content_type?: string | null;
          created_at?: string;
          file_name: string;
          id?: string;
          size_bytes?: number | null;
          storage_path: string;
          user_id: string;
        };
        Update: {
          campaign_id?: string | null;
          content_type?: string | null;
          created_at?: string;
          file_name?: string;
          id?: string;
          size_bytes?: number | null;
          storage_path?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "campaign_images_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
        ];
      };
      campaign_messages: {
        Row: {
          actions: NonNullable<Json>;
          campaign_id: string;
          content: string;
          created_at: string;
          id: string;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          actions?: NonNullable<Json>;
          campaign_id: string;
          content: string;
          created_at?: string;
          id?: string;
          role: string;
          user_id: string;
        };
        Update: {
          actions?: NonNullable<Json>;
          campaign_id?: string;
          content?: string;
          created_at?: string;
          id?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "campaign_messages_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
        ];
      };
      campaign_section_versions: {
        Row: {
          campaign_id: string;
          content: NonNullable<Json>;
          created_at: string;
          id: string;
          note: string | null;
          section_type: string;
          source: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          campaign_id: string;
          content?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          note?: string | null;
          section_type: string;
          source?: string;
          user_id: string;
        };
        Update: {
          campaign_id?: string;
          content?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          note?: string | null;
          section_type?: string;
          source?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "campaign_section_versions_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
        ];
      };
      campaign_sections: {
        Row: {
          campaign_id: string;
          content: NonNullable<Json>;
          created_at: string;
          id: string;
          is_demo: boolean;
          section_type: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          campaign_id: string;
          content?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          section_type: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          campaign_id?: string;
          content?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          section_type?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "campaign_sections_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
        ];
      };
      campaign_memories: {
        Row: {
          brand_name: string;
          content: string;
          created_at: string;
          id: string;
          status: "active" | "archived";
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          brand_name?: string;
          content?: string;
          created_at?: string;
          id?: string;
          status?: "active" | "archived";
          updated_at?: string;
          user_id: string;
        };
        Update: {
          brand_name?: string;
          content?: string;
          created_at?: string;
          id?: string;
          status?: "active" | "archived";
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "campaign_memories_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      campaigns: {
        Row: {
          angles: Json | null;
          answers: NonNullable<Json>;
          asset_plan: Json | null;
          audience: NonNullable<Json>;
          brief: Json | null;
          brief_approved_at: string | null;
          clarifications: Json | null;
          comparisons: Json | null;
          competitors: Json | null;
          consistency_check: Json | null;
          created_at: string;
          creative_bible: Json | null;
          extra_notes: string | null;
          generated_at: string | null;
          hooks: Json | null;
          id: string;
          intelligence: Json | null;
          is_demo: boolean;
          mode: string;
          name: string;
          objective: NonNullable<Json>;
          persona: Json | null;
          persona_ai: Json | null;
          persona_edited_at: string | null;
          platform_adaptations: Json | null;
          product: NonNullable<Json>;
          product_url: string | null;
          production_plan: Json | null;
          review: Json | null;
          review_history: Json | null;
          saved_hooks: Json | null;
          selected_angle: string | null;
          selected_variation_id: string | null;
          status: string;
          style: NonNullable<Json>;
          updated_at: string;
          user_id: string;
          variations: Json | null;
        };
        ComputedFields: never;
        Insert: {
          angles?: Json | null;
          answers?: NonNullable<Json>;
          asset_plan?: Json | null;
          audience?: NonNullable<Json>;
          brief?: Json | null;
          brief_approved_at?: string | null;
          clarifications?: Json | null;
          comparisons?: Json | null;
          competitors?: Json | null;
          consistency_check?: Json | null;
          created_at?: string;
          creative_bible?: Json | null;
          extra_notes?: string | null;
          generated_at?: string | null;
          hooks?: Json | null;
          id?: string;
          intelligence?: Json | null;
          is_demo?: boolean;
          mode?: string;
          name: string;
          objective?: NonNullable<Json>;
          persona?: Json | null;
          persona_ai?: Json | null;
          persona_edited_at?: string | null;
          platform_adaptations?: Json | null;
          product?: NonNullable<Json>;
          product_url?: string | null;
          production_plan?: Json | null;
          review?: Json | null;
          review_history?: Json | null;
          saved_hooks?: Json | null;
          selected_angle?: string | null;
          selected_variation_id?: string | null;
          status?: string;
          style?: NonNullable<Json>;
          updated_at?: string;
          user_id: string;
          variations?: Json | null;
        };
        Update: {
          angles?: Json | null;
          answers?: NonNullable<Json>;
          asset_plan?: Json | null;
          audience?: NonNullable<Json>;
          brief?: Json | null;
          brief_approved_at?: string | null;
          clarifications?: Json | null;
          comparisons?: Json | null;
          competitors?: Json | null;
          consistency_check?: Json | null;
          created_at?: string;
          creative_bible?: Json | null;
          extra_notes?: string | null;
          generated_at?: string | null;
          hooks?: Json | null;
          id?: string;
          intelligence?: Json | null;
          is_demo?: boolean;
          mode?: string;
          name?: string;
          objective?: NonNullable<Json>;
          persona?: Json | null;
          persona_ai?: Json | null;
          persona_edited_at?: string | null;
          platform_adaptations?: Json | null;
          product?: NonNullable<Json>;
          product_url?: string | null;
          production_plan?: Json | null;
          review?: Json | null;
          review_history?: Json | null;
          saved_hooks?: Json | null;
          selected_angle?: string | null;
          selected_variation_id?: string | null;
          status?: string;
          style?: NonNullable<Json>;
          updated_at?: string;
          user_id?: string;
          variations?: Json | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          ai_credits_limit: number;
          ai_credits_used: number;
          brand_description: string | null;
          brand_kit: NonNullable<Json>;
          brand_name: string | null;
          brand_website: string | null;
          created_at: string;
          default_brand_tone: string | null;
          default_target_audience: string | null;
          email: string | null;
          full_name: string | null;
          id: string;
          plan: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          ai_credits_limit?: number;
          ai_credits_used?: number;
          brand_description?: string | null;
          brand_kit?: NonNullable<Json>;
          brand_name?: string | null;
          brand_website?: string | null;
          created_at?: string;
          default_brand_tone?: string | null;
          default_target_audience?: string | null;
          email?: string | null;
          full_name?: string | null;
          id: string;
          plan?: string;
          updated_at?: string;
        };
        Update: {
          ai_credits_limit?: number;
          ai_credits_used?: number;
          brand_description?: string | null;
          brand_kit?: NonNullable<Json>;
          brand_name?: string | null;
          brand_website?: string | null;
          created_at?: string;
          default_brand_tone?: string | null;
          default_target_audience?: string | null;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          plan?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      provider_usage_events: {
        Row: {
          campaign_id: string | null;
          created_at: string;
          error: string | null;
          id: string;
          kind: string;
          metadata: NonNullable<Json>;
          model: string | null;
          provider: string;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          campaign_id?: string | null;
          created_at?: string;
          error?: string | null;
          id?: string;
          kind: string;
          metadata?: NonNullable<Json>;
          model?: string | null;
          provider: string;
          status: string;
          user_id: string;
        };
        Update: {
          campaign_id?: string | null;
          created_at?: string;
          error?: string | null;
          id?: string;
          kind?: string;
          metadata?: NonNullable<Json>;
          model?: string | null;
          provider?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "provider_usage_events_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
