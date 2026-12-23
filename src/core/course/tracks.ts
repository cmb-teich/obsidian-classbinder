import type { Course } from "../schemas/courses.js";
import type { RoundingRule } from "../schemas/profile.js";

export interface TrackTemplate {
  profileId: string;
  gradeKeyId: string;
  isWrittenWorkRequired: boolean;
  /** Only where the track differs from the defaults (Q1/Q2: points, Klausuren). */
  writtenName?: string;
  rounding?: RoundingRule;
}

/** Category whose duty to be graded depends on the track. */
export const WRITTEN_CATEGORY_ID = "written";

/** Grade key and rules per track (Anlage of APO-BK); D-Q: points 15 to 0. */
export const TRACKS: Partial<Record<Course["track"], TrackTemplate>> = {
  A: { profileId: "track-a", gradeKeyId: "anlage-a", isWrittenWorkRequired: true },
  "A-AV": { profileId: "av", gradeKeyId: "anlage-b-c", isWrittenWorkRequired: false },
  B: { profileId: "track-b", gradeKeyId: "anlage-b-c", isWrittenWorkRequired: true },
  C: { profileId: "track-c", gradeKeyId: "anlage-b-c", isWrittenWorkRequired: true },
  "D-EF": { profileId: "track-d-ef", gradeKeyId: "anlage-b-c", isWrittenWorkRequired: true },
  // x.5 points go to the better point.
  "D-Q": { profileId: "track-d-q", gradeKeyId: "anlage-d-q", isWrittenWorkRequired: true, writtenName: "Klausuren", rounding: "halfToBetter" },
};
