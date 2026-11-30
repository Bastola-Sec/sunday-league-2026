import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, Trophy, Info, Flame, Award, Star, Zap, Swords, ArrowRight, Sparkles, Clock, Lock } from 'lucide-react';
import { Team, Player, Match, SpecialTournament } from '../types';
import { TeamLogo } from './TeamLogos';
import { TiltCard } from './TiltCard';
import { CreateSpecialTournamentModal } from './CreateSpecialTournamentModal';
import { computeStandingsAndFinalsMatch } from '../utils/leagueEngine';
import { INITIAL_TEAMS } from '../data/mockData';

export const BootIcon: React.FC<{ className?: string }> = ({ className = "w-3.5 h-3.5" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M3 14l2-4 4-1 4.5-3.5a2 2 0 0 1 2.5 0l2 1.5a2 2 0 0 1 .5 2.5L16 14H3z" fill="currentColor" fillOpacity="0.25" />
    <path d="M3 15h14.5a2.5 2.5 0 0 0 2.5-2.5" />
    <path d="M5 16v2.5M9 16v2.5M13 16v2.5M17 15v2" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M9 10l2 2M11 9l2 2" strokeWidth="1.5" />
  </svg>
);

export const SoccerBallIcon: React.FC<{ className?: string }> = ({ className = "w-3.5 h-3.5" }) => (
  <span className={`inline-block leading-none text-center ${className}`}>⚽</span>
);

interface State3StandingsProps {
  teams: Team[];
  matches?: Match[];
  specialTournaments?: SpecialTournament[];
  activeSeasonId?: string;
  onSelectSeasonId?: (seasonId: string) => void;
  onNext: () => void;
  onSelectTeam: (team: Team) => void;
  onSelectPlayer?: (player: Player, team: Team) => void;
  onOpenMatchModal?: (match: Match) => void;
  onDeleteSpecialTournament?: (tournamentId: string) => void;
  onCreateSpecialTournament?: (tournament: SpecialTournament, generatedMatches: Match[]) => void;
}

export const State3Standings: React.FC<State3StandingsProps> = ({
  teams,
  matches = [],
  specialTournaments = [],
  activeSeasonId,
  onSelectSeasonId,
  onNext,
  onSelectTeam,
  onSelectPlayer,
  onOpenMatchModal,
  onDeleteSpecialTournament,
  onCreateSpecialTournament,
}) => {
  const [editingSpecialTournament, setEditingSpecialTournament] = useState<SpecialTournament | null>(null);
  // Main Phase Switcher: LEAGUE PHASE vs CUP PHASE
  const [currentPhase, setCurrentPhase] = useState<'league' | 'cup'>('league');

  // Season & Special Tournament Options
  const availableSeasons = Array.from(
    new Set(matches.map((m) => m.seasonNumber || 1))
  ).sort((a, b) => b - a);
  if (availableSeasons.length === 0) availableSeasons.push(1);

  // Combine explicit Firestore specialTournaments with any implied Special Tournaments extracted from matches
  const impliedTourneysFromMatches: SpecialTournament[] = [];
  const specialMatches = matches.filter(
    (m) => m.matchType === 'Special Event' || m.matchType === 'Exhibition' || !!m.tournamentId
  );

  if (specialMatches.length > 0) {
    const groupedByTourney = new Map<string, Match[]>();
    specialMatches.forEach((m) => {
      let tId = m.tournamentId;
      if (!tId) {
        const venueMatch = m.venue?.match(/\(([^)]+)\)/);
        const nameFromVenue = venueMatch ? venueMatch[1] : 'Special Event Tournament';
        tId = `implied-${nameFromVenue.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
      }
      if (!groupedByTourney.has(tId)) {
        groupedByTourney.set(tId, []);
      }
      groupedByTourney.get(tId)!.push(m);
    });

    groupedByTourney.forEach((mList, tId) => {
      if (!specialTournaments.some((st) => st.id === tId)) {
        const sampleMatch = mList[0];
        const venueMatch = sampleMatch.venue?.match(/\(([^)]+)\)/);
        const tName = venueMatch ? venueMatch[1] : 'Special Event Tournament';

        const teamIds = Array.from(new Set(mList.flatMap((m) => [m.homeTeamId, m.awayTeamId])));
        const tourneyTeams: Team[] = teamIds.map((id, idx) => {
          const found = teams.find((t) => t.id === id);
          if (found) return found;

          let name = id;
          if (id.startsWith('spec-team-')) {
            const num = id.replace('spec-team-', '');
            const letter = String.fromCharCode(64 + (parseInt(num, 10) || 1));
            name = `Team ${letter}`;
          }
          return {
            id,
            name,
            shortName: name.substring(0, 4).toUpperCase(),
            colorPrimary: '#4C787E',
            colorSecondary: '#3498DB',
            textColor: '#FFFFFF',
            rank: idx + 1,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            goalDifference: 0,
            points: 0,
            form: [],
            topScorer: 'N/A',
            squadCount: 10,
            adminName: 'Tournament Admin',
            roster: [],
          };
        });

        impliedTourneysFromMatches.push({
          id: tId,
          name: tName,
          teams: tourneyTeams,
          matchFormat: sampleMatch.matchFormat || '8v8',
          halfDurationMinutes: sampleMatch.halfDurationMinutes || 20,
          tournamentType: 'league_and_playoffs',
          leagueRounds: 1,
          createdAt: new Date().toISOString(),
        });
      }
    });
  }

  const combinedSpecialTournaments = [...specialTournaments, ...impliedTourneysFromMatches];

  interface SeasonOption {
    id: string;
    label: string;
    isSpecial: boolean;
    seasonNum?: number;
    tournament?: SpecialTournament;
  }

  const seasonOptions: SeasonOption[] = [];
  availableSeasons.forEach((sNum) => {
    seasonOptions.push({
      id: `season-${sNum}`,
      label: `SEASON ${sNum}`,
      isSpecial: false,
      seasonNum: sNum,
    });
  });

  combinedSpecialTournaments.forEach((st) => {
    seasonOptions.push({
      id: st.id,
      label: `⭐ ${st.name}`,
      isSpecial: true,
      tournament: st,
    });
  });

  // Auto-detect default selected season/tournament:
  // Rule: Default view is always the one with upcoming fixtures; if both regular season and special event have upcoming fixtures, Special Event is default.
  const defaultSeasonId = React.useMemo(() => {
    const ongoingSpecialTourney = combinedSpecialTournaments.find((st) => {
      if (st.isCompleted) return false;
      const tourneyMatches = (matches || []).filter(
        (m) => m.tournamentId === st.id || (m.matchType === 'Special Event' && (m.venue?.toLowerCase().includes(st.name.toLowerCase()) || st.name.toLowerCase().includes(m.venue?.toLowerCase() || '')))
      );
      if (tourneyMatches.length === 0) return true; // Newly created event with no matches played yet
      return tourneyMatches.some((m) => !m.isFinished && m.status !== 'ended');
    });

    if (ongoingSpecialTourney) {
      return ongoingSpecialTourney.id;
    }

    const impliedSpecialMatch = (matches || []).find(
      (m) => (m.matchType === 'Special Event' || m.matchType === 'Exhibition' || !!m.tournamentId) && !m.isFinished && m.status !== 'ended'
    );
    if (impliedSpecialMatch) {
      if (impliedSpecialMatch.tournamentId) return impliedSpecialMatch.tournamentId;
      const venueMatch = impliedSpecialMatch.venue?.match(/\(([^)]+)\)/);
      const nameFromVenue = venueMatch ? venueMatch[1] : 'Special Event Tournament';
      return `implied-${nameFromVenue.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
    }

    const regularMatchesWithUpcoming = (matches || []).filter(
      (m) => !m.tournamentId && m.matchType !== 'Special Event' && !m.isFinished && m.status !== 'ended'
    );
    if (regularMatchesWithUpcoming.length > 0) {
      const sNum = regularMatchesWithUpcoming[0].seasonNumber || 1;
      return `season-${sNum}`;
    }

    return seasonOptions.find((opt) => !opt.isSpecial)?.id || seasonOptions[0]?.id || 'season-1';
  }, [combinedSpecialTournaments, matches, seasonOptions]);

  const selectedSeasonId = activeSeasonId || defaultSeasonId;

  const handleSeasonChange = (newSeasonId: string) => {
    if (onSelectSeasonId) onSelectSeasonId(newSeasonId);
  };

  const activeSeasonOption = seasonOptions.find((opt) => opt.id === selectedSeasonId) || seasonOptions[0];
  const isSpecialEventActive = activeSeasonOption?.isSpecial || false;
  const activeSpecialTournament = activeSeasonOption?.tournament;
  const activeSeasonNum = activeSeasonOption?.seasonNum || 1;
  const hasLeagueCup = isSpecialEventActive || activeSeasonNum === 1;
  const showSuperCup = !isSpecialEventActive || Boolean(activeSpecialTournament?.hasSuperCup);

  // Sub-tabs for League Phase (6 categories + Honours)
  const [activeTab, setActiveTab] = useState<'standings' | 'scorers' | 'assists' | 'motm' | 'yellows' | 'reds' | 'honours'>('standings');

  // Sub-tabs for Cup Phase
  const [cupTab, setCupTab] = useState<'league_cup' | 'super_cup'>(hasLeagueCup ? 'league_cup' : 'super_cup');

  React.useEffect(() => {
    if (!hasLeagueCup) {
      setCupTab('super_cup');
    } else if (!showSuperCup && cupTab === 'super_cup') {
      setCupTab('league_cup');
    }
  }, [hasLeagueCup, showSuperCup, cupTab]);

  // Filter matches strictly by selected season or special tournament
  const seasonMatches = matches.filter((m) => {
    if (activeSeasonOption?.isSpecial && activeSeasonOption.tournament) {
      return m.tournamentId === activeSeasonOption.tournament.id || m.matchType === 'Special Event';
    }
    const targetSeasonNum = activeSeasonOption?.seasonNum || 1;
    return (m.seasonNumber ?? 1) === targetSeasonNum && !m.tournamentId;
  });

  // Base teams array for standings calculation
  const regularLeagueTeams = teams.filter((t) => {
    // Core initial teams are ALWAYS main league teams
    if (t.id === 'jhyap-warriors' || t.id === 'momo-strikers' || t.id === 'no-stamina-hustlers' || t.id === 'no-stamina') {
      return true;
    }

    // Teams with regular matches are main league teams
    const hasRegularMatches = matches.some(
      (m) => (m.homeTeamId === t.id || m.awayTeamId === t.id) && !m.tournamentId && m.matchType !== 'Special Event'
    );
    if (hasRegularMatches) return true;

    // Filter out teams explicitly marked as special event teams or temporary team-a/b/c
    if (t.isSpecialEventTeam || t.id.startsWith('spec-team-') || t.id.startsWith('team-a') || t.id.startsWith('team-b') || t.id.startsWith('team-c') || t.id.startsWith('team-d')) {
      return false;
    }

    return true;
  });

  const baseTeams = regularLeagueTeams.length > 0 ? regularLeagueTeams : INITIAL_TEAMS;

  const targetTeams = isSpecialEventActive && activeSpecialTournament?.teams && activeSpecialTournament.teams.length > 0
    ? activeSpecialTournament.teams
    : baseTeams;

  // Compute season-isolated standings and player telemetry for selected season/tournament
  const { updatedTeams: seasonTeams } = computeStandingsAndFinalsMatch(
    targetTeams,
    seasonMatches,
    matches
  );

  const displayTeams = seasonTeams.length > 0 ? seasonTeams : targetTeams;

  // Sort teams by points, then goal difference for selected season
  const sortedTeams = [...displayTeams].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return b.goalDifference - a.goalDifference;
  });

  const regularMatches = seasonMatches.filter((m) => {
    const isKnockoutMatch =
      m.matchType === 'League Cup' ||
      m.matchType === 'Super Cup Qualifier' ||
      m.matchType === 'Super Cup Final' ||
      m.matchType === 'Super Sunday Cup Qualifier' ||
      m.matchType === 'Super Sunday Cup Final' ||
      m.matchType === 'Finals' ||
      m.matchType === 'Grand Final' ||
      m.matchType === 'Knockout' ||
      m.matchType === 'Playoff' ||
      m.id === 'FIX-007' ||
      m.id === 'FIX-008' ||
      m.id === 'FIX-009' ||
      m.id.endsWith('-FINAL') ||
      m.id.endsWith('-SEMI1') ||
      m.id.endsWith('-SEMI2');
    return !isKnockoutMatch;
  });

  const isLeagueComplete =
    regularMatches.length > 0
      ? regularMatches.every((m) => m.isFinished === true || m.status === 'ended')
      : false;

  const rank1Team = sortedTeams[0] || displayTeams[0];
  const rank2Team = sortedTeams[1] || displayTeams[1] || displayTeams[0];
  const rank3Team = sortedTeams[2] || displayTeams[2] || displayTeams[0];

  const displayLeagueTopperName = isLeagueComplete ? (rank1Team?.name || '1st Place') : '1st Place (TBD)';
  const displayRunnerUpName = isLeagueComplete ? (rank2Team?.name || '2nd Place') : '2nd Place (TBD)';
  const display3rdPlaceName = isLeagueComplete ? (rank3Team?.name || '3rd Place') : '3rd Place (TBD)';

  // Cup matches lookup strictly for selected season
  const leagueCupMatch = hasLeagueCup
    ? seasonMatches.find(
        (m) => m.matchType === 'League Cup' || m.matchType === 'Finals' || m.id === 'FIX-007'
      )
    : undefined;
  const superCupQualifier = seasonMatches.find(
    (m) =>
      m.matchType === 'Super Sunday Cup Qualifier' ||
      m.matchType === 'Super Cup Qualifier' ||
      m.id === `FIX-S${activeSeasonNum}-014` ||
      m.id === 'FIX-SC-QUAL' ||
      m.id === 'FIX-008'
  );
  const superCupFinal = seasonMatches.find(
    (m) =>
      m.matchType === 'Super Sunday Cup Final' ||
      m.matchType === 'Super Cup Final' ||
      m.id === `FIX-S${activeSeasonNum}-015` ||
      m.id === 'FIX-SC-FINAL' ||
      m.id === 'FIX-009'
  );

  // Aggregate all players across season team rosters for leaderboards
  const allPlayers = displayTeams.flatMap((team) =>
    (team.roster || []).map((player) => ({
      ...player,
      team,
    }))
  );

  // Leaderboard 1: Top Goalscorers (Golden Boot) - > 0 goals only
  const topScorers = [...allPlayers]
    .filter((p) => (p.goals || 0) > 0)
    .sort((a, b) => (b.goals || 0) - (a.goals || 0))
    .slice(0, 10);

  // Leaderboard 2: Top Assist Providers (Playmakers) - > 0 assists only
  const topAssists = [...allPlayers]
    .filter((p) => (p.assists || 0) > 0)
    .sort((a, b) => (b.assists || 0) - (a.assists || 0))
    .slice(0, 10);

  // Leaderboard 3: Most Player of the Match Awards (MOTM) - > 0 MOTMs only
  const topMotm = [...allPlayers]
    .filter((p) => (p.motmAwards || 0) > 0)
    .sort((a, b) => (b.motmAwards || 0) - (a.motmAwards || 0))
    .slice(0, 10);

  // Leaderboard 4: Yellow Cards Leaders - > 0 yellow cards
  const topYellows = [...allPlayers]
    .filter((p) => (p.yellowCards || 0) > 0)
    .sort((a, b) => (b.yellowCards || 0) - (a.yellowCards || 0))
    .slice(0, 10);

  // Leaderboard 5: Red Cards Leaders - > 0 red cards
  const topReds = [...allPlayers]
    .filter((p) => (p.redCards || 0) > 0)
    .sort((a, b) => (b.redCards || 0) - (a.redCards || 0))
    .slice(0, 10);

  // --- SEASON HONOURS & HIGHLIGHTS COMPUTATIONS ---
  // 1. League Winner
  const leagueWinner = isLeagueComplete ? rank1Team : null;

  // 2. League Cup Winner
  let leagueCupWinner: Team | null = null;
  if (leagueCupMatch && (leagueCupMatch.isFinished || leagueCupMatch.status === 'ended')) {
    if (leagueCupMatch.homeScore > leagueCupMatch.awayScore) {
      leagueCupWinner = displayTeams.find((t) => t.id === leagueCupMatch.homeTeamId) || null;
    } else if (leagueCupMatch.awayScore > leagueCupMatch.homeScore) {
      leagueCupWinner = displayTeams.find((t) => t.id === leagueCupMatch.awayTeamId) || null;
    }
  }

  // 3. Super Sunday Cup Winner
  let superCupWinner: Team | null = null;
  if (isLeagueComplete && superCupFinal && (superCupFinal.isFinished || superCupFinal.status === 'ended')) {
    if (superCupFinal.homeScore > superCupFinal.awayScore) {
      superCupWinner = displayTeams.find((t) => t.id === superCupFinal.homeTeamId) || rank1Team || null;
    } else if (superCupFinal.awayScore > superCupFinal.homeScore) {
      superCupWinner = displayTeams.find((t) => t.id === superCupFinal.awayTeamId) || null;
    } else if ((superCupFinal.homePenalties ?? 0) > (superCupFinal.awayPenalties ?? 0)) {
      superCupWinner = displayTeams.find((t) => t.id === superCupFinal.homeTeamId) || rank1Team || null;
    } else if ((superCupFinal.awayPenalties ?? 0) > (superCupFinal.homePenalties ?? 0)) {
      superCupWinner = displayTeams.find((t) => t.id === superCupFinal.awayTeamId) || null;
    }
  }

  // 4. Top Goalscorer (Golden Boot)
  const topGoalscorerWinner = topScorers.length > 0 ? topScorers[0] : null;

  // 5. Top Playmaker (Assist Award)
  const topPlaymakerWinner = topAssists.length > 0 ? topAssists[0] : null;

  // 6. Fair Play Award (Lowest Penalty Cards: Yellow=1, Red=3)
  const teamDisciplineList = displayTeams
    .map((team) => {
      const roster = team.roster || [];
      const yellowCount = roster.reduce((sum, p) => sum + (p.yellowCards || 0), 0);
      const redCount = roster.reduce((sum, p) => sum + (p.redCards || 0), 0);
      const penaltyPoints = yellowCount * 1 + redCount * 3;
      return {
        team,
        yellowCount,
        redCount,
        penaltyPoints,
      };
    })
    .sort((a, b) => a.penaltyPoints - b.penaltyPoints);

  const fairPlayWinner = teamDisciplineList.length > 0 ? teamDisciplineList[0] : null;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 sm:px-6 py-6 sm:py-8 relative z-10 select-none">
      {/* Top Title Tag */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        whileInView={{ opacity: 1, y: 0 }}
        className="mt-1 flex items-center gap-2.5 px-4 py-1.5 rounded-full border border-[#B7CEEC]/40 bg-[#05080c]/85 backdrop-blur-xl text-xs font-bold text-[#B7CEEC] shadow-xl"
      >
        <Trophy className="w-4 h-4 text-[#B7CEEC]" />
        <span className="f1-header text-[11px] tracking-[0.2em]">OFFICIAL LEADERBOARDS</span>
      </motion.div>

      {/* Main Standings & Leaderboards Glass Card */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8 }}
        className="w-full max-w-lg p-4 sm:p-6 rounded-3xl border border-[#B7CEEC]/30 bg-[#05080c]/90 backdrop-blur-2xl text-white shadow-2xl my-1 space-y-4"
      >
        {/* Module Header with Phase Switcher & Season Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#B7CEEC]/20">
          <div>
            <h2 className="text-lg sm:text-2xl font-black f1-header tracking-[0.15em] uppercase text-white">
              {currentPhase === 'league' ? 'SUNDAY LEAGUE' : (!hasLeagueCup ? 'SUPER SUNDAY CUP' : 'SUNDAY CUPS')}
            </h2>
            <div className="text-[11px] font-mono text-teal-300 font-bold tracking-widest mt-0.5">
              Est: 2026
            </div>
            <p className="text-xs text-[#B7CEEC]/80 font-medium mt-1">
              {currentPhase === 'league' ? `${displayTeams.length} Teams • Season Leaderboards` : `${displayTeams.length} Teams • Live Season Knockout Path & Finals`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
            {/* Season & Special Tournament Selector Dropdown */}
            {seasonOptions.length >= 1 && (
              <div className="relative">
                <select
                  value={selectedSeasonId}
                  onChange={(e) => handleSeasonChange(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-[#080d14] border border-amber-400/50 text-amber-300 text-[10px] font-mono font-black uppercase tracking-wider appearance-none cursor-pointer pr-7 shadow-md hover:border-amber-400 transition-all max-w-[180px] truncate"
                >
                  {seasonOptions.map((opt) => (
                    <option key={`season-opt-${opt.id}`} value={opt.id} className="bg-[#05080c] text-white font-mono">
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-amber-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            )}

            {/* Phase Toggle Buttons (LEAGUE PHASE vs CUP PHASE) */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#080d14] border border-[#B7CEEC]/30">
              <button
                type="button"
                onClick={() => setCurrentPhase('league')}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black font-mono tracking-wider transition-all cursor-pointer ${
                  currentPhase === 'league'
                    ? 'bg-[#4C787E] text-white shadow-md shadow-[#4C787E]/30'
                    : 'text-[#B7CEEC]/60 hover:text-white hover:bg-white/5'
                }`}
              >
                LEAGUE PHASE
              </button>
              <button
                type="button"
                onClick={() => setCurrentPhase('cup')}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black font-mono tracking-wider transition-all cursor-pointer ${
                  currentPhase === 'cup'
                    ? 'bg-[#4C787E] text-white shadow-md shadow-[#4C787E]/30'
                    : 'text-[#B7CEEC]/60 hover:text-white hover:bg-white/5'
                }`}
              >
                CUP PHASE
              </button>
            </div>
          </div>
        </div>

        {/* SPECIAL EVENT TOURNAMENT BADGE BANNER */}
        {isSpecialEventActive && activeSpecialTournament && (
          <div className="p-3 rounded-2xl bg-gradient-to-r from-amber-500/20 via-[#080d14] to-[#080d14] border border-amber-400/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-lg">
            <div className="flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-400 fill-amber-400 animate-pulse shrink-0" />
              <div>
                <p className="text-xs font-black text-amber-300 uppercase tracking-wider">
                  ⭐ {activeSpecialTournament.name}
                </p>
                <p className="text-[10px] text-gray-300 font-mono">
                  {displayTeams.length} Teams • {activeSpecialTournament.matchFormat} • {activeSpecialTournament.halfDurationMinutes}' Halves
                </p>
              </div>
            </div>
          </div>
        )}

        {/* PHASE 1: LEAGUE PHASE CONTENT */}
        {currentPhase === 'league' && (
          <div className="space-y-4">
            {/* CLEAN 3-BUTTON NAVIGATION BAR: TABLE vs STATS vs HONOURS */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#080d15] border border-white/10 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('standings')}
                className={`py-2 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'standings'
                    ? 'bg-gradient-to-r from-[#4C787E] to-teal-500 text-white shadow-lg border border-teal-300/40'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Trophy className="w-3.5 h-3.5 text-amber-300" />
                <span>Table</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'standings' || activeTab === 'honours') {
                    setActiveTab('scorers');
                  }
                }}
                className={`py-2 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab !== 'standings' && activeTab !== 'honours'
                    ? 'bg-gradient-to-r from-teal-600 to-emerald-500 text-white shadow-lg border border-teal-200'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                <span>Stats</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('honours')}
                className={`py-2 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'honours'
                    ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow-lg border border-amber-200'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Award className="w-3.5 h-3.5 text-amber-950 fill-amber-950" />
                <span>Honours</span>
              </button>
            </div>

            {/* SECONDARY STATS CATEGORY SUB-PILL SELECTOR (Shown ONLY in Stats mode) */}
            {activeTab !== 'standings' && activeTab !== 'honours' && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#080d14] border border-white/10 w-full"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab('scorers')}
                  className={`w-full py-1 px-0.5 rounded-lg font-bold text-[9px] sm:text-[10px] transition-all flex items-center justify-center gap-0.5 cursor-pointer truncate ${
                    activeTab === 'scorers'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 shadow-sm'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <SoccerBallIcon className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="truncate">Goals</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('assists')}
                  className={`w-full py-1 px-0.5 rounded-lg font-bold text-[9px] sm:text-[10px] transition-all flex items-center justify-center gap-0.5 cursor-pointer truncate ${
                    activeTab === 'assists'
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-sm'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <BootIcon className="w-3 h-3 text-cyan-400 shrink-0" />
                  <span className="truncate">Assists</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('motm')}
                  className={`w-full py-1 px-0.5 rounded-lg font-bold text-[9px] sm:text-[10px] transition-all flex items-center justify-center gap-0.5 cursor-pointer truncate ${
                    activeTab === 'motm'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50 shadow-sm'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <Star className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-400 fill-amber-400 shrink-0" />
                  <span className="truncate">MOTM</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('yellows')}
                  className={`w-full py-1 px-0.5 rounded-lg font-bold text-[9px] sm:text-[10px] transition-all flex items-center justify-center gap-0.5 cursor-pointer truncate ${
                    activeTab === 'yellows'
                      ? 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/50 shadow-sm'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <span className="text-[10px] shrink-0">🟨</span>
                  <span className="truncate">Yellows</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('reds')}
                  className={`w-full py-1 px-0.5 rounded-lg font-bold text-[9px] sm:text-[10px] transition-all flex items-center justify-center gap-0.5 cursor-pointer truncate ${
                    activeTab === 'reds'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/50 shadow-sm'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <span className="text-[10px] shrink-0">🟥</span>
                  <span className="truncate">Reds</span>
                </button>
              </motion.div>
            )}

            {/* TAB 1: STANDINGS TABLE */}
            {activeTab === 'standings' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#B7CEEC]/20 text-[#B7CEEC]/70 font-mono">
                      <th className="py-2 px-1 text-center w-8">#</th>
                      <th className="py-2 px-2">CLUB</th>
                      <th className="py-2 px-1 text-center font-bold text-white">MP</th>
                      <th className="py-2 px-1 text-center text-emerald-400 font-bold">W</th>
                      <th className="py-2 px-1 text-center text-amber-400 font-bold">D</th>
                      <th className="py-2 px-1 text-center text-rose-400 font-bold">L</th>
                      <th className="py-2 px-1 text-center font-bold">GD</th>
                      <th className="py-2 px-2 text-right font-black text-[#B7CEEC]">PTS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B7CEEC]/10">
                    {sortedTeams.map((team, idx) => {
                      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉';
                      const isTop2 = idx < 2;

                      return (
                        <tr
                          key={team.id}
                          onClick={() => onSelectTeam(team)}
                          className={`hover:bg-[#080d14] transition-colors cursor-pointer group ${
                            isTop2 ? 'bg-[#080d14]/60' : ''
                          }`}
                        >
                          <td className="py-3 px-1 text-center font-bold text-[#B7CEEC]">
                            <span className="text-sm">{medal}</span>
                          </td>
                          <td className="py-3 px-2">
                            <div className="flex items-center gap-2">
                              <div className="shrink-0">
                                <TeamLogo teamId={team.id} size={28} />
                              </div>
                              <div className="min-w-0">
                                <p className="font-extrabold text-white text-xs leading-tight truncate group-hover:text-[#B7CEEC] transition-colors">
                                  {team.name}
                                </p>
                                <p className="text-[10px] text-[#B7CEEC]/80 font-mono tracking-wider">
                                  {team.shortName}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-1 text-center font-bold font-mono text-white">{team.played}</td>
                          <td className="py-3 px-1 text-center font-bold font-mono text-emerald-400">{team.won}</td>
                          <td className="py-3 px-1 text-center font-bold font-mono text-amber-400">{team.drawn}</td>
                          <td className="py-3 px-1 text-center font-bold font-mono text-rose-400">{team.lost}</td>
                          <td className="py-3 px-1 text-center font-bold font-mono text-gray-300">
                            {team.goalDifference > 0 ? `+${team.goalDifference}` : team.goalDifference}
                          </td>
                          <td className="py-3 px-2 text-right font-black font-mono text-base text-emerald-400">
                            {team.points}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* TAB 2: TOP SCORERS */}
            {activeTab === 'scorers' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#B7CEEC]/70 px-1 border-b border-white/10 pb-1">
                  <span>PLAYER & CLUB</span>
                  <span className="font-bold text-amber-400">GOALS</span>
                </div>
                {topScorers.length === 0 ? (
                  <p className="text-xs text-center text-gray-400 py-6 font-mono">No telemetry goals logged yet</p>
                ) : (
                  topScorers.map((player, idx) => (
                    <motion.div
                      key={player.id}
                      onClick={() => onSelectPlayer?.(player, player.team)}
                      whileHover={{ scale: 1.01, x: 2 }}
                      className="p-2.5 rounded-xl bg-[#080d14] border border-white/5 flex items-center justify-between hover:border-emerald-500/40 transition-all cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono font-black text-amber-400 w-4 text-center">#{idx + 1}</span>
                        <TeamLogo teamId={player.team.id} size={24} />
                        <div>
                          <p className="text-xs font-bold text-white leading-tight">{player.name}</p>
                          <p className="text-[10px] text-[#B7CEEC]/70 font-mono">{player.team.name} • #{player.number}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-black font-mono text-xs">
                        <SoccerBallIcon className="w-3.5 h-3.5" />
                        <span>{player.goals}</span>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            )}

            {/* TAB 3: TOP ASSISTS */}
            {activeTab === 'assists' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#B7CEEC]/70 px-1 border-b border-white/10 pb-1">
                  <span>PLAYMAKER & CLUB</span>
                  <span className="font-bold text-cyan-400">ASSISTS</span>
                </div>
                {topAssists.length === 0 ? (
                  <p className="text-xs text-center text-gray-400 py-6 font-mono">No telemetry assists logged yet</p>
                ) : (
                  topAssists.map((player, idx) => (
                    <motion.div
                      key={player.id}
                      onClick={() => onSelectPlayer?.(player, player.team)}
                      whileHover={{ scale: 1.01, x: 2 }}
                      className="p-2.5 rounded-xl bg-[#080d14] border border-white/5 flex items-center justify-between hover:border-cyan-500/40 transition-all cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono font-black text-cyan-400 w-4 text-center">#{idx + 1}</span>
                        <TeamLogo teamId={player.team.id} size={24} />
                        <div>
                          <p className="text-xs font-bold text-white leading-tight">{player.name}</p>
                          <p className="text-[10px] text-[#B7CEEC]/70 font-mono">{player.team.name} • #{player.number}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 font-black font-mono text-xs">
                        <BootIcon className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{player.assists}</span>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            )}

            {/* TAB 4: MOTM AWARDS */}
            {activeTab === 'motm' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#B7CEEC]/70 px-1 border-b border-white/10 pb-1">
                  <span>STAR PLAYER & CLUB</span>
                  <span className="font-bold text-amber-400">MOTM AWARDS</span>
                </div>
                {topMotm.length === 0 ? (
                  <p className="text-xs text-center text-gray-400 py-6 font-mono">No MOTM awards assigned yet</p>
                ) : (
                  topMotm.map((player, idx) => (
                    <motion.div
                      key={player.id}
                      onClick={() => onSelectPlayer?.(player, player.team)}
                      whileHover={{ scale: 1.01, x: 2 }}
                      className="p-2.5 rounded-xl bg-[#080d14] border border-white/5 flex items-center justify-between hover:border-amber-500/40 transition-all cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono font-black text-amber-400 w-4 text-center">#{idx + 1}</span>
                        <TeamLogo teamId={player.team.id} size={24} />
                        <div>
                          <p className="text-xs font-bold text-white leading-tight">{player.name}</p>
                          <p className="text-[10px] text-[#B7CEEC]/70 font-mono">{player.team.name} • #{player.number}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 font-black font-mono text-xs">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{player.motmAwards || 0}</span>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            )}

            {/* TAB 5: YELLOW CARDS */}
            {activeTab === 'yellows' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#B7CEEC]/70 px-1 border-b border-white/10 pb-1">
                  <span>DISCIPLINE & CLUB</span>
                  <span className="font-bold text-yellow-400">YELLOW CARDS</span>
                </div>
                {topYellows.length === 0 ? (
                  <p className="text-xs text-center text-gray-400 py-6 font-mono">No yellow cards logged in this season</p>
                ) : (
                  topYellows.map((player, idx) => (
                    <motion.div
                      key={player.id}
                      onClick={() => onSelectPlayer?.(player, player.team)}
                      whileHover={{ scale: 1.01, x: 2 }}
                      className="p-2.5 rounded-xl bg-[#080d14] border border-white/5 flex items-center justify-between hover:border-yellow-500/40 transition-all cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono font-black text-yellow-400 w-4 text-center">#{idx + 1}</span>
                        <TeamLogo teamId={player.team.id} size={24} />
                        <div>
                          <p className="text-xs font-bold text-white leading-tight">{player.name}</p>
                          <p className="text-[10px] text-[#B7CEEC]/70 font-mono">{player.team.name} • #{player.number}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 font-black font-mono text-xs">
                        <span>🟨</span>
                        <span>{player.yellowCards || 0}</span>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            )}

            {/* TAB 6: RED CARDS */}
            {activeTab === 'reds' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#B7CEEC]/70 px-1 border-b border-white/10 pb-1">
                  <span>DISCIPLINE & CLUB</span>
                  <span className="font-bold text-rose-400">RED CARDS</span>
                </div>
                {topReds.length === 0 ? (
                  <p className="text-xs text-center text-gray-400 py-6 font-mono">No red cards logged in this season</p>
                ) : (
                  topReds.map((player, idx) => (
                    <motion.div
                      key={player.id}
                      onClick={() => onSelectPlayer?.(player, player.team)}
                      whileHover={{ scale: 1.01, x: 2 }}
                      className="p-2.5 rounded-xl bg-[#080d14] border border-white/5 flex items-center justify-between hover:border-rose-500/40 transition-all cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono font-black text-rose-400 w-4 text-center">#{idx + 1}</span>
                        <TeamLogo teamId={player.team.id} size={24} />
                        <div>
                          <p className="text-xs font-bold text-white leading-tight">{player.name}</p>
                          <p className="text-[10px] text-[#B7CEEC]/70 font-mono">{player.team.name} • #{player.number}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 font-black font-mono text-xs">
                        <span>🟥</span>
                        <span>{player.redCards || 0}</span>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            )}

            {/* TAB 7: SEASON HONOURS & AWARDS SUMMARY */}
            {activeTab === 'honours' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#B7CEEC]/70 px-1 border-b border-white/10 pb-1">
                  <span>{activeSeasonOption?.label || 'SEASON 1'} OFFICIAL HONOURS</span>
                  <span className="font-bold text-amber-300 uppercase">AWARDS & HIGHLIGHTS</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* FOR SPECIAL EVENTS: Display single LEAGUE CHAMPION card representing the League Cup / Knockout Champion */}
                  {isSpecialEventActive ? (
                    <div className="p-3 rounded-2xl bg-[#080d14] border border-amber-500/30 flex items-center justify-between shadow-md sm:col-span-2">
                      <div className="flex items-center gap-3">
                        {leagueCupWinner ? (
                          <TeamLogo teamId={leagueCupWinner.id} size={32} />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-300 text-sm">🏆</div>
                        )}
                        <div>
                          <span className="text-[10px] font-mono text-amber-400 font-extrabold uppercase tracking-wider block">League Champion</span>
                          <p className="text-xs font-black text-white">{leagueCupWinner ? leagueCupWinner.name : 'Playoff Knockout Pending'}</p>
                          <p className="text-[10px] text-[#B7CEEC]/70 font-mono">
                            {leagueCupMatch && (leagueCupMatch.isFinished || leagueCupMatch.status === 'ended') ? `Grand Final Winner: ${leagueCupMatch.homeScore} - ${leagueCupMatch.awayScore}` : `${activeSpecialTournament?.name || 'Special Event'} Official Champions`}
                          </p>
                        </div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase ${leagueCupWinner ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm' : 'bg-white/5 text-gray-400'}`}>
                        {leagueCupWinner ? 'LEAGUE CHAMPION 🏆' : 'TBD'}
                      </span>
                    </div>
                  ) : (
                    /* FOR REGULAR LEAGUE SEASON: Display League Top Winner (points table) and (if Season 1) League Cup Winner */
                    <>
                      {/* 1. LEAGUE TOP WINNER (Points Leader) */}
                      <div className="p-3 rounded-2xl bg-[#080d14] border border-amber-500/30 flex items-center justify-between shadow-md">
                        <div className="flex items-center gap-3">
                          {leagueWinner ? (
                            <TeamLogo teamId={leagueWinner.id} size={32} />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-300 text-sm">🏆</div>
                          )}
                          <div>
                            <span className="text-[10px] font-mono text-amber-400 font-extrabold uppercase tracking-wider block">League Top Winner</span>
                            <p className="text-xs font-black text-white">{leagueWinner ? leagueWinner.name : 'In Progress (TBD)'}</p>
                            <p className="text-[10px] text-[#B7CEEC]/70 font-mono">
                              {leagueWinner ? `${leagueWinner.points} PTS • GD: ${leagueWinner.goalDifference > 0 ? '+' : ''}${leagueWinner.goalDifference}` : 'Regular season matches active'}
                            </p>
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-mono font-bold uppercase ${leagueWinner ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-white/5 text-gray-400'}`}>
                          {leagueWinner ? 'CHAMPION 🏆' : 'IN PROGRESS'}
                        </span>
                      </div>

                      {/* 2. LEAGUE CUP WINNER (Only for inaugural Season 1) */}
                      {hasLeagueCup && (
                        <div className="p-3 rounded-2xl bg-[#080d14] border border-emerald-500/30 flex items-center justify-between shadow-md">
                          <div className="flex items-center gap-3">
                            {leagueCupWinner ? (
                              <TeamLogo teamId={leagueCupWinner.id} size={32} />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-300 text-sm">🥇</div>
                            )}
                            <div>
                              <span className="text-[10px] font-mono text-emerald-400 font-extrabold uppercase tracking-wider block">League Cup Winner</span>
                              <p className="text-xs font-black text-white">{leagueCupWinner ? leagueCupWinner.name : 'Cup Knockout Pending'}</p>
                              <p className="text-[10px] text-[#B7CEEC]/70 font-mono">
                                {leagueCupMatch && (leagueCupMatch.isFinished || leagueCupMatch.status === 'ended') ? `Final Result: ${leagueCupMatch.homeScore} - ${leagueCupMatch.awayScore}` : 'Week 4 Finals Fixture'}
                              </p>
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-md text-[9px] font-mono font-bold uppercase ${leagueCupWinner ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-white/5 text-gray-400'}`}>
                            {leagueCupWinner ? 'WINNER 🏆' : 'TBD'}
                          </span>
                        </div>
                      )}
                    </>
                  )}

                  {/* 3. SUPER SUNDAY CUP WINNER (Only rendered if showSuperCup is true) */}
                  {showSuperCup && (
                    <div className="p-3 rounded-2xl bg-[#080d14] border border-cyan-500/30 flex items-center justify-between shadow-md">
                      <div className="flex items-center gap-3">
                        {superCupWinner ? (
                          <TeamLogo teamId={superCupWinner.id} size={32} />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-300 text-sm">👑</div>
                        )}
                        <div>
                          <span className="text-[10px] font-mono text-cyan-400 font-extrabold uppercase tracking-wider block">Super Sunday Cup Winner</span>
                          <p className="text-xs font-black text-white">{superCupWinner ? superCupWinner.name : 'Super Sunday Cup Final Pending'}</p>
                          <p className="text-[10px] text-[#B7CEEC]/70 font-mono">
                            {superCupFinal && (superCupFinal.isFinished || superCupFinal.status === 'ended') ? `Final Result: ${superCupFinal.homeScore} - ${superCupFinal.awayScore}` : 'Super Sunday Cup Showdown'}
                          </p>
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-md text-[9px] font-mono font-bold uppercase ${superCupWinner ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-white/5 text-gray-400'}`}>
                        {superCupWinner ? 'WINNER 👑' : 'TBD'}
                      </span>
                    </div>
                  )}

                  {/* 4. TOP GOALSCORER (GOLDEN BOOT) */}
                  <div className="p-3 rounded-2xl bg-[#080d14] border border-amber-500/30 flex items-center justify-between shadow-md">
                    <div className="flex items-center gap-3">
                      {topGoalscorerWinner ? (
                        <TeamLogo teamId={topGoalscorerWinner.team.id} size={32} />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-300 text-sm">👟</div>
                      )}
                      <div>
                        <span className="text-[10px] font-mono text-amber-400 font-extrabold uppercase tracking-wider block">Golden Boot (Goalscorer)</span>
                        <p className="text-xs font-black text-white">{topGoalscorerWinner ? topGoalscorerWinner.name : 'TBD'}</p>
                        <p className="text-[10px] text-[#B7CEEC]/70 font-mono">
                          {topGoalscorerWinner ? `${topGoalscorerWinner.team.name} • ${topGoalscorerWinner.goals} Goals` : 'No goals scored yet'}
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[9px] font-mono font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      {topGoalscorerWinner ? `🔥 ${topGoalscorerWinner.goals} G` : 'LEADER'}
                    </span>
                  </div>

                  {/* 5. TOP PLAYMAKER (ASSIST AWARD) */}
                  <div className="p-3 rounded-2xl bg-[#080d14] border border-cyan-500/30 flex items-center justify-between shadow-md">
                    <div className="flex items-center gap-3">
                      {topPlaymakerWinner ? (
                        <TeamLogo teamId={topPlaymakerWinner.team.id} size={32} />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-300 text-sm">🪄</div>
                      )}
                      <div>
                        <span className="text-[10px] font-mono text-cyan-400 font-extrabold uppercase tracking-wider block">Playmaker Award (Assists)</span>
                        <p className="text-xs font-black text-white">{topPlaymakerWinner ? topPlaymakerWinner.name : 'TBD'}</p>
                        <p className="text-[10px] text-[#B7CEEC]/70 font-mono">
                          {topPlaymakerWinner ? `${topPlaymakerWinner.team.name} • ${topPlaymakerWinner.assists} Assists` : 'No assists logged yet'}
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[9px] font-mono font-bold uppercase bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 flex items-center gap-1">
                      {topPlaymakerWinner ? (
                        <>
                          <BootIcon className="w-3 h-3 text-cyan-300" />
                          <span>{topPlaymakerWinner.assists} A</span>
                        </>
                      ) : (
                        'LEADER'
                      )}
                    </span>
                  </div>

                  {/* 6. FAIR PLAY AWARD (FAIREST TEAM) */}
                  <div className="p-3 rounded-2xl bg-[#080d14] border border-blue-500/30 flex items-center justify-between shadow-md">
                    <div className="flex items-center gap-3">
                      {fairPlayWinner ? (
                        <TeamLogo teamId={fairPlayWinner.team.id} size={32} />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-300 text-sm">🕊️</div>
                      )}
                      <div>
                        <span className="text-[10px] font-mono text-blue-400 font-extrabold uppercase tracking-wider block">Fair Play Award (Discipline)</span>
                        <p className="text-xs font-black text-white">{fairPlayWinner ? fairPlayWinner.team.name : 'TBD'}</p>
                        <p className="text-[10px] text-[#B7CEEC]/70 font-mono">
                          {fairPlayWinner ? `Fewest Penalty Cards: 🟨 ${fairPlayWinner.yellowCount} • 🟥 ${fairPlayWinner.redCount}` : 'Discipline ranking'}
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[9px] font-mono font-bold uppercase bg-blue-500/20 text-blue-300 border border-blue-500/40">
                      {fairPlayWinner ? 'FAIREST CLUB 🕊️' : 'LEADER'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* PHASE 2: CUP PHASE CONTENT */}
        {currentPhase === 'cup' && (() => {
          // Find cup matches strictly for selected season / tournament
          const leagueCupMatch = hasLeagueCup
            ? seasonMatches.find(
                (m) => m.matchType === 'League Cup' || m.matchType === 'Finals' || m.id.endsWith('-FINAL') || (activeSeasonOption?.isSpecial && m.id.includes('-FINAL')) || m.id === `FIX-S${activeSeasonNum}-007` || m.id === 'FIX-007'
              )
            : undefined;
          const superCupQualifier = seasonMatches.find(
            (m) =>
              m.matchType === 'Super Sunday Cup Qualifier' ||
              m.matchType === 'Super Cup Qualifier' ||
              m.id === `FIX-S${activeSeasonNum}-014` ||
              m.id === `FIX-S${activeSeasonNum}-008` ||
              m.id === 'FIX-SC-QUAL' ||
              m.id === 'FIX-008'
          );
          const superCupFinal = seasonMatches.find(
            (m) =>
              m.matchType === 'Super Sunday Cup Final' ||
              m.matchType === 'Super Cup Final' ||
              m.id === `FIX-S${activeSeasonNum}-015` ||
              m.id === `FIX-S${activeSeasonNum}-009` ||
              m.id === 'FIX-SC-FINAL' ||
              m.id === 'FIX-009'
          );

          // Telemetry helper
          const getMatchTelemetry = (match?: Match | null) => {
            if (!match) return { isStarted: false, isLive: false, isFinished: false, badgeText: 'VS', homeScore: 0, awayScore: 0 };
            const isLive = match.isLive || ['in_progress', '1st_half', 'halftime', '2nd_half'].includes(match.status || '');
            const isFinished = match.isFinished || ['ended', 'full_time'].includes(match.status || '');
            const hasGoals = (match.homeScore || 0) > 0 || (match.awayScore || 0) > 0 || (match.events && match.events.length > 0);
            const isStarted = isLive || isFinished || hasGoals;

            let badgeText = 'VS';
            if (isLive) {
              const pStr = match.status === '1st_half' ? '1H' : match.status === '2nd_half' ? '2H' : match.status === 'halftime' ? 'HT' : 'LIVE';
              badgeText = `🔴 ${pStr} ${match.minute || 0}'`;
            } else if (isFinished) {
              badgeText = 'FT';
            }

            return { isStarted, isLive, isFinished, badgeText, homeScore: match.homeScore || 0, awayScore: match.awayScore || 0 };
          };

          const leagueCupData = getMatchTelemetry(leagueCupMatch);
          const qualifierData = getMatchTelemetry(superCupQualifier);
          const superCupFinalData = getMatchTelemetry(superCupFinal);

          // Winners calculation (only resolves once all regular league matches are complete AND the cup match itself is finished)
          let leagueCupChampion: Team | null = null;
          if (isLeagueComplete && leagueCupData.isFinished) {
            if (leagueCupData.homeScore > leagueCupData.awayScore) {
              leagueCupChampion = rank1Team;
            } else if (leagueCupData.awayScore > leagueCupData.homeScore) {
              leagueCupChampion = rank2Team;
            } else if ((leagueCupMatch?.homePenalties ?? 0) >= (leagueCupMatch?.awayPenalties ?? 0)) {
              leagueCupChampion = rank1Team;
            } else {
              leagueCupChampion = rank2Team;
            }
          }

          let qualifierWinnerTeam: Team | null = null;
          if (isLeagueComplete && qualifierData.isFinished) {
            if (qualifierData.homeScore > qualifierData.awayScore) {
              qualifierWinnerTeam = displayTeams.find((t) => t.id === superCupQualifier?.homeTeamId) || rank2Team;
            } else if (qualifierData.awayScore > qualifierData.homeScore) {
              qualifierWinnerTeam = displayTeams.find((t) => t.id === superCupQualifier?.awayTeamId) || rank3Team;
            } else if ((superCupQualifier?.homePenalties ?? 0) >= (superCupQualifier?.awayPenalties ?? 0)) {
              qualifierWinnerTeam = displayTeams.find((t) => t.id === superCupQualifier?.homeTeamId) || rank2Team;
            } else {
              qualifierWinnerTeam = displayTeams.find((t) => t.id === superCupQualifier?.awayTeamId) || rank3Team;
            }
          }

          let superCupChampion: Team | null = null;
          if (isLeagueComplete && superCupFinalData.isFinished) {
            const oppTeam =
              displayTeams.find((t) => t.id === superCupFinal?.awayTeamId) ||
              qualifierWinnerTeam ||
              rank2Team;
            const homeFinalTeam =
              displayTeams.find((t) => t.id === superCupFinal?.homeTeamId) || rank1Team;
            if (superCupFinalData.homeScore > superCupFinalData.awayScore) {
              superCupChampion = homeFinalTeam;
            } else if (superCupFinalData.awayScore > superCupFinalData.homeScore) {
              superCupChampion = oppTeam;
            } else if ((superCupFinal?.homePenalties ?? 0) >= (superCupFinal?.awayPenalties ?? 0)) {
              superCupChampion = homeFinalTeam;
            } else {
              superCupChampion = oppTeam;
            }
          }

          const effectiveCupTab = !hasLeagueCup ? 'super_cup' : cupTab;

          return (
            <div className="space-y-4">
              {/* Cup Sub-Tabs / Header Banner */}
              {!hasLeagueCup ? (
                <div className="p-2.5 rounded-2xl bg-[#080d15] border border-cyan-400/30 text-xs text-center">
                  <span className="font-mono font-black text-cyan-300 uppercase tracking-widest flex items-center justify-center gap-2">
                    <Zap className="w-4 h-4 text-cyan-400" />
                    <span>OFFICIAL SUPER SUNDAY CUP KNOCKOUT BRACKET</span>
                  </span>
                </div>
              ) : showSuperCup ? (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#080d15] border border-white/10 text-xs">
                  <button
                    type="button"
                    onClick={() => setCupTab('league_cup')}
                    className={`py-2 rounded-xl font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      effectiveCupTab === 'league_cup'
                        ? 'bg-[#4C787E] text-white shadow-lg border border-[#4C787E]/50'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    <span>League Cup</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCupTab('super_cup')}
                    className={`py-2 rounded-xl font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      effectiveCupTab === 'super_cup'
                        ? 'bg-[#4C787E] text-white shadow-lg border border-[#4C787E]/50'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Super Sunday Cup</span>
                  </button>
                </div>
              ) : (
                <div className="p-2.5 rounded-2xl bg-[#080d15] border border-amber-400/30 text-xs text-center">
                  <span className="font-mono font-black text-amber-300 uppercase tracking-widest flex items-center justify-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-400" />
                    <span>OFFICIAL PLAYOFF CUP KNOCKOUT BRACKET</span>
                  </span>
                </div>
              )}

              {/* LEAGUE CUP VISUAL BRACKET (Only for Season 1 / Special Events) */}
              {hasLeagueCup && effectiveCupTab === 'league_cup' && (
                <div className="space-y-2">
                  <div className="text-[11px] font-mono font-bold text-amber-400 flex items-center justify-between">
                    <span>LEAGUE CUP GRAND FINAL BRACKET</span>
                    <span className="text-[10px] text-amber-300">1st vs 2nd</span>
                  </div>

                  <div className="p-2.5 sm:p-3 rounded-2xl bg-[#080d14]/90 border border-amber-500/30 shadow-xl space-y-2">
                    <TiltCard
                      onClick={() => leagueCupMatch && onOpenMatchModal?.(leagueCupMatch)}
                      className="p-3 rounded-xl bg-gradient-to-br from-[#080d14] via-[#0a1522] to-[#080d14] border border-amber-500/40 shadow-md cursor-pointer space-y-2"
                    >
                      {/* Kickoff Date & Time Header */}
                      <div className="flex items-center gap-1 text-[10px] font-mono text-amber-300 pb-1.5 border-b border-white/10 font-bold">
                        <Clock className="w-3 h-3 text-amber-400 shrink-0" />
                        <span>{leagueCupMatch?.startTime || 'Sun, Aug 30 • 9:00 AM'}</span>
                      </div>
                      {/* 1st Place */}
                      <div className={`flex items-center justify-between p-2 rounded-lg border transition-all ${isLeagueComplete ? 'bg-[#05080c] border-amber-500/30' : 'bg-[#05080c]/60 border-white/10'}`}>
                        <div className="flex items-center gap-2 min-w-0">
                          {isLeagueComplete ? (
                            <TeamLogo teamId={rank1Team?.id || ''} size={24} />
                          ) : (
                            <div className="w-6 h-6 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center font-mono font-bold text-amber-400 text-[10px] shrink-0">
                              #1
                            </div>
                          )}
                          <span className="text-xs font-black text-white truncate">{displayLeagueTopperName}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {leagueCupData.isStarted && (
                            <span className="font-mono text-xs font-black text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                              {leagueCupData.homeScore}
                            </span>
                          )}
                          <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                            SEED #1
                          </span>
                        </div>
                      </div>

                      {/* Center Score badge */}
                      <div className="flex items-center justify-center">
                        <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#05080c] border border-amber-500/40">
                          {leagueCupData.isLive ? (
                            <span className="text-[9px] font-black font-mono text-red-400 animate-pulse flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                              {leagueCupData.badgeText} ({leagueCupData.homeScore} - {leagueCupData.awayScore})
                            </span>
                          ) : leagueCupData.isFinished ? (
                            <span className="text-[9px] font-black font-mono text-amber-300">
                              FINAL SCORE: {leagueCupData.homeScore} - {leagueCupData.awayScore}
                            </span>
                          ) : (
                            <>
                              <Swords className="w-3 h-3 text-amber-400" />
                              <span className="text-[9px] font-black font-mono text-amber-300">FINAL SHOWDOWN</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* 2nd Place */}
                      <div className={`flex items-center justify-between p-2 rounded-lg border transition-all ${isLeagueComplete ? 'bg-[#05080c] border-[#B7CEEC]/30' : 'bg-[#05080c]/60 border-white/10'}`}>
                        <div className="flex items-center gap-2 min-w-0">
                          {isLeagueComplete ? (
                            <TeamLogo teamId={rank2Team?.id || ''} size={24} />
                          ) : (
                            <div className="w-6 h-6 rounded-full bg-[#B7CEEC]/20 border border-[#B7CEEC]/40 flex items-center justify-center font-mono font-bold text-[#B7CEEC] text-[10px] shrink-0">
                              #2
                            </div>
                          )}
                          <span className="text-xs font-black text-white truncate">{displayRunnerUpName}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {leagueCupData.isStarted && (
                            <span className="font-mono text-xs font-black text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                              {leagueCupData.awayScore}
                            </span>
                          )}
                          <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#B7CEEC]/20 text-[#B7CEEC] border border-[#B7CEEC]/40 shrink-0">
                            SEED #2
                          </span>
                        </div>
                      </div>
                    </TiltCard>

                    {/* Vertical Bracket Connector Line Down to Trophy Box */}
                    <div className="flex flex-col items-center justify-center py-0.5">
                      <div className="w-0.5 h-3 bg-gradient-to-b from-amber-500 to-amber-300" />
                      <div className="px-2 py-0.5 rounded-full bg-[#05080c] border border-amber-500/40 text-[8px] font-mono font-bold text-amber-300 my-0.5">
                        {leagueCupChampion ? `${leagueCupChampion.name.toUpperCase()} WINNER ⬇️` : 'CHAMPIONSHIP TROPHY ⬇️'}
                      </div>
                      <div className="w-0.5 h-2.5 bg-gradient-to-b from-amber-500 to-amber-300" />
                    </div>

                    {/* Centered Trophy Box brought down */}
                    <div className="mx-auto max-w-[190px] p-2 rounded-xl bg-gradient-to-br from-amber-500/20 via-amber-600/10 to-[#05080c] border border-amber-500/60 shadow-[0_0_15px_rgba(245,158,11,0.3)] text-center space-y-0.5">
                      <Trophy className="w-5 h-5 text-amber-400 mx-auto animate-pulse" />
                      {leagueCupChampion ? (
                        <>
                          <div className="flex items-center justify-center gap-1.5">
                            <TeamLogo teamId={leagueCupChampion.id} size={22} />
                            <p className="text-[11px] font-black font-mono text-amber-300 uppercase tracking-wider truncate">
                              {leagueCupChampion.name}
                            </p>
                          </div>
                          <p className="text-[9px] font-extrabold text-emerald-400 font-mono">
                            LEAGUE CUP CHAMPION 🏆
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-[10px] font-black font-mono text-amber-300 uppercase tracking-wider leading-tight">
                            LEAGUE CUP CHAMPION
                          </p>
                          <p className="text-[8px] text-[#B7CEEC]/60 font-mono">{activeSeasonOption?.label || 'Season 1'}</p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* SUPER SUNDAY CUP VISUAL BRACKET TREE */}
              {effectiveCupTab === 'super_cup' && (
                <div className="space-y-2">
                  <div className="text-[11px] font-mono font-bold text-cyan-400 flex items-center justify-between">
                    <span>SUPER SUNDAY CUP TOURNAMENT BRACKET</span>
                  </div>

                  {((!superCupQualifier && !superCupFinal) || activeSeasonOption?.seasonNum === 1) ? (
                    <div className="p-8 rounded-2xl bg-[#080d14]/90 border border-cyan-500/30 shadow-xl flex flex-col items-center justify-center text-center space-y-3">
                      <Lock className="w-10 h-10 text-cyan-500/60 mb-1" />
                      <h3 className="text-lg font-black font-mono text-cyan-400 uppercase tracking-widest">Coming Next Season</h3>
                      <p className="text-xs text-[#B7CEEC]/80 max-w-xs leading-relaxed">
                        The Super Sunday Cup is disabled for the inaugural season. It commences in Season 2!
                      </p>
                    </div>
                  ) : (
                    /* VISUAL BRACKET CONTAINER FOR SUPER SUNDAY CUP */
                    <div className="p-2.5 sm:p-3 rounded-2xl bg-[#080d14]/90 border border-cyan-500/30 shadow-xl space-y-2">
                    {/* Bracket Tree Row (Qualifier -> Connector -> Final) */}
                    <div className="grid grid-cols-1 sm:grid-cols-11 gap-1.5 items-center">
                      
                      {/* ROUND 1: QUALIFIER MATCH BOX */}
                      <div className="sm:col-span-5 space-y-1">
                        <div className="text-[9px] font-mono font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1">
                          <Flame className="w-3 h-3 text-orange-400" />
                          <span>QUALIFIER (2nd vs 3rd)</span>
                        </div>

                        <TiltCard
                          onClick={() => superCupQualifier && onOpenMatchModal?.(superCupQualifier)}
                          className="p-2 rounded-xl bg-[#05080c] border border-cyan-500/40 shadow-md hover:border-cyan-300 transition-all cursor-pointer space-y-1"
                        >
                          {/* Kickoff Date & Time Header */}
                          <div className="flex items-center gap-1 text-[8px] font-mono text-cyan-300 pb-1 border-b border-white/10 font-bold">
                            <Clock className="w-2.5 h-2.5 text-cyan-400 shrink-0" />
                            <span>{superCupQualifier?.startTime || 'Sun, Dec 13 • 8:30 AM'}</span>
                          </div>

                          {/* Slot 1: 2nd Place */}
                          <div className="flex items-center justify-between p-1 rounded-lg bg-[#080d14] border border-white/5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {isLeagueComplete ? (
                                <TeamLogo teamId={rank2Team?.id || ''} size={18} />
                              ) : (
                                <div className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-400 font-mono font-bold text-[9px] flex items-center justify-center shrink-0">
                                  #2
                                </div>
                              )}
                              <span className="text-[10px] font-bold text-white truncate">{displayRunnerUpName}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              {qualifierData.isStarted && (
                                <span className="font-mono text-[10px] font-black text-cyan-400 bg-cyan-500/10 px-1 py-0.2 rounded border border-cyan-500/30">
                                  {qualifierData.homeScore}
                                </span>
                              )}
                              <span className="text-[7px] font-mono font-bold text-cyan-400 px-1 py-0.2 rounded bg-cyan-500/10 shrink-0">
                                #2
                              </span>
                            </div>
                          </div>

                          <div className="text-center text-[8px] font-mono text-cyan-400 font-bold">
                            {qualifierData.isLive ? (
                              <span className="text-red-400 font-extrabold animate-pulse">
                                🔴 LIVE {qualifierData.badgeText} ({qualifierData.homeScore}-{qualifierData.awayScore})
                              </span>
                            ) : qualifierData.isFinished ? (
                              <span className="text-cyan-300 font-extrabold">FT ({qualifierData.homeScore} - {qualifierData.awayScore})</span>
                            ) : (
                              'VS'
                            )}
                          </div>

                          {/* Slot 2: 3rd Place */}
                          <div className="flex items-center justify-between p-1 rounded-lg bg-[#080d14] border border-white/5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {isLeagueComplete ? (
                                <TeamLogo teamId={rank3Team?.id || ''} size={18} />
                              ) : (
                                <div className="w-4 h-4 rounded-full bg-amber-500/20 text-amber-400 font-mono font-bold text-[9px] flex items-center justify-center shrink-0">
                                  #3
                                </div>
                              )}
                              <span className="text-[10px] font-bold text-white truncate">{display3rdPlaceName}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              {qualifierData.isStarted && (
                                <span className="font-mono text-[10px] font-black text-cyan-400 bg-cyan-500/10 px-1 py-0.2 rounded border border-cyan-500/30">
                                  {qualifierData.awayScore}
                                </span>
                              )}
                              <span className="text-[7px] font-mono font-bold text-amber-400 px-1 py-0.2 rounded bg-amber-500/10 shrink-0">
                                #3
                              </span>
                            </div>
                          </div>
                        </TiltCard>
                      </div>

                      {/* BRACKET CONNECTOR LINE (Qualifier Winner Output) */}
                      <div className="sm:col-span-1 flex sm:flex-col items-center justify-center text-center my-0.5 sm:my-0">
                        <div className="hidden sm:block w-full h-0.5 bg-gradient-to-r from-cyan-500 to-amber-500" />
                        <div className="px-1 py-0.2 rounded bg-[#05080c] border border-cyan-500/40 text-[7px] font-mono font-bold text-cyan-300 uppercase">
                          {qualifierWinnerTeam ? `${qualifierWinnerTeam.shortName || qualifierWinnerTeam.name} ──►` : 'WINNER ──►'}
                        </div>
                        <div className="hidden sm:block w-full h-0.5 bg-gradient-to-r from-cyan-500 to-amber-500" />
                      </div>

                      {/* ROUND 2: SUPER SUNDAY CUP FINAL MATCH BOX */}
                      <div className="sm:col-span-5 space-y-1">
                        <div className="text-[9px] font-mono font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1">
                          <Trophy className="w-3 h-3 text-amber-400" />
                          <span>SUPER SUNDAY CUP FINAL</span>
                        </div>

                        <TiltCard
                          onClick={() => superCupFinal && onOpenMatchModal?.(superCupFinal)}
                          className="p-2 rounded-xl bg-gradient-to-br from-[#0a1628] to-[#05080c] border border-amber-500/50 shadow-lg hover:border-amber-300 transition-all cursor-pointer space-y-1"
                        >
                          {/* Kickoff Date & Time Header */}
                          <div className="flex items-center gap-1 text-[8px] font-mono text-amber-300 pb-1 border-b border-white/10 font-bold">
                            <Clock className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                            <span>{superCupFinal?.startTime || 'Sun, Dec 13 • 10:00 AM'}</span>
                          </div>
                          {/* Slot 1: 1st Place (Bye to Final) */}
                          <div className="flex items-center justify-between p-1 rounded-lg bg-amber-500/15 border border-amber-500/30">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {isLeagueComplete ? (
                                <TeamLogo teamId={rank1Team?.id || ''} size={18} />
                              ) : (
                                <div className="w-4 h-4 rounded-full bg-amber-500/30 text-amber-300 font-mono font-bold text-[9px] flex items-center justify-center shrink-0">
                                  #1
                                </div>
                              )}
                              <span className="text-[10px] font-black text-white truncate">{displayLeagueTopperName}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              {superCupFinalData.isStarted && (
                                <span className="font-mono text-[10px] font-black text-amber-300 bg-amber-500/20 px-1 py-0.2 rounded border border-amber-500/40">
                                  {superCupFinalData.homeScore}
                                </span>
                              )}
                              <span className="text-[7px] font-mono font-bold text-amber-300 px-1 py-0.2 rounded bg-amber-500/20 shrink-0">
                                BYE
                              </span>
                            </div>
                          </div>

                          <div className="text-center text-[8px] font-mono text-amber-400 font-bold">
                            {superCupFinalData.isLive ? (
                              <span className="text-red-400 font-extrabold animate-pulse">
                                🔴 LIVE {superCupFinalData.badgeText} ({superCupFinalData.homeScore}-{superCupFinalData.awayScore})
                              </span>
                            ) : superCupFinalData.isFinished ? (
                              <span className="text-amber-300 font-extrabold">FT ({superCupFinalData.homeScore} - {superCupFinalData.awayScore})</span>
                            ) : (
                              'VS'
                            )}
                          </div>

                          {/* Slot 2: Qualifier Winner Slot */}
                          <div className="flex items-center justify-between p-1 rounded-lg bg-[#080d14] border border-cyan-500/30 border-dashed">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {qualifierWinnerTeam ? (
                                <>
                                  <TeamLogo teamId={qualifierWinnerTeam.id} size={18} />
                                  <span className="text-[10px] font-bold text-white truncate">{qualifierWinnerTeam.name}</span>
                                </>
                              ) : (
                                <>
                                  <div className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-300 font-mono font-bold text-[9px] flex items-center justify-center shrink-0">
                                    ?
                                  </div>
                                  <span className="text-[9px] font-bold text-cyan-300 truncate">Winner (2nd vs 3rd)</span>
                                </>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              {superCupFinalData.isStarted && (
                                <span className="font-mono text-[10px] font-black text-amber-300 bg-amber-500/20 px-1 py-0.2 rounded border border-amber-500/40">
                                  {superCupFinalData.awayScore}
                                </span>
                              )}
                              <span className="text-[7px] font-mono font-bold text-cyan-400 px-1 py-0.2 rounded bg-cyan-500/10 shrink-0">
                                {qualifierWinnerTeam ? 'QUALIFIED' : 'QUALIFIER'}
                              </span>
                            </div>
                          </div>
                        </TiltCard>
                      </div>
                    </div>

                    {/* Vertical Bracket Connector Line Down to Trophy Box */}
                    <div className="flex flex-col items-center justify-center py-0.5">
                      <div className="w-0.5 h-3 bg-gradient-to-b from-amber-500 to-amber-300" />
                      <div className="px-2 py-0.5 rounded-full bg-[#05080c] border border-amber-500/40 text-[8px] font-mono font-bold text-amber-300 my-0.5">
                        {superCupChampion ? `${superCupChampion.name.toUpperCase()} WINNER ⬇️` : 'CHAMPIONSHIP TROPHY ⬇️'}
                      </div>
                      <div className="w-0.5 h-2.5 bg-gradient-to-b from-amber-500 to-amber-300" />
                    </div>

                    {/* Centered Trophy Box brought down */}
                    <div className="mx-auto max-w-[200px] p-2 rounded-xl bg-gradient-to-br from-amber-500/20 via-amber-600/10 to-[#05080c] border border-amber-500/60 shadow-[0_0_15px_rgba(245,158,11,0.3)] text-center space-y-0.5">
                      <Trophy className="w-5 h-5 text-amber-400 mx-auto animate-pulse" />
                      {superCupChampion ? (
                        <>
                          <div className="flex items-center justify-center gap-1.5">
                            <TeamLogo teamId={superCupChampion.id} size={22} />
                            <p className="text-[11px] font-black font-mono text-amber-300 uppercase tracking-wider truncate">
                              {superCupChampion.name}
                            </p>
                          </div>
                          <p className="text-[9px] font-extrabold text-emerald-400 font-mono">
                            SUPER SUNDAY CUP CHAMPION 🏆
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-[10px] font-black font-mono text-amber-300 uppercase tracking-wider leading-tight">
                            SUPER SUNDAY CUP CHAMPION
                          </p>
                          <p className="text-[8px] text-[#B7CEEC]/60 font-mono">{activeSeasonOption?.label || `Season ${activeSeasonNum}`}</p>
                        </>
                      )}
                    </div>
                  </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Card Footer Banner */}
        <div className="mt-4 pt-3 border-t border-[#B7CEEC]/20 flex flex-col items-center justify-center gap-2 text-[11px]">
          {activeTab === 'standings' ? (
            currentPhase === 'league' ? (
              <>
                {/* Div 1: League Top Winner & Super Sunday Cup Final Qualification */}
                <div className="flex items-center gap-2 bg-[#080d14] px-3 py-1 rounded-lg border border-cyan-500/30">
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_8px_rgba(34,211,238,0.8)] shrink-0" />
                  <span className="text-cyan-300 font-extrabold f1-sub-header text-[8.5px] sm:text-[9px] uppercase tracking-wide">
                    {hasLeagueCup
                      ? 'TOP 2 CLUBS ADVANCE TO LEAGUE CUP FINAL'
                      : '1ST PLACE WINS LEAGUE TITLE & ADVANCES TO SUPER SUNDAY CUP FINAL'}
                  </span>
                </div>

                {/* Div 2: Super Sunday Cup Qualification */}
                <div className="flex items-center gap-2 bg-[#080d14] px-3 py-1 rounded-lg border border-emerald-500/30">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)] shrink-0" />
                  <span className="text-emerald-300 font-extrabold f1-sub-header text-[8.5px] sm:text-[9px] uppercase tracking-wide">
                    {hasLeagueCup
                      ? 'LEAGUE CHAMPION AUTOMATICALLY QUALIFIES FOR SUPER SUNDAY CUP FINAL'
                      : '2ND & 3RD PLACE CLUBS PLAY IN SUPER SUNDAY CUP QUALIFIER'}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 bg-[#080d14] px-3.5 py-1.5 rounded-lg border border-emerald-500/30">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)] shrink-0" />
                <span className="text-emerald-300 font-extrabold f1-sub-header text-[10px] uppercase tracking-wide">
                  All fixtures are based on league standings
                </span>
              </div>
            )
          ) : (
            <div className="flex items-center gap-2 bg-[#080d14] px-3.5 py-1.5 rounded-lg border border-amber-400/30">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shadow-[0_0_8px_rgba(251,191,36,0.8)] shrink-0" />
              <span className="text-amber-300 font-extrabold f1-sub-header text-[10px] uppercase tracking-wide">
                {activeSeasonOption?.label || 'Season 1'} Official Telemetry
              </span>
            </div>
          )}
        </div>
      </motion.div>

      {/* Scroll Down Prompt */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        className="cursor-pointer group flex flex-col items-center gap-2"
        onClick={onNext}
      >
        <p className="text-[10px] f1-header tracking-[0.22em] text-[#B7CEEC] group-hover:text-white transition-colors">
          SCROLL TO LIVE ACTION & FIXTURES
        </p>
        <motion.div
          animate={{ y: [0, 8, 0] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="p-2.5 rounded-full border border-[#B7CEEC]/40 bg-[#05080c]/80 text-[#B7CEEC] backdrop-blur-md group-hover:border-[#4C787E] group-hover:text-[#4C787E] transition-all"
        >
          <ChevronDown className="w-5 h-5" />
        </motion.div>
      </motion.div>

      {/* EDIT SPECIAL TOURNAMENT MODAL */}
      {editingSpecialTournament && (
        <CreateSpecialTournamentModal
          isOpen={!!editingSpecialTournament}
          onClose={() => setEditingSpecialTournament(null)}
          existingTeams={teams}
          tournamentToEdit={editingSpecialTournament}
          onCreateTournament={(updatedTourney, generatedMatches) => {
            if (onCreateSpecialTournament) {
              onCreateSpecialTournament(updatedTourney, generatedMatches);
            }
            setEditingSpecialTournament(null);
          }}
        />
      )}
    </div>
  );
};
