// Shorts registry: one world (senja) in three shots. `start` is the shot's start in the voice (s),
// used for word-by-word captions.
import type { World, WAssets } from "../kit/worldsKit";
import { SENJA_MODELS, SENJA_TEX, SENJA_SHOTS, makeSenja } from "./senja";
import { MINI_MODELS, MINI_TEX, makeMini } from "./mini";

export type WorldSpec = { models: string[]; tex: string[]; make: (a: WAssets) => World; frames: number; start?: number };

export const WORLDS = {
  "senja-s1": { models: SENJA_MODELS, tex: SENJA_TEX, make: (a: WAssets) => makeSenja(a, 1), frames: SENJA_SHOTS[0].frames, start: SENJA_SHOTS[0].start },
  "senja-s2": { models: SENJA_MODELS, tex: SENJA_TEX, make: (a: WAssets) => makeSenja(a, 2), frames: SENJA_SHOTS[1].frames, start: SENJA_SHOTS[1].start },
  "senja-s3": { models: SENJA_MODELS, tex: SENJA_TEX, make: (a: WAssets) => makeSenja(a, 3), frames: SENJA_SHOTS[2].frames, start: SENJA_SHOTS[2].start },
  mini: { models: MINI_MODELS, tex: MINI_TEX, make: makeMini, frames: 75 },
} satisfies Record<string, WorldSpec>;

export type WorldId = keyof typeof WORLDS;
