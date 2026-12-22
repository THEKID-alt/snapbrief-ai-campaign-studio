import { test } from "node:test";
import assert from "node:assert/strict";
import type { VideoContent } from "../campaign-schema";
import { promptPackMarkdown, shotListMarkdown } from "./storyboard";

const video: VideoContent = {
  duration: "15s",
  hook: "Open with a close-up of the bottle glistening in sunlight.",
  visualDescription: "Premium eco bottle on a marble countertop, soft natural lighting.",
  scenes: [
    {
      timecode: "0:00",
      visual: "Close-up of bottle on marble countertop.",
      camera: "Static macro shot",
      onScreenText: "Stay hydrated",
      voiceover: "Introducing the Aqua Bottle.",
    },
    {
      timecode: "0:05",
      visual: "Person unscrews cap and pours water into a glass.",
      camera: "Handheld, slightly angled",
      onScreenText: "",
      voiceover: "Cold for 24 hours.",
    },
  ],
  musicDirection: "Light acoustic background track",
  finalCta: "Shop now at aqua.example.com",
};

test("shotListMarkdown includes duration, hook, and visual direction", () => {
  const md = shotListMarkdown(video);
  assert.ok(md.includes("# Shot List"));
  assert.ok(md.includes("**Duration:** 15s"));
  assert.ok(md.includes("**Hook:** Open with a close-up of the bottle glistening in sunlight."));
  assert.ok(
    md.includes("**Visual Direction:** Premium eco bottle on a marble countertop, soft natural lighting."),
  );
});

test("shotListMarkdown lists each scene with its fields", () => {
  const md = shotListMarkdown(video);
  assert.ok(md.includes("### Shot 1"));
  assert.ok(md.includes("**Timecode:** 0:00"));
  assert.ok(md.includes("**Visual:** Close-up of bottle on marble countertop."));
  assert.ok(md.includes("**Camera:** Static macro shot"));
  assert.ok(md.includes("**On-screen text:** Stay hydrated"));
  assert.ok(md.includes("**Voiceover:** Introducing the Aqua Bottle."));
  assert.ok(md.includes("### Shot 2"));
  assert.ok(md.includes("**Camera:** Handheld, slightly angled"));
});

test("shotListMarkdown includes music direction and final CTA", () => {
  const md = shotListMarkdown(video);
  assert.ok(md.includes("**Music / sound:** Light acoustic background track"));
  assert.ok(md.includes("**Final CTA:** Shop now at aqua.example.com"));
});

test("shotListMarkdown handles null and undefined without crashing", () => {
  assert.doesNotThrow(() => shotListMarkdown(null));
  assert.doesNotThrow(() => shotListMarkdown(undefined));
  const nullMd = shotListMarkdown(null);
  assert.ok(nullMd.includes("# Shot List"));
  assert.ok(nullMd.includes("_No video script available._"));
  const undefinedMd = shotListMarkdown(undefined);
  assert.ok(undefinedMd.includes("# Shot List"));
});

test("shotListMarkdown handles empty fields safely", () => {
  const empty: VideoContent = {
    duration: "",
    hook: "",
    visualDescription: "",
    scenes: [],
    musicDirection: "",
    finalCta: "",
  };
  const md = shotListMarkdown(empty);
  assert.ok(md.includes("# Shot List"));
  assert.ok(md.includes("## Scenes"));
  assert.ok(md.includes("_No scenes defined._"));
  assert.ok(!md.includes("**Duration:**"));
  assert.ok(!md.includes("**Hook:**"));
});

test("promptPackMarkdown includes copyable blocks for Google Flow / Veo and Runway", () => {
  const md = promptPackMarkdown(video);
  assert.ok(md.includes("# Prompt Pack"));
  assert.ok(md.includes("## Google Flow / Veo"));
  assert.ok(md.includes("## Runway"));
  assert.ok(md.includes("```"));
  assert.ok(md.includes("Open with a close-up of the bottle glistening in sunlight."));
  assert.ok(md.includes("Premium eco bottle on a marble countertop, soft natural lighting."));
  assert.ok(md.includes("Do not render text."));
});

test("promptPackMarkdown includes per-scene prompts", () => {
  const md = promptPackMarkdown(video);
  assert.ok(md.includes("## Per-Scene Prompts"));
  assert.ok(md.includes("### Shot 1"));
  assert.ok(md.includes("### Shot 2"));
  assert.ok(md.includes("Do not render text."));
  assert.ok(md.includes("Static macro shot"));
  assert.ok(md.includes("Add in editing: Stay hydrated"));
  assert.ok(md.includes("Voiceover: Introducing the Aqua Bottle."));
  assert.ok(!md.includes("Text: Stay hydrated"));
});

test("promptPackMarkdown handles null and undefined without crashing", () => {
  assert.doesNotThrow(() => promptPackMarkdown(null));
  assert.doesNotThrow(() => promptPackMarkdown(undefined));
  const nullMd = promptPackMarkdown(null);
  assert.ok(nullMd.includes("# Prompt Pack"));
  assert.ok(nullMd.includes("_No video script available._"));
});

test("promptPackMarkdown handles empty fields safely", () => {
  const empty: VideoContent = {
    duration: "",
    hook: "",
    visualDescription: "",
    scenes: [],
    musicDirection: "",
    finalCta: "",
  };
  const md = promptPackMarkdown(empty);
  assert.ok(md.includes("# Prompt Pack"));
  assert.ok(md.includes("## Google Flow / Veo"));
  assert.ok(md.includes("## Runway"));
  assert.ok(md.includes("```"));
});
