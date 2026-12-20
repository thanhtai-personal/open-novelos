export type AdminActor = { id: string };

export type StoryListRow = {
  id: string;
};

export type SyndicationRow = {
  chapter_id?: string;
  id: string;
  platform?: string;
  planned_at?: string | null;
  published_at?: string | null;
  status?: string;
  version?: number;
};

export type SyndicationProgressRow = {
  actor_id: string | null;
  created_at: string;
  id: string;
  last_published_at: string | null;
  last_published_chapter: number;
  note: string | null;
  platform: string;
  status: string;
  story_id: string;
  updated_at: string;
};

export type ChapterScheduleRow = {
  chapter_number: number;
  id: string;
};

export type NewSyndicationScheduleRow = {
  actor_id: string;
  chapter_id: string;
  note: string;
  planned_at: string;
  platform: string;
  status: string;
  updated_at: string;
  version: number;
};

type SyndicationPlatformPlan = {
  label: string;
  lag: number;
  platform: string;
  time: string;
};

export const VIETNAM_UTC_OFFSET_HOURS = 7;

export const SYNDICATION_PLATFORM_PLANS: SyndicationPlatformPlan[] = [
  { platform: 'OWN_MEMBER', label: 'Web thành viên', lag: 0, time: '06:45' },
  { platform: 'PATREON', label: 'Patreon', lag: 0, time: '06:45' },
  { platform: 'METRUYEN', label: 'Mê Truyện', lag: 2, time: '07:15' },
  { platform: 'OWN_FREE', label: 'Web public', lag: 5, time: '19:30' },
  { platform: 'QUARTERFULL', label: 'QuarterFull', lag: 7, time: '20:00' },
  { platform: 'TACGIAVIET', label: 'Tác Giả Việt', lag: 10, time: '20:20' },
  { platform: 'YOUTUBE_AUDIO', label: 'YouTube audio', lag: 7, time: '21:00' },
  {
    platform: 'FACEBOOK_AUDIO',
    label: 'Facebook audio/video',
    lag: 10,
    time: '21:20',
  },
  { platform: 'SPOTIFY_AUDIO', label: 'Spotify/RSS', lag: 12, time: '22:00' },
];
