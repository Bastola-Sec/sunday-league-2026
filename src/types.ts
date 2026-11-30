export interface PlayerMatchStat {
  matchId: string;
  goals: number;
  assists: number;
  isMotm: boolean;
  played: boolean;
}

export interface Player {
  id: string;
  name: string;
  number: number;
  position: 'GK' | 'DEF' | 'MID' | 'FWD';
  goals: number;
  assists: number;
  motmAwards?: number;
  yellowCards: number;
  redCards: number;
  isCaptain?: boolean;
  imageUrl?: string;
  videoUrl?: string;
  matchesPlayed?: number;
  bio?: string;
  signatureTrait?: string;
  hypeVotes?: number;
  overallRating?: number;
  preferredFoot?: string;
  lastMatchesStats?: (PlayerMatchStat | number)[];
  pace?: number;
  shooting?: number;
  passing?: number;
  dribbling?: number;
  defending?: number;
  physical?: number;
  careerGoals?: number;
  careerAssists?: number;
  careerMatches?: number;
  careerYellowCards?: number;
  careerRedCards?: number;
  careerMotmAwards?: number;
  trophies?: Trophy[];
  teamId?: string;
}

export interface BoardMember {
  id: string;
  name: string;
  designation: string;
}

export interface AdminUser {
  teamId: string | 'all';
  adminName: string;
  email?: string;
  role: 'team_admin' | 'league_commish';
  teamName?: string;
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
  motto: string;
  colorPrimary: string;
  colorSecondary: string;
  textColor: string;
  logoUrl?: string;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  allTimePlayed?: number;
  allTimeWins?: number;
  allTimeDraws?: number;
  allTimeLosses?: number;
  allTimeGoalsFor?: number;
  allTimeGoalsAgainst?: number;
  allTimeGoalDifference?: number;
  allTimeWinPercentage?: number;
  form: ('W' | 'D' | 'L')[];
  topScorer: string;
  squadCount: number;
  roster: Player[];
  adminName: string;
  adminCode?: string;
  adminEmail?: string;
  homeStadium?: string;
  manager?: string;
  founded?: string;
  stadiumCapacity?: string;
  nickname?: string;
  headCoach?: string;
  bio?: string;
  clubCulture?: string;
  achievements?: string[];
  boardMembers?: BoardMember[];
  isSpecialEventTeam?: boolean;
  trophies?: Trophy[];
}

export interface Trophy {
  id: string;
  title: string;
  seasonOrEvent: string;
  year: string | number;
  type: 'league_champion' | 'league_cup' | 'super_cup' | 'golden_boot' | 'playmaker' | 'fair_play' | 'captain' | 'special_event';
  icon?: string;
  dateAwarded?: string;
}

export interface MatchEvent {
  id: string;
  minute: number;
  second?: number;
  type: 'goal' | 'own_goal' | 'yellow_card' | 'red_card' | 'sub' | 'shot_on_target' | 'foul' | 'corner' | 'kickoff' | 'halftime' | 'fulltime' | 'added_time';
  teamId: string;
  player: string;
  description: string;
  period?: '1st_half' | 'halftime' | '2nd_half' | 'fulltime';
  timestamp?: string;
  assistPlayer?: string;
  subInPlayer?: string;
  subOutPlayer?: string;
}

export interface Match {
  id: string;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  minute: number;
  matchSeconds?: number;
  isLive: boolean;
  isFinished: boolean;
  startTime: string;
  venue: string;
  possessionHome: number; // e.g. 52
  possessionAway: number; // e.g. 48
  shotsHome: number;
  shotsAway: number;
  shotsOnTargetHome: number;
  shotsOnTargetAway: number;
  foulsHome: number;
  foulsAway: number;
  events: MatchEvent[];
  weekNumber?: number;
  matchType?: string;
  status?: 'scheduled' | '1st_half' | 'halftime' | '2nd_half' | 'ended';
  halfDurationMinutes?: number; // e.g. 20, 25, 30, 45
  addedTime1stHalf?: number;
  addedTime2ndHalf?: number;
  kickoffTime?: string;
  kickoffTime2nd?: string;
  currentPeriod?: '1st_half' | 'halftime' | '2nd_half' | 'fulltime';
  homeStartingPlayerIds?: string[];
  homeSubstitutePlayerIds?: string[];
  awayStartingPlayerIds?: string[];
  awaySubstitutePlayerIds?: string[];
  homeFormation?: string;
  awayFormation?: string;
  homeCustomPositions?: { [key: number]: { top: string; left: string } };
  awayCustomPositions?: { [key: number]: { top: string; left: string } };
  matchFormat?: '7v7' | '8v8' | '11v11';
  seasonNumber?: number;
  tournamentId?: string;
  eventId?: string;
  homeLineupSubmitted?: boolean;
  awayLineupSubmitted?: boolean;
  motmPlayerName?: string;
  motmPlayerId?: string;
  homePenalties?: number;
  awayPenalties?: number;
  tournamentName?: string;
}

export interface SpecialTournament {
  id: string;
  name: string;
  teams: Team[];
  matchFormat: '7v7' | '8v8' | '11v11';
  halfDurationMinutes: number;
  tournamentType: 'league_only' | 'league_and_playoffs';
  leagueRounds: number; // 1, 2, 3
  playoffFormat?: 'top_2_final' | 'top_4_knockout' | 'super_cup';
  tournamentName?: string;
  isSpecialEvent?: boolean;
  hasSuperCup?: boolean;
  createdAt?: string | number;
  isCompleted?: boolean;
}

export interface HeroMediaItem {
  url: string;
  type: 'video' | 'image';
}

export interface ChampionData {
  teamId: string;
  teamName: string;
  seasonTitle: string;
  timestamp: number;
}

export interface AppConfig {
  heroMediaUrl?: string; // Legacy
  heroMediaType?: 'video' | 'image'; // Legacy
  heroMedia?: HeroMediaItem[];
  seasonChampion?: ChampionData | null;
}

export interface PushNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  teamId?: string;
  type: 'goal' | 'card' | 'match' | 'system';
}

export type AppScrollState = 1 | 2 | 3 | 4 | 5;
