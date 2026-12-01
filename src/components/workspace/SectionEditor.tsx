import { TextAreaField, TextField } from "@/components/campaign/fields";
import { Button } from "@/components/ui/button";
import type {
  AdsContent,
  EmailContent,
  LandingContent,
  SectionType,
  SocialContent,
  StrategyContent,
  VideoContent,
} from "@/lib/campaign-schema";
import {
  adVariationToMarkdown,
  copyToClipboard,
  downloadTextFile,
  sectionToMarkdown,
  slugify,
  socialPostToMarkdown,
  videoSceneToMarkdown,
} from "@/lib/export";
import { getAssetSaveState, type AssetSaveState } from "@/lib/channels/registry";
import { Copy, Download, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";

async function copyAsset(label: string, text: string) {
  const ok = await copyToClipboard(text);
  if (ok) toast.success(`${label} copied`);
  else toast.error("Copy failed — your browser blocked clipboard access");
}

function downloadAsset(filename: string, label: string, text: string) {
  downloadTextFile(filename, text);
  toast.success(`${label} downloaded`);
}

/**
 * Editable views for every generated section. Each editor is fully controlled so
 * the workspace owns dirty-state, save and reset behaviour.
 */

type EditorProps<T> = {
  content: T;
  savedContent?: T | undefined;
  onChange: (next: T) => void;
  isDirty?: boolean | undefined;
  campaignSlug?: string | undefined;
};
type AssetEditorProps<T> = EditorProps<T> & {
  onRegenerateItem?: ((index: number) => void) | undefined;
  regeneratingIndex?: number | null | undefined;
  busy?: boolean | undefined;
};

function Block({
  title,
  channel,
  format,
  isDirty,
  saveState,
  action,
  children,
}: {
  title: string;
  channel?: string | undefined;
  format?: string | undefined;
  isDirty?: boolean | undefined;
  saveState?: AssetSaveState | undefined;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const resolvedState: AssetSaveState | undefined =
    saveState ?? (isDirty === undefined ? undefined : isDirty ? "dirty" : "saved");
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            {resolvedState !== undefined && (
              <span
                className={
                  resolvedState === "new"
                    ? "rounded-full bg-accent/20 px-2 py-0.5 text-[11px] font-medium text-accent-foreground"
                    : resolvedState === "dirty"
                      ? "rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary"
                      : "rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                }
              >
                {resolvedState === "new"
                  ? "New · unsaved"
                  : resolvedState === "dirty"
                    ? "Unsaved edits"
                    : "Saved"}
              </span>
            )}
          </div>
          {(channel || format) && (
            <p className="text-xs text-muted-foreground">
              {[channel, format].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
        {action}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function StrategyEditor({
  content,
  onChange,
  isDirty,
  campaignSlug = "campaign",
}: EditorProps<StrategyContent>) {
  const set = (key: keyof StrategyContent) => (value: string) =>
    onChange({ ...content, [key]: value });
  return (
    <Block
      title="Campaign strategy"
      channel="Strategy"
      format="Campaign brief"
      isDirty={isDirty}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void copyAsset("Strategy", sectionToMarkdown("strategy", content))}
          >
            <Copy className="size-3.5" /> Copy
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              downloadAsset(
                `${campaignSlug}-strategy.md`,
                "Strategy",
                sectionToMarkdown("strategy", content),
              )
            }
          >
            <Download className="size-3.5" /> Download
          </Button>
        </div>
      }
    >
      <TextAreaField
        label="Campaign concept"
        id="concept"
        value={content.concept}
        onChange={set("concept")}
      />
      <TextAreaField
        label="Target audience summary"
        id="audienceSummary"
        value={content.audienceSummary}
        onChange={set("audienceSummary")}
      />
      <TextAreaField
        label="Core message"
        id="coreMessage"
        value={content.coreMessage}
        onChange={set("coreMessage")}
        rows={3}
      />
      <TextAreaField
        label="Unique selling proposition"
        id="usp"
        value={content.usp}
        onChange={set("usp")}
        rows={3}
      />
      <TextAreaField
        label="Recommended positioning"
        id="positioning"
        value={content.positioning}
        onChange={set("positioning")}
        rows={3}
      />
      <TextAreaField
        label="Campaign angle"
        id="angle"
        value={content.angle}
        onChange={set("angle")}
        rows={3}
      />
    </Block>
  );
}

function AdsEditor({
  content,
  savedContent,
  onChange,
  campaignSlug = "campaign",
  onRegenerateItem,
  regeneratingIndex,
  busy,
}: AssetEditorProps<AdsContent>) {
  const update = (index: number, key: keyof AdsContent["variations"][number], value: string) => {
    const variations = content.variations.map((v, i) => (i === index ? { ...v, [key]: value } : v));
    onChange({ variations });
  };
  return (
    <div className="space-y-4">
      {content.variations.map((variation, index) => {
        const itemState = getAssetSaveState(variation, savedContent?.variations, index);
        return (
          <Block
            key={index}
            title={`Variation ${index + 1}`}
            channel="Ads"
            format="Paid ad variation"
            saveState={itemState}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    void copyAsset(
                      `Ad variation ${index + 1}`,
                      adVariationToMarkdown(variation, index),
                    )
                  }
                >
                  <Copy className="size-3.5" /> Copy
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    downloadAsset(
                      `${campaignSlug}-ad-variation-${index + 1}.md`,
                      `Ad variation ${index + 1}`,
                      adVariationToMarkdown(variation, index),
                    )
                  }
                >
                  <Download className="size-3.5" /> Download
                </Button>
                {onRegenerateItem && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy || itemState === "new"}
                    title={
                      itemState === "new"
                        ? "Save changes before regenerating a newly added variation"
                        : undefined
                    }
                    onClick={() => onRegenerateItem(index)}
                  >
                    {regeneratingIndex === index ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="size-3.5" />
                    )}
                    Regenerate ad
                  </Button>
                )}
              </div>
            }
          >
            <TextField
              label="Headline"
              id={`ad-${index}-headline`}
              value={variation.headline}
              onChange={(v) => update(index, "headline", v)}
            />
            <TextAreaField
              label="Primary text"
              id={`ad-${index}-primary`}
              value={variation.primaryText}
              onChange={(v) => update(index, "primaryText", v)}
            />
            <TextField
              label="Short description"
              id={`ad-${index}-desc`}
              value={variation.description}
              onChange={(v) => update(index, "description", v)}
            />
            <TextField
              label="Call to action"
              id={`ad-${index}-cta`}
              value={variation.cta}
              onChange={(v) => update(index, "cta", v)}
            />
            {content.variations.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  onChange({ variations: content.variations.filter((_, i) => i !== index) })
                }
              >
                <Trash2 className="size-4" /> Remove variation
              </Button>
            )}
          </Block>
        );
      })}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() =>
          onChange({
            variations: [
              ...content.variations,
              { headline: "", primaryText: "", description: "", cta: "" },
            ],
          })
        }
      >
        <Plus className="size-4" /> Add variation
      </Button>
    </div>
  );
}

