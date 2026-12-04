import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

const unicodeRanges = {
  latin: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  cyrillic: "U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116",
};

export function loadReelFont(file: string, family: string, weight: number, subsets: (keyof typeof unicodeRanges)[]): string {
  for (const subset of subsets) {
    void loadFont({
      family,
      weight: String(weight),
      url: staticFile(`fonts/${file}-${subset}-${weight}-normal.woff2`),
      unicodeRange: unicodeRanges[subset],
    });
  }
  return family;
}
