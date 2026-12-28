import { describe, expect, it } from "vitest";
import { parsePublicSettings } from "@/lib/settings/schema";
import { parseInput } from "../form-input";
import {
  contactFormSchema,
  contactFormValues,
  describeContact,
  describeSocials,
  isPublishable,
  locationFormSchema,
  locationFormValues,
  socialFormSchema,
  socialFormValues,
} from "./schema";

describe("contactFormSchema", () => {
  it("stores blanks as null and keeps numbers as typed", () => {
    const parsed = parseInput(contactFormSchema, { email: " info@example.org ", phone: "024 123 4567", whatsapp: "  " });
    expect(parsed).toEqual({ ok: true, data: { email: "info@example.org", phone: "024 123 4567", whatsapp: null } });
  });

  it("refuses a malformed email and a phone number with too few digits", () => {
    const parsed = parseInput(contactFormSchema, { email: "info@", phone: "12345", whatsapp: "" });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(Object.keys(parsed.fieldErrors).sort()).toEqual(["email", "phone"]);
  });

  it("produces a value the public site shows", () => {
    const parsed = parseInput(contactFormSchema, { email: "info@example.org", phone: "+233 24 123 4567", whatsapp: "" });
    if (!parsed.ok) throw new Error("expected valid input");
    expect(isPublishable("contact", parsed.data)).toBe(true);
    const { settings } = parsePublicSettings([{ key: "contact", value: parsed.data }]);
    expect(settings.contact.phone?.href).toBe("tel:+233241234567");
  });
});

describe("socialFormSchema", () => {
  it("keeps the links given, in platform order, normalised", () => {
    const parsed = parseInput(socialFormSchema, { facebook: "https://www.facebook.com/club", instagram: "https://instagram.com/club", x: "" });
    expect(parsed).toEqual({
      ok: true,
      data: [
        { platform: "instagram", url: "https://instagram.com/club" },
        { platform: "facebook", url: "https://www.facebook.com/club" },
      ],
    });
  });

  it("refuses a link to another site or without https, beside its field", () => {
    const parsed = parseInput(socialFormSchema, { instagram: "https://instagram.com.evil.example/club", tiktok: "http://www.tiktok.com/@club" });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(Object.keys(parsed.fieldErrors).sort()).toEqual(["instagram", "tiktok"]);
  });

  it("allows clearing every account", () => {
    expect(parseInput(socialFormSchema, {})).toEqual({ ok: true, data: [] });
    expect(isPublishable("social", [])).toBe(true);
  });
});

describe("locationFormSchema", () => {
  const valid = { latitude: "5.6037", longitude: "-0.1870", directions: "", verified: "on" };

  it("stores a verified location the public site shows", () => {
    const parsed = parseInput(locationFormSchema, valid);
    expect(parsed).toEqual({ ok: true, data: { verified: true, latitude: 5.6037, longitude: -0.187, directions: null } });
    if (parsed.ok) expect(isPublishable("location", parsed.data)).toBe(true);
  });

  it("refuses a pin nobody has confirmed", () => {
    const parsed = parseInput(locationFormSchema, { ...valid, verified: "" });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.fieldErrors.verified).toBeDefined();
  });

  it("refuses coordinates outside Ghana, swapped or not numbers", () => {
    for (const input of [
      { ...valid, latitude: "51.5" },
      { ...valid, latitude: "-0.1870", longitude: "5.6037" },
      { ...valid, latitude: "five" },
      { ...valid, longitude: "" },
    ]) {
      expect(parseInput(locationFormSchema, input).ok).toBe(false);
    }
  });
});

describe("form values", () => {
  it("fills the contact form from a stored value and ignores a broken one", () => {
    expect(contactFormValues({ email: "info@example.org", phone: null })).toEqual({ email: "info@example.org", phone: "", whatsapp: "" });
    expect(contactFormValues({ email: 42 })).toEqual({ email: "", phone: "", whatsapp: "" });
  });

  it("fills one field per platform", () => {
    expect(socialFormValues([{ platform: "youtube", url: "https://www.youtube.com/@club" }])).toMatchObject({ youtube: "https://www.youtube.com/@club", instagram: "" });
  });

  it("asks for the pin to be confirmed again on every save", () => {
    expect(locationFormValues({ verified: true, latitude: 5.6, longitude: -0.18, directions: "By the gate" })).toEqual({
      latitude: "5.6",
      longitude: "-0.18",
      directions: "By the gate",
      verified: false,
    });
  });
});

describe("descriptions for the audit log", () => {
  it("names what is shown without repeating the values", () => {
    expect(describeContact({ email: "info@example.org", phone: null, whatsapp: "024 123 4567" })).toBe("email, WhatsApp");
    expect(describeContact({ email: null, phone: null, whatsapp: null })).toBe("none");
    expect(describeSocials([{ platform: "x", url: "https://x.com/club" }])).toBe("X (Twitter)");
  });
});