function SocialEditor({
  content,
  savedContent,
  onChange,
  campaignSlug = "campaign",
  onRegenerateItem,
  regeneratingIndex,
  busy,
}: AssetEditorProps<SocialContent>) {
  const update = (index: number, key: keyof SocialContent["posts"][number], value: string) => {
    onChange({ posts: content.posts.map((p, i) => (i === index ? { ...p, [key]: value } : p)) });
  };
  return (
    <div className="space-y-4">
      {content.posts.map((post, index) => {
        const itemState = getAssetSaveState(post, savedContent?.posts, index);
        return (
          <Block
            key={index}
            title={post.platform || `Post ${index + 1}`}
            channel="Social"
            format={post.notes ? `Social post · ${post.notes}` : "Social post"}
            saveState={itemState}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    void copyAsset(
                      post.platform ? `${post.platform} post` : `Post ${index + 1}`,
                      socialPostToMarkdown(post),
                    )
                  }
                >
                  <Copy className="size-3.5" /> Copy
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    downloadAsset(
                      `${campaignSlug}-social-${slugify(post.platform || `post-${index + 1}`)}.md`,
                      post.platform ? `${post.platform} post` : `Post ${index + 1}`,
                      socialPostToMarkdown(post),
                    )
                  }
                >
                  <Download className="size-3.5" /> Download
                </Button>
                {onRegenerateItem && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy || itemState === "new"}
                    title={
                      itemState === "new"
                        ? "Save changes before regenerating a newly added post"
                        : undefined
                    }
                    onClick={() => onRegenerateItem(index)}
                  >
                    {regeneratingIndex === index ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="size-3.5" />
                    )}
                    Regenerate post
                  </Button>
                )}
              </div>
            }
          >
            <TextField
              label="Platform"
              id={`social-${index}-platform`}
              value={post.platform}
              onChange={(v) => update(index, "platform", v)}
            />
            <TextField
              label="Hook"
              id={`social-${index}-hook`}
              value={post.hook}
              onChange={(v) => update(index, "hook", v)}
            />
            <TextAreaField
              label="Content"
              id={`social-${index}-content`}
              rows={6}
              value={post.content}
              onChange={(v) => update(index, "content", v)}
            />
            <TextField
              label="Hashtags"
              id={`social-${index}-tags`}
              value={post.hashtags}
              onChange={(v) => update(index, "hashtags", v)}
            />
            <TextField
              label="Format notes"
              id={`social-${index}-notes`}
              value={post.notes}
              onChange={(v) => update(index, "notes", v)}
            />
            {content.posts.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onChange({ posts: content.posts.filter((_, i) => i !== index) })}
              >
                <Trash2 className="size-4" /> Remove post
              </Button>
            )}
          </Block>
        );
      })}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() =>
          onChange({
            posts: [
              ...content.posts,
              { platform: "", hook: "", content: "", hashtags: "", notes: "" },
            ],
          })
        }
      >
        <Plus className="size-4" /> Add social post
      </Button>
    </div>
  );
}

