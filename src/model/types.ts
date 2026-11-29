// The data model, field for field from docs/spec.md section 4. This is the one definition:
// other modules import or re-export these types and do not declare their own copies.
// All lengths are metres in the scene's metric frame (y up) once scale is confirmed. All angles are degrees.

/** Axes a splat or collider file is stored in. Marble writes OpenCV axes; Atlas writes y up (three.js), from its docs. */
export type ImportFrame = "opencv" | "y-up";
export const IMPORT_FRAMES: readonly ImportFrame[] = ["opencv", "y-up"];
/** The tool that made a set. */
export type MadeWith = "marble" | "atlas" | "other";
export const MADE_WITH: readonly MadeWith[] = ["marble", "atlas", "other"];
/** What a scale mark landed on: the collider mesh, or the splats when there is no collider. */
export type PickedOn = "collider" | "splat";
export const PICKED_ON: readonly PickedOn[] = ["collider", "splat"];

export type Scene = {
  /** "scene-<short hash>" */
  id: string;
  name: string;
  sourceKind: "text" | "photo" | "still" | "video" | "other";
  /** The prompt or a description of the photo; no client material. */
  sourceNote: string;
  /** Only when generated through the API. */
  marbleWorldId: string | null;
  file: { name: string; bytes: number; sha256: string; format: "spz" | "ply" };
  colliderFile: { name: string; bytes: number; sha256: string } | null;
  /** Axes of the file. "opencv" (y down, z forward) is turned 180 degrees about x on load; "y-up" is loaded as is. */
  importFrame: ImportFrame;
  /** The tool that made the set. Absent on records saved before phase 6, which read as "marble". */
  madeWith?: MadeWith;
  scale: {
    source: "marble" | "manual" | "none";
    /** Multiplier from raw units to metres; 1 when source is "none". */
    metricScaleFactor: number;
    /** Subtract from y after scaling so the floor is y = 0. */
    groundPlaneOffsetM: number;
    /** `pickedOn` absent means the collider, the only surface marks could land on before phase 6. */
    reference: { label: string; knownLengthM: number; measuredRaw: number; pickedOn?: PickedOn } | null;
    /** ISO time the user accepted the scale. */
    confirmedAt: string | null;
  };
  /** Direction treated as heading 0. */
  frontHeadingDeg: number;
  lightNote: string;
  markers: Marker[];
  /** The line of action, set from two stand-ins. x and z in metres. Absent or null when not set. */
  actionAxis?: { label: string; aM: [number, number]; bM: [number, number] } | null;
  createdAt: string;
};

export type Marker = { id: string; label: string; positionM: [number, number, number] };

export type Sensor = { id: string; label: string; widthMm: number; heightMm: number };

export type StandIn = {
  id: string;
  /** "Anna", "Cop 1" */
  label: string;
  /** Default 1.75. */
  heightM: number;
  /** Default 0.23, an assumption shown in the UI. */
  headHeightM: number;
  positionM: [number, number, number];
  headingDeg: number;
};

export type Move = {
  kind: "static" | "push-in" | "pull-out" | "pan" | "tilt" | "track" | "handheld";
  /** Null for static. */
  durationS: number | null;
  ease: "linear" | "ease-in-out" | null;
  /** Null for static. */
  endPose: CameraPose | null;
};

export type CameraPose = {
  positionM: [number, number, number];
  /** Clockwise from above, 0 = scene front. */
  headingDeg: number;
  /** Positive looks up. */
  pitchDeg: number;
  rollDeg: number;
};

export type Shot = {
  /** "shot-001" */
  id: string;
  number: number;
  sceneId: string;
  name: string;
  job: string;
  action: string;
  sizeLabel: "ECU" | "CU" | "MCU" | "MS" | "MWS" | "WS" | "EWS" | null;
  lens: {
    focalLengthMm: number;
    sensor: Sensor;
    /** Width / height, at least 1 in v1. */
    aspect: number;
    /** Derived, stored for readers of the JSON. */
    hfovDeg: number;
    vfovDeg: number;
  };
  pose: CameraPose;
  /** Derived from pose and ground offset. */
  heightAboveGroundM: number;
  /** False means heights and distances are in model units. */
  scaleConfirmed: boolean;
  move: Move;
  standIns: StandIn[];
  frame: { file: string; widthPx: number; heightPx: number };
  /** The frame grabbed at the end pose of a move, same size as `frame`. Missing or null: no end frame. */
  endFrame?: { file: string; widthPx: number; heightPx: number } | null;
  /** Name only, never the pixels. */
  referencePhoto: { file: string; role: string } | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

export type ScaleSource = Scene["scale"]["source"];
export type SceneScale = Scene["scale"];
export type ScaleReference = NonNullable<SceneScale["reference"]>;
export type SizeLabel = NonNullable<Shot["sizeLabel"]>;

export const SIZE_LABELS: readonly SizeLabel[] = ["ECU", "CU", "MCU", "MS", "MWS", "WS", "EWS"];
export const SCALE_SOURCES: readonly ScaleSource[] = ["marble", "manual", "none"];

/** The tool of a scene; records saved before phase 6 have none and were Marble sets. */
export function madeWithOf(scene: Pick<Scene, "madeWith">): MadeWith {
  return scene.madeWith ?? "marble";
}
export const SOURCE_KINDS: readonly Scene["sourceKind"][] = ["text", "photo", "still", "video", "other"];
export const MOVE_KINDS: readonly Move["kind"][] = ["static", "push-in", "pull-out", "pan", "tilt", "track", "handheld"];
export const EASES: readonly NonNullable<Move["ease"]>[] = ["linear", "ease-in-out"];
