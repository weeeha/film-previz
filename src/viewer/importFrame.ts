// The axes a scene file is stored in, and the turn that brings it into three.js axes (y up).
// Marble exports OpenCV axes (y down, z forward): a 180 degree turn about x. Atlas, per its docs, writes a y-up
// three.js world, which loads as is. Not yet checked on a real Atlas file.
import { IMPORT_FRAMES, type ImportFrame } from "../model/types";

export { IMPORT_FRAMES };
export type Vec3 = [number, number, number];

/** The rotation about x, in radians, that the splat and the collider get on load. */
export function frameTurnX(frame: ImportFrame): number {
  return frame === "opencv" ? Math.PI : 0;
}

/** The point map the turn applies: (x, -y, -z) for OpenCV, unchanged for y up. */
export function fileToContent(frame: ImportFrame, [x, y, z]: Vec3): Vec3 {
  return frame === "opencv" ? [x, -y, -z] : [x, y, z];
}