function EmailEditor({
  content,
  onChange,
  isDirty,
  campaignSlug = "campaign",
}: EditorProps<EmailContent>) {
  const set = (key: keyof EmailContent) => (value: string) =>
    onChange({ ...content, [key]: value });
  return (
    <Block
      title="Campaign email"
      channel="Email"
      format="Marketing email"
      isDirty={isDirty}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void copyAsset("Email", sectionToMarkdown("email", content))}
          >
            <Copy className="size-3.5" /> Copy
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              downloadAsset(
                `${campaignSlug}-email.md`,
                "Email",
                sectionToMarkdown("email", content),
              )
            }
          >
            <Download className="size-3.5" /> Download
          </Button>
        </div>
      }
    >
      <TextField
        label="Subject line"
        id="subject"
        value={content.subject}
        onChange={set("subject")}
      />
      <TextField
        label="Preview text"
        id="previewText"
        value={content.previewText}
        onChange={set("previewText")}
      />
      <TextAreaField
        label="Email body"
        id="body"
        rows={14}
        value={content.body}
        onChange={set("body")}
      />
      <TextField label="Call to action" id="email-cta" value={content.cta} onChange={set("cta")} />
    </Block>
  );
}

function VideoEditor({
  content,
  savedContent,
  onChange,
  isDirty,
  campaignSlug = "campaign",
}: EditorProps<VideoContent>) {
  const set = (key: keyof VideoContent) => (value: string) =>
    onChange({ ...content, [key]: value });
  const updateScene = (index: number, key: keyof VideoContent["scenes"][number], value: string) =>
    onChange({
      ...content,
      scenes: content.scenes.map((s, i) => (i === index ? { ...s, [key]: value } : s)),
    });

  return (
    <div className="space-y-4">
      <Block
        title="Video overview"
        channel="Video"
        format="Video ad concept"
        isDirty={isDirty}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void copyAsset("Video script", sectionToMarkdown("video", content))}
            >
              <Copy className="size-3.5" /> Copy
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                downloadAsset(
                  `${campaignSlug}-video.md`,
                  "Video script",
                  sectionToMarkdown("video", content),
                )
              }
            >
              <Download className="size-3.5" /> Download
            </Button>
          </div>
        }
      >
        <TextField
          label="Duration"
          id="duration"
          value={content.duration}
          onChange={set("duration")}
        />
        <TextAreaField
          label="Hook"
          id="hook"
          rows={3}
          value={content.hook}
          onChange={set("hook")}
        />
        <TextAreaField
          label="Visual description"
          id="visualDescription"
          rows={3}
          value={content.visualDescription}
          onChange={set("visualDescription")}
        />
      </Block>

      {content.scenes.map((scene, index) => {
        const itemState = getAssetSaveState(scene, savedContent?.scenes, index);
        return (
          <Block
            key={index}
            title={`Scene ${index + 1}`}
            channel="Video"
            format={scene.timecode ? `Storyboard scene · ${scene.timecode}` : "Storyboard scene"}
            saveState={itemState}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    void copyAsset(`Scene ${index + 1}`, videoSceneToMarkdown(scene, index))
                  }
                >
                  <Copy className="size-3.5" /> Copy
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    downloadAsset(
                      `${campaignSlug}-video-scene-${index + 1}.md`,
                      `Scene ${index + 1}`,
                      videoSceneToMarkdown(scene, index),
                    )
                  }
                >
                  <Download className="size-3.5" /> Download
                </Button>
              </div>
            }
          >
            <TextField
              label="Timecode"
              id={`scene-${index}-time`}
              value={scene.timecode}
              onChange={(v) => updateScene(index, "timecode", v)}
            />
            <TextAreaField
              label="Visual"
              id={`scene-${index}-visual`}
              rows={2}
              value={scene.visual}
              onChange={(v) => updateScene(index, "visual", v)}
            />
            <TextField
              label="Camera direction"
              id={`scene-${index}-camera`}
              value={scene.camera}
              onChange={(v) => updateScene(index, "camera", v)}
            />
            <TextField
              label="On-screen text"
              id={`scene-${index}-text`}
              value={scene.onScreenText}
              onChange={(v) => updateScene(index, "onScreenText", v)}
            />
            <TextAreaField
              label="Voiceover"
              id={`scene-${index}-vo`}
              rows={2}
              value={scene.voiceover}
              onChange={(v) => updateScene(index, "voiceover", v)}
            />
            {content.scenes.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  onChange({ ...content, scenes: content.scenes.filter((_, i) => i !== index) })
                }
              >
                <Trash2 className="size-4" /> Remove scene
              </Button>
            )}
          </Block>
        );
      })}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() =>
          onChange({
            ...content,
            scenes: [
              ...content.scenes,
              { timecode: "", visual: "", camera: "", onScreenText: "", voiceover: "" },
            ],
          })
        }
      >
        <Plus className="size-4" /> Add scene
      </Button>
      <TextAreaField
        label="Music / sound direction"
        id="musicDirection"
        rows={2}
        value={content.musicDirection}
        onChange={set("musicDirection")}
      />
      <TextField
        label="Final CTA"
        id="video-cta"
        value={content.finalCta}
        onChange={set("finalCta")}
      />
    </div>
  );
}

