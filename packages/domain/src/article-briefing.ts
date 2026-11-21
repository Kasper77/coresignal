export const MAX_BRIEFING_DURATION_SECONDS = 30;
export const BRIEFING_TTL_DAYS = 60;
export interface BriefingScene {
  start: number;
  duration: number;
  kicker: string;
  headline: string;
  detail: string;
  visual: 'nodes' | 'flow' | 'comparison' | 'metric';
  labels: string[];
  accent: 'blue' | 'mint' | 'amber';
}
export interface ArticleBriefingStoryboard {
  version: 1;
  durationSeconds: number;
  title: string;
  scenes: BriefingScene[];
}
export type ArticleBriefingStatus =
  'pending' | 'rendering' | 'ready' | 'failed' | 'expired';
