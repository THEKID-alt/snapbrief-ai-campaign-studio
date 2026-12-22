import type { VideoContent } from "../campaign-schema";

/**
 * Turns a campaign's video script section into a Markdown shot list.
 * Pure function: handles missing/empty fields safely.
 */
export function shotListMarkdown(video: VideoContent | null | undefined): string {
  const lines: string[] = ["# Shot List"];

  if (!video) {
    lines.push("");
    lines.push("_No video script available._");
    return lines.join("\n");
  }

  if (video.duration) {
    lines.push("");
    lines.push(`**Duration:** ${video.duration}`);
  }
  if (video.hook) {
    lines.push("");
    lines.push(`**Hook:** ${video.hook}`);
  }
  if (video.visualDescription) {
    lines.push("");
    lines.push(`**Visual Direction:** ${video.visualDescription}`);
  }

  lines.push("");
  lines.push("## Scenes");

  if (!video.scenes || video.scenes.length === 0) {
    lines.push("");
    lines.push("_No scenes defined._");
  } else {
    video.scenes.forEach((scene, index) => {
      lines.push("");
      lines.push(`### Shot ${index + 1}`);
      if (scene.timecode) lines.push(`**Timecode:** ${scene.timecode}`);
      if (scene.visual) lines.push(`**Visual:** ${scene.visual}`);
      if (scene.camera) lines.push(`**Camera:** ${scene.camera}`);
      if (scene.onScreenText) lines.push(`**On-screen text:** ${scene.onScreenText}`);
      if (scene.voiceover) lines.push(`**Voiceover:** ${scene.voiceover}`);
    });
  }

  if (video.musicDirection) {
    lines.push("");
    lines.push(`**Music / sound:** ${video.musicDirection}`);
  }
  if (video.finalCta) {
    lines.push("");
    lines.push(`**Final CTA:** ${video.finalCta}`);
  }

  return lines.join("\n");
}

/**
 * Turns a campaign's video script section into a Markdown prompt pack with
 * copyable blocks for Google Flow/Veo and Runway.
 * Pure function: handles missing/empty fields safely.
 */
export function promptPackMarkdown(video: VideoContent | null | undefined): string {
  const lines: string[] = ["# Prompt Pack", ""];

  if (!video) {
    lines.push("_No video script available._");
    return lines.join("\n");
  }

  const baseParts: string[] = [];
  if (video.hook) baseParts.push(video.hook);
  if (video.visualDescription) baseParts.push(video.visualDescription);
  baseParts.push("Do not render text.");
  const basePrompt = baseParts.join(" ") || "Product video";

  lines.push("## Google Flow / Veo");
  lines.push("");
  lines.push("```");
  lines.push(basePrompt);
  lines.push("```");
  lines.push("");

  lines.push("## Runway");
  lines.push("");
  lines.push("```");
  lines.push(basePrompt);
  lines.push("```");
  lines.push("");

  if (video.scenes && video.scenes.length > 0) {
    lines.push("## Per-Scene Prompts");
    lines.push("");
    video.scenes.forEach((scene, index) => {
      lines.push(`### Shot ${index + 1}`);
      lines.push("");
      const sceneParts: string[] = [];
      if (scene.visual) sceneParts.push(scene.visual);
      if (scene.camera) sceneParts.push(scene.camera);
      sceneParts.push("Do not render text.");
      const scenePrompt = sceneParts.join(" ") || `Shot ${index + 1}`;
      lines.push("```");
      lines.push(scenePrompt);
      lines.push("```");
      lines.push("");
      if (scene.onScreenText) {
        lines.push(`Add in editing: ${scene.onScreenText}`);
        lines.push("");
      }
      if (scene.voiceover) {
        lines.push(`Voiceover: ${scene.voiceover}`);
        lines.push("");
      }
    });
  }

  if (video.musicDirection) {
    lines.push("## Music / Sound Direction");
    lines.push("");
    lines.push(video.musicDirection);
    lines.push("");
  }

  return lines.join("\n");
}
