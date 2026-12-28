import { describe, expect, it } from "vitest";
import { parseInput } from "../form-input";
import { mediaDetailsSchema, videoFormSchema } from "./schema";

describe("mediaDetailsSchema", () => {
  it("saves a description without consent", () => {
    const result = parseInput(mediaDetailsSchema, { altText: "Players warming up", caption: "", credit: "" });
    expect(result.ok && result.data).toMatchObject({ altText: "Players warming up", caption: null, usageConsentConfirmed: false });
  });

  it("will not confirm consent without a description and a consent record", () => {
    const result = parseInput(mediaDetailsSchema, { usageConsentConfirmed: "on", altText: "", usageConsentNote: "" });
    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.fieldErrors).sort()).toEqual(["altText", "usageConsentNote"]);
  });

  it("confirms consent when both are given", () => {
    const result = parseInput(mediaDetailsSchema, {
      usageConsentConfirmed: "on",
      altText: "Team photo at Tuba",
      usageConsentNote: "Signed consent forms on file, January 2027",
    });
    expect(result.ok && result.data.usageConsentConfirmed).toBe(true);
  });
});

describe("videoFormSchema", () => {
  it("stores the provider and id, not the pasted address", () => {
    const result = parseInput(videoFormSchema, { videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", altText: "Highlights" });
    expect(result.ok && result.data).toMatchObject({ videoProvider: "youtube", videoId: "dQw4w9WgXcQ", altText: "Highlights" });
    expect(result.ok && "videoUrl" in result.data).toBe(false);
  });

  it("refuses links that are not YouTube or Vimeo over https", () => {
    for (const videoUrl of ["http://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://example.org/video.mp4", "javascript:alert(1)"]) {
      const result = parseInput(videoFormSchema, { videoUrl, altText: "Clip" });
      expect(!result.ok && result.fieldErrors.videoUrl).toBeTruthy();
    }
  });
});
