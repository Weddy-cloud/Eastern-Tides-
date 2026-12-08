import { describe, expect, it } from "vitest";
import { isThemePreference, resolveTheme } from "../theme";
import { formatFileSize, initials, pageUrl, pluralize } from "../utils";

describe("theme", () => {
  it("follows the system only when set to system", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("rejects unknown stored values", () => {
    expect(isThemePreference("dark")).toBe(true);
    expect(isThemePreference("sepia")).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });
});

describe("utils", () => {
  it("formats file sizes", () => {
    expect(formatFileSize(0)).toBe("0 B");
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1536)).toBe("1.5 KB");
    expect(formatFileSize(5 * 1024 * 1024)).toBe("5.0 MB");
  });

  it("pluralizes", () => {
    expect(pluralize(1, "quiz", "quizzes")).toBe("1 quiz");
    expect(pluralize(2, "quiz", "quizzes")).toBe("2 quizzes");
    expect(pluralize(0, "day")).toBe("0 days");
  });

  it("builds initials and page links", () => {
    expect(initials("ada", "lovelace")).toBe("AL");
    expect(initials(" ", null, "?")).toBe("?");
    expect(pageUrl("https://x/a.pdf", 4)).toBe("https://x/a.pdf#page=4");
    expect(pageUrl("https://x/a.pdf")).toBe("https://x/a.pdf");
  });
});