function LandingEditor({
  content,
  onChange,
  isDirty,
  campaignSlug = "campaign",
}: EditorProps<LandingContent>) {
  const set = (key: keyof LandingContent) => (value: string) =>
    onChange({ ...content, [key]: value });

  return (
    <div className="space-y-4">
      <Block
        title="Hero & problem"
        channel="Landing Page"
        format="Landing page copy"
        isDirty={isDirty}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void copyAsset("Landing page", sectionToMarkdown("landing", content))}
            >
              <Copy className="size-3.5" /> Copy
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                downloadAsset(
                  `${campaignSlug}-landing.md`,
                  "Landing page",
                  sectionToMarkdown("landing", content),
                )
              }
            >
              <Download className="size-3.5" /> Download
            </Button>
          </div>
        }
      >
        <TextField
          label="Hero headline"
          id="heroHeadline"
          value={content.heroHeadline}
          onChange={set("heroHeadline")}
        />
        <TextAreaField
          label="Hero subheading"
          id="heroSubheading"
          rows={3}
          value={content.heroSubheading}
          onChange={set("heroSubheading")}
        />
        <TextField
          label="Hero CTA"
          id="heroCta"
          value={content.heroCta}
          onChange={set("heroCta")}
        />
        <TextAreaField
          label="Problem"
          id="problem"
          rows={4}
          value={content.problem}
          onChange={set("problem")}
        />
      </Block>

      <Block title="Benefits" channel="Landing Page" format="Benefit list" isDirty={isDirty}>
        {content.benefits.map((benefit, index) => (
          <div key={index} className="flex items-end gap-2">
            <TextField
              className="flex-1"
              label={`Benefit ${index + 1}`}
              id={`benefit-${index}`}
              value={benefit}
              onChange={(v) =>
                onChange({
                  ...content,
                  benefits: content.benefits.map((b, i) => (i === index ? v : b)),
                })
              }
            />
            {content.benefits.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove benefit ${index + 1}`}
                onClick={() =>
                  onChange({ ...content, benefits: content.benefits.filter((_, i) => i !== index) })
                }
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange({ ...content, benefits: [...content.benefits, ""] })}
        >
          <Plus className="size-4" /> Add benefit
        </Button>
      </Block>

      <Block title="Features" channel="Landing Page" format="Feature cards" isDirty={isDirty}>
        {content.features.map((feature, index) => (
          <div key={index} className="space-y-3 rounded-lg border border-border p-4">
            <TextField
              label="Title"
              id={`feature-${index}-title`}
              value={feature.title}
              onChange={(v) =>
                onChange({
                  ...content,
                  features: content.features.map((f, i) => (i === index ? { ...f, title: v } : f)),
                })
              }
            />
            <TextAreaField
              label="Description"
              id={`feature-${index}-desc`}
              rows={2}
              value={feature.description}
              onChange={(v) =>
                onChange({
                  ...content,
                  features: content.features.map((f, i) =>
                    i === index ? { ...f, description: v } : f,
                  ),
                })
              }
            />
            {content.features.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  onChange({ ...content, features: content.features.filter((_, i) => i !== index) })
                }
              >
                <Trash2 className="size-4" /> Remove feature
              </Button>
            )}
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            onChange({
              ...content,
              features: [...content.features, { title: "", description: "" }],
            })
          }
        >
          <Plus className="size-4" /> Add feature
        </Button>
      </Block>

      <TextAreaField
        label="Social proof placeholder"
        id="socialProofPlaceholder"
        rows={3}
        hint="Marked as a placeholder on purpose — replace with real customer proof before publishing."
        value={content.socialProofPlaceholder}
        onChange={set("socialProofPlaceholder")}
      />

      <Block
        title="FAQ"
        channel="Landing Page"
        format="Frequently asked questions"
        isDirty={isDirty}
      >
        {content.faq.map((entry, index) => (
          <div key={index} className="space-y-3 rounded-lg border border-border p-4">
            <TextField
              label="Question"
              id={`faq-${index}-q`}
              value={entry.question}
              onChange={(v) =>
                onChange({
                  ...content,
                  faq: content.faq.map((f, i) => (i === index ? { ...f, question: v } : f)),
                })
              }
            />
            <TextAreaField
              label="Answer"
              id={`faq-${index}-a`}
              rows={3}
              value={entry.answer}
              onChange={(v) =>
                onChange({
                  ...content,
                  faq: content.faq.map((f, i) => (i === index ? { ...f, answer: v } : f)),
                })
              }
            />
            {content.faq.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  onChange({ ...content, faq: content.faq.filter((_, i) => i !== index) })
                }
              >
                <Trash2 className="size-4" /> Remove question
              </Button>
            )}
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            onChange({ ...content, faq: [...content.faq, { question: "", answer: "" }] })
          }
        >
          <Plus className="size-4" /> Add question
        </Button>
      </Block>

      <TextAreaField
        label="Final CTA"
        id="finalCta"
        rows={2}
        value={content.finalCta}
        onChange={set("finalCta")}
      />
    </div>
  );
}

export function SectionEditor({
  section,
  content,
  savedContent,
  onChange,
  isDirty,
  campaignSlug,
  onRegenerateItem,
  regeneratingIndex,
  busy,
}: {
  section: SectionType;
  content: unknown;
  savedContent?: unknown;
  onChange: (next: unknown) => void;
  isDirty?: boolean | undefined;
  campaignSlug?: string | undefined;
  onRegenerateItem?: ((index: number) => void) | undefined;
  regeneratingIndex?: number | null | undefined;
  busy?: boolean | undefined;
}) {
  switch (section) {
    case "strategy":
      return (
        <StrategyEditor
          content={content as StrategyContent}
          savedContent={savedContent as StrategyContent | undefined}
          onChange={onChange}
          isDirty={isDirty}
          campaignSlug={campaignSlug}
        />
      );
    case "ads":
      return (
        <AdsEditor
          content={content as AdsContent}
          savedContent={savedContent as AdsContent | undefined}
          onChange={onChange}
          isDirty={isDirty}
          campaignSlug={campaignSlug}
          onRegenerateItem={onRegenerateItem}
          regeneratingIndex={regeneratingIndex}
          busy={busy}
        />
      );
    case "social":
      return (
        <SocialEditor
          content={content as SocialContent}
          savedContent={savedContent as SocialContent | undefined}
          onChange={onChange}
          isDirty={isDirty}
          campaignSlug={campaignSlug}
          onRegenerateItem={onRegenerateItem}
          regeneratingIndex={regeneratingIndex}
          busy={busy}
        />
      );
    case "email":
      return (
        <EmailEditor
          content={content as EmailContent}
          savedContent={savedContent as EmailContent | undefined}
          onChange={onChange}
          isDirty={isDirty}
          campaignSlug={campaignSlug}
        />
      );
    case "video":
      return (
        <VideoEditor
          content={content as VideoContent}
          savedContent={savedContent as VideoContent | undefined}
          onChange={onChange}
          isDirty={isDirty}
          campaignSlug={campaignSlug}
        />
      );
    case "landing":
      return (
        <LandingEditor
          content={content as LandingContent}
          savedContent={savedContent as LandingContent | undefined}
          onChange={onChange}
          isDirty={isDirty}
          campaignSlug={campaignSlug}
        />
      );
    default:
      return null;
  }
}
