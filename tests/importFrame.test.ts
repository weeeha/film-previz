import { describe, it, expect } from "vitest";
import { IMPORT_FRAMES, frameTurnX, fileToContent } from "../src/viewer/importFrame";

type V3 = [number, number, number];
const metricToContent = ([x, y, z]: V3): V3 => [x / 2.5, (y - 1.2) / 2.5, z / 2.5];
const opencvRaw = ([x, y, z]: V3): V3 => [x / 2.5, -(y - 1.2) / 2.5, -z / 2.5];
const yupRaw = ([x, y, z]: V3): V3 => [x / 2.5, (y - 1.2) / 2.5, z / 2.5];
const doorBase: V3 = [0.6, 0, -3.95];
const doorTop: V3 = [0.6, 2.0, -3.95];

describe("import frames", () => {
  it("lists both frames", () => expect(IMPORT_FRAMES).toEqual(["opencv", "y-up"]));

  it("turns only OpenCV files", () => {
    expect(frameTurnX("opencv")).toBeCloseTo(Math.PI, 12);
    expect(frameTurnX("y-up")).toBe(0);
  });

  it("both files land on the same content points in their own frame", () => {
    for (const p of [doorBase, doorTop]) {
      fileToContent("opencv", opencvRaw(p)).forEach((v, i) => expect(v).toBeCloseTo(metricToContent(p)[i]!, 9));
      fileToContent("y-up", yupRaw(p)).forEach((v, i) => expect(v).toBeCloseTo(metricToContent(p)[i]!, 9));
    }
  });

  it("a y-up file read as OpenCV is upside down", () => {
    const base = fileToContent("opencv", yupRaw(doorBase)), top = fileToContent("opencv", yupRaw(doorTop));
    expect(top[1]).toBeLessThan(base[1]);
  });
});
