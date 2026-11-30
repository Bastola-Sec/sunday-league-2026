import React, { useState, useEffect, useRef, useMemo } from 'react';
import { INITIAL_TEAMS, INITIAL_MATCHES, INITIAL_NOTIFICATIONS } from './data/mockData';
import { Team, Match, PushNotification, AppScrollState, MatchEvent, Player, SpecialTournament, AppConfig } from './types';
import {
  initializeFirestoreData,
  subscribeTeams,
  subscribeMatches,
  sanitizeMatchesData,
  subscribeNotifications,
  subscribeSpecialTournaments,
  saveSpecialTournament,
  deleteSpecialTournament,
  deleteAllSpecialEventsFromFirestore,
  saveTeamToFirestore,
  saveTeamRosterToFirestore,
  saveMatchToFirestore,
  deleteMatchFromFirestore,
  overwriteMatchInFirestore,
  saveNotificationToFirestore,
  subscribeAppConfig,
} from './lib/firestoreService';
import { triggerMatchBotNotification, registerPushServiceWorker, requestPushNotificationPermission } from './lib/pushNotificationService';
import { ThreeSoccerCanvas } from './components/ThreeSoccerCanvas';
import { SlideOutMenu } from './components/SlideOutMenu';
import { State1Hero } from './components/State1Hero';
import { State2Stadium } from './components/State2Stadium';
import { State3Standings } from './components/State3Standings';
import { State4TopClubs } from './components/State4TopClubs';
import { State5LiveAction } from './components/State5LiveAction';
import { State6CupBrackets } from './components/State6CupBrackets';
import { LiveMatchModal } from './components/LiveMatchModal';
import { TeamAdminModal } from './components/TeamAdminModal';
import { AdminPortalModal } from './components/AdminPortalModal';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { CinematicClubModal } from './components/CinematicClubModal';
import { PushNotificationToast } from './components/PushNotificationToast';
import { PushNotificationPrompt } from './components/PushNotificationPrompt';
import { CupChampionsCelebrationModal } from './components/CupChampionsCelebrationModal';
import { IPhoneFrame } from './components/IPhoneFrame';
import { computeStandingsAndFinalsMatch, rolloverToNewSeason, rolloverToNewSeasonWithOptions, SeasonSetupOptions, getDefaultSeasonId } from './utils/leagueEngine';

export default function App() {
  // Core Application State (Cloud Firestore Single Source of Truth)
  const [teams, setTeams] = useState<Team[]>(INITIAL_TEAMS);
  const [matches, setMatches] = useState<Match[]>(INITIAL_MATCHES);
  const [notifications, setNotifications] = useState<PushNotification[]>(INITIAL_NOTIFICATIONS);
  const [specialTournaments, setSpecialTournaments] = useState<SpecialTournament[]>([]);
  const [appConfig, setAppConfig] = useState<AppConfig | null>(null);
  
  // Hero Auto-Rotation & Swipe State
  const [currentHeroIndex, setCurrentHeroIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  // Execute Season Rollover Handler (Legacy fallback)
  const handleRolloverSeason = async () => {
    const currentSeason = matches.reduce((max, m) => Math.max(max, m.seasonNumber || 1), 1);
    const { updatedTeams, newMatches } = rolloverToNewSeason(currentSeason, teams, matches);
    setTeams(updatedTeams);
    setMatches(newMatches);
    updatedTeams.forEach((t) => saveTeamToFirestore(t.id, t));
    newMatches.forEach((m) => saveMatchToFirestore(m.id, m));
  };

  // Execute Customized Season Setup & Launch Handler
  const handleConfirmSeasonSetup = async (options: SeasonSetupOptions) => {
    const currentSeason = matches.reduce((max, m) => Math.max(max, m.seasonNumber || 1), 1);
    const { updatedTeams, newMatches } = rolloverToNewSeasonWithOptions(currentSeason, teams, matches, options);

    setTeams(updatedTeams);
    setMatches(newMatches);

    // Save updated teams and newly generated matches to Firestore
    for (const t of updatedTeams) {
      await saveTeamToFirestore(t.id, t);
    }
    for (const m of newMatches) {
      await saveMatchToFirestore(m.id, m);
    }

    // Trigger Automated Bot Notification for Season Launch
    const newSeasonMatchesCount = newMatches.filter((m) => m.seasonNumber === options.nextSeasonNumber).length;
    triggerMatchBotNotification(
      `🏆 Season ${options.nextSeasonNumber} Officially Launched!`,
      `Season ${options.nextSeasonNumber} initialized with ${options.participatingTeams.length} clubs and ${newSeasonMatchesCount} total fixtures (${options.matchFormat}, ${options.homeAwayRounds} Round-Robin).`,
      'system'
    );
  };

  const handleCreateSpecialTournament = async (tournament: SpecialTournament, generatedMatches: Match[]) => {
    // 1. Update special tournaments state & Firestore
    setSpecialTournaments((prev) => {
      const idx = prev.findIndex((t) => t.id === tournament.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = tournament;
        return copy;
      }
      return [...prev, tournament];
    });
    await saveSpecialTournament(tournament);

    // 2. Register custom tournament teams into global teams state and Firestore without overwriting regular season stats
    setTeams((prev) => {
      const updated = [...prev];
      for (const t of tournament.teams) {
        const existingIdx = updated.findIndex((x) => x.id === t.id);
        if (existingIdx >= 0) {
          // Keep existing team stats intact, only update visual props like logo if provided
          updated[existingIdx] = {
            ...updated[existingIdx],
            logoUrl: t.logoUrl || updated[existingIdx].logoUrl,
          };
        } else {
          updated.push({
            ...t,
            isSpecialEventTeam: true,
          });
        }
      }
      return updated;
    });

    for (const team of tournament.teams) {
      const isCoreTeam = team.id === 'jhyap-warriors' || team.id === 'momo-strikers' || team.id === 'no-stamina' || team.id === 'no-stamina-hustlers';
      if (!isCoreTeam) {
        await saveTeamToFirestore(team.id, team);
      }
    }

    // 3. Save generated matches to Firestore
    for (const m of generatedMatches) {
      await saveMatchToFirestore(m.id, m);
    }

    // 4. Trigger Automated Match Bot Notification for New Tournament
    triggerMatchBotNotification(
      '⭐ Special Event Created',
      `Tournament "${tournament.name}" (${tournament.matchFormat}) initialized with ${tournament.teams.length} teams!`,
      'tournament'
    );
  };

  const handleDeleteSpecialTournament = async (tournamentId: string) => {
    setUserSelectedSeasonId(null);
    if (tournamentId === 'all') {
      setSpecialTournaments([]);
      setMatches((prev) =>
        prev.filter((m) => m.matchType !== 'Special Event' && m.matchType !== 'Exhibition' && !m.tournamentId)
      );
      await deleteAllSpecialEventsFromFirestore();
      return;
    }

    const targetTourney = specialTournaments.find((t) => t.id === tournamentId);
    setSpecialTournaments((prev) => prev.filter((t) => t.id !== tournamentId));
    await deleteSpecialTournament(tournamentId);

    const tourneyName = targetTourney?.name;
    const tourneyMatches = matches.filter(
      (m) =>
        m.tournamentId === tournamentId ||
        (tourneyName && m.venue && m.venue.includes(tourneyName)) ||
        m.matchType === 'Special Event'
    );
    setMatches((prev) => prev.filter((m) => !tourneyMatches.some((tm) => tm.id === m.id)));
    for (const m of tourneyMatches) {
      await deleteMatchFromFirestore(m.id);
    }
  };

  // Initialize and subscribe to Firestore real-time sync with local-override protection
  useEffect(() => {
    // Register PWA Background Push Service Worker & Auto-Prompt Phone Alerts
    registerPushServiceWorker().then(() => {
      // Auto-prompt permission on app launch if user hasn't chosen yet
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
        setTimeout(() => {
          requestPushNotificationPermission();
        }, 1500);
      }
    });

    // Auto-seed Firestore on initial load if collections are empty
    initializeFirestoreData();

    // Subscribe to live updates from Firestore
    const unsubTeams = subscribeTeams((updatedTeams) => {
      setTeams(updatedTeams);
    });
    const unsubMatches = subscribeMatches((updatedMatches) => {
      if (!updatedMatches || updatedMatches.length === 0) return;
      const sanitizedRemote = sanitizeMatchesData(updatedMatches);
      
      setMatches(sanitizedRemote);
    });
    const unsubNotifs = subscribeNotifications((updatedNotifs) => setNotifications(updatedNotifs));
    const unsubTourneys = subscribeSpecialTournaments((updatedTourneys) => setSpecialTournaments(updatedTourneys));
    const unsubAppConfig = subscribeAppConfig((config) => setAppConfig(config));

    return () => {
      unsubTeams();
      unsubMatches();
      unsubNotifs();
      unsubTourneys();
      unsubAppConfig();
    };
  }, []);

  // Hero Media Slideshow Rotation (5s interval)
  useEffect(() => {
    if (!appConfig?.heroMedia || appConfig.heroMedia.length <= 1) return;
    
    const interval = setInterval(() => {
      setCurrentHeroIndex(prev => (prev + 1) % appConfig.heroMedia!.length);
    }, 5000); // Auto-rotate every 5 seconds
    
    return () => clearInterval(interval);
  }, [appConfig]);

  // Swipe Handlers for Hero Background
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchStartX.current - touchEndX;

    // Minimum swipe distance of 50px
    if (Math.abs(diff) > 50 && appConfig?.heroMedia && appConfig.heroMedia.length > 1) {
      if (diff > 0) {
        // Swipe Left -> Next Image
        setCurrentHeroIndex(prev => (prev + 1) % appConfig.heroMedia!.length);
      } else {
        // Swipe Right -> Previous Image
        setCurrentHeroIndex(prev => (prev - 1 + appConfig.heroMedia!.length) % appConfig.heroMedia!.length);
      }
    }
    touchStartX.current = null;
  };

  // Pure memoized recalculation of regular season standings & Week 4 Finals (FIX-007) Top 2 Teams
  // Purely computed on the fly with 0 side-effect state setter loops
  const { displayTeams, displayMatches } = useMemo(() => {
    if (teams.length === 0 || matches.length === 0) {
      return { displayTeams: teams, displayMatches: matches };
    }
    const { updatedTeams, updatedMatches } = computeStandingsAndFinalsMatch(teams, matches);
    return { displayTeams: updatedTeams, displayMatches: updatedMatches };
  }, [teams, matches]);

  // Auto-persist resolved fixture team IDs to Firestore whenever standings settle
  useEffect(() => {
    if (!displayMatches || displayMatches.length === 0) return;
    displayMatches.forEach((dm) => {
      const orig = matches.find((m) => m.id === dm.id);
      if (orig) {
        if (orig.homeTeamId !== dm.homeTeamId || orig.awayTeamId !== dm.awayTeamId || orig.venue !== dm.venue) {
          saveMatchToFirestore(dm.id, {
            homeTeamId: dm.homeTeamId,
            awayTeamId: dm.awayTeamId,
            venue: dm.venue,
          });
        }
      }
    });
  }, [displayMatches]);

  const currentSeasonNumber = matches.reduce((max, m) => Math.max(max, m.seasonNumber || 1), 1);

  const [userSelectedSeasonId, setUserSelectedSeasonId] = useState<string | null>(null);

  const defaultSeasonId = useMemo(() => {
    return getDefaultSeasonId(displayMatches, specialTournaments);
  }, [displayMatches, specialTournaments]);

  const activeSeasonId = userSelectedSeasonId || defaultSeasonId;

  const handleSelectSeasonId = (seasonId: string) => {
    setUserSelectedSeasonId(seasonId);
  };
  const [scrollState, setScrollState] = useState<AppScrollState>(1);
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [adminPortalMode, setAdminPortalMode] = useState<'club' | 'commissioner'>('club');

  // Ref for hero background video optimization & mobile PWA autoplay guarantees
  const heroVideoRef = useRef<HTMLVideoElement>(null);

  // State to track if video is actively playing (prevents iOS Low Power Mode play button overlay)
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);

  // Helper function to safely play video on mobile browsers
  const attemptPlayHeroVideo = () => {
    const video = heroVideoRef.current;
    if (!video) return;

    // Force muted & playsInline properties on the HTML DOM node for mobile Safari / PWA
    video.muted = true;
    video.playsInline = true;

    if (scrollState === 1) {
      const promise = video.play();
      if (promise !== undefined) {
        promise
          .then(() => setIsVideoPlaying(true))
          .catch(() => {
            setIsVideoPlaying(false);
          });
      }
    } else {
      video.pause();
      setIsVideoPlaying(false);
    }
  };

  useEffect(() => {
    attemptPlayHeroVideo();
  }, [scrollState]);

  // Comprehensive mobile autoplay & event listeners setup
  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video) return;

    // Set properties explicitly on the DOM element for mobile Safari / PWA webview
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');

    attemptPlayHeroVideo();

    const handleInteraction = () => {
      attemptPlayHeroVideo();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        attemptPlayHeroVideo();
      }
    };

    video.addEventListener('canplay', attemptPlayHeroVideo);
    video.addEventListener('loadeddata', attemptPlayHeroVideo);
    window.addEventListener('touchstart', handleInteraction, { passive: true, once: true });
    window.addEventListener('pointerdown', handleInteraction, { passive: true, once: true });
    window.addEventListener('click', handleInteraction, { passive: true, once: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      video.removeEventListener('canplay', attemptPlayHeroVideo);
      video.removeEventListener('loadeddata', attemptPlayHeroVideo);
      window.removeEventListener('touchstart', handleInteraction);
      window.removeEventListener('pointerdown', handleInteraction);
      window.removeEventListener('click', handleInteraction);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Navigation & Modals
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
  const [isAdminPortalOpen, setIsAdminPortalOpen] = useState<boolean>(false);
  const [activeAdminTeamId, setActiveAdminTeamId] = useState<string | null>(null);
  const [selectedMatchForModal, setSelectedMatchForModal] = useState<Match | null>(null);
  const [selectedTeamForAdminModal, setSelectedTeamTeamForAdminModal] = useState<Team | null>(null);

  // 3D Player Profile Modal Overlay state
  const [selectedPlayerForProfile, setSelectedPlayerForProfile] = useState<Player | null>(null);
  const [selectedTeamForPlayer, setSelectedTeamForPlayer] = useState<Team | null>(null);

  // Cinematic Club Showcase Modal & 3D Camera Sweep State
  const [selectedClubForCinematic, setSelectedClubForCinematic] = useState<Team | null>(null);
  const [cinematicTrigger, setCinematicTrigger] = useState<number>(0);

  // 3D Cup Champions Poster Celebration Modal state
  const [celebrationMatch, setCelebrationMatch] = useState<Match | null>(null);

  const handleSelectClubCinematic = (team: Team) => {
    setSelectedClubForCinematic(team);
    setCinematicTrigger((prev) => prev + 1);
  };

  const handleSelectPlayer = (player: Player, team?: Team) => {
    setSelectedPlayerForProfile(player);
    const resolvedTeam = team || teams.find((t) => t.roster.some((p) => p.id === player.id)) || teams[0] || null;
    setSelectedTeamForPlayer(resolvedTeam);
  };

  // UI Settings
  const [isIPhoneFrame, setIsIPhoneFrame] = useState<boolean>(false);
  const [isSoundEnabled, setIsSoundEnabled] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);

  // Robust Scroll Listener to drive 3D scene camera & UI transitions across window & container
  useEffect(() => {
    const updateScroll = () => {
      const el = containerRef.current;
      const scrollTop = el && el.scrollTop > 0 ? el.scrollTop : window.scrollY;
      const scrollHeight = el && el.scrollHeight > el.clientHeight
        ? (el.scrollHeight - el.clientHeight)
        : (document.documentElement.scrollHeight - window.innerHeight);

      const progress = Math.min(Math.max(scrollTop / (scrollHeight || 1), 0), 1);
      setScrollProgress(progress);

      // Sensitive threshold for State 1 -> State 2 -> ... -> State 6 transitions
      if (progress < 0.08 && scrollTop < 80) {
        setScrollState(1);
      } else if (progress < 0.25) {
        setScrollState(2);
      } else if (progress < 0.45) {
        setScrollState(3);
      } else if (progress < 0.65) {
        setScrollState(4);
      } else if (progress < 0.85) {
        setScrollState(5);
      } else {
        setScrollState(6);
      }
    };

    const el = containerRef.current;
    if (el) {
      el.addEventListener('scroll', updateScroll, { passive: true });
    }
    window.addEventListener('scroll', updateScroll, { passive: true });

    return () => {
      if (el) el.removeEventListener('scroll', updateScroll);
      window.removeEventListener('scroll', updateScroll);
    };
  }, []);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const scrollTop = target.scrollTop;
    const scrollHeight = target.scrollHeight - target.clientHeight;
    const progress = Math.min(Math.max(scrollTop / (scrollHeight || 1), 0), 1);
    setScrollProgress(progress);

    if (progress < 0.08 && scrollTop < 80) {
      if (scrollState !== 1) setScrollState(1);
    } else if (progress < 0.25) {
      if (scrollState !== 2) setScrollState(2);
    } else if (progress < 0.45) {
      if (scrollState !== 3) setScrollState(3);
    } else if (progress < 0.65) {
      if (scrollState !== 4) setScrollState(4);
    } else if (progress < 0.85) {
      if (scrollState !== 5) setScrollState(5);
    } else {
      if (scrollState !== 6) setScrollState(6);
    }
  };

  // Jump to specific state
  const handleJumpToState = (state: AppScrollState) => {
    setScrollState(state);
    if (!containerRef.current) return;
    const height = containerRef.current.scrollHeight - containerRef.current.clientHeight;
    const stateRatios: Record<AppScrollState, number> = {
      1: 0,
      2: 0.25,
      3: 0.50,
      4: 0.75,
      5: 1.0,
    };
    containerRef.current.scrollTo({
      top: height * stateRatios[state],
      behavior: 'smooth',
    });
    window.scrollTo({
      top: (document.documentElement.scrollHeight - window.innerHeight) * stateRatios[state],
      behavior: 'smooth',
    });
  };

  // Add Real-Time Push Notification
  const handleSendPushNotification = (title: string, message: string, teamId?: string) => {
    const newNotif: PushNotification = {
      id: `notif-${Date.now()}`,
      title,
      message,
      timestamp: 'Just now',
      teamId,
      type: 'goal',
    };
    setNotifications((prev) => [newNotif, ...prev]);
    saveNotificationToFirestore(newNotif);
    playWhistleSound();

    // Trigger Automated Match Bot Notification across devices & background PWA
    triggerMatchBotNotification(title, message, 'goal');
  };

  const handleDismissNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  // Update Match Score & Events
  const handleUpdateMatchScore = (
    matchId: string,
    homeScore: number,
    awayScore: number,
    newEvent?: MatchEvent
  ) => {
    let finalEvents: MatchEvent[] = [];

    setMatches((prev) =>
      prev.map((m) => {
        if (m.id !== matchId) return m;
        finalEvents = newEvent ? [newEvent, ...(m.events || [])] : m.events || [];
        return {
          ...m,
          homeScore,
          awayScore,
          events: finalEvents,
        };
      })
    );

    // Save match changes safely to Cloud Firestore
    saveMatchToFirestore(matchId, {
      homeScore,
      awayScore,
      events: finalEvents,
    });

    // Also update current open match modal if active
    if (selectedMatchForModal && selectedMatchForModal.id === matchId) {
      setSelectedMatchForModal((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          homeScore,
          awayScore,
          events: finalEvents,
        };
      });
    }
  };

  // Update full match properties & automatically recalculate league standings + player telemetry stats
  const handleUpdateFullMatch = (matchId: string, updatedFields: Partial<Match>) => {
    setMatches((prev) => {
      const exists = prev.some((m) => m.id === matchId);
      if (exists) {
        return prev.map((m) => (m.id === matchId ? { ...m, ...updatedFields, id: matchId } : m));
      }
      const newMatch: Match = {
        id: matchId,
        homeTeamId: updatedFields.homeTeamId || 'momo-strikers',
        awayTeamId: updatedFields.awayTeamId || 'jhyap-warriors',
        homeScore: updatedFields.homeScore ?? 0,
        awayScore: updatedFields.awayScore ?? 0,
        minute: updatedFields.minute ?? 0,
        isLive: updatedFields.isLive ?? false,
        isFinished: updatedFields.isFinished ?? false,
        startTime: updatedFields.startTime || 'Sun • 8:30 AM',
        venue: updatedFields.venue || 'De Anza Stadium',
        possessionHome: updatedFields.possessionHome ?? 50,
        possessionAway: updatedFields.possessionAway ?? 50,
        shotsHome: updatedFields.shotsHome ?? 0,
        shotsAway: updatedFields.shotsAway ?? 0,
        shotsOnTargetHome: updatedFields.shotsOnTargetHome ?? 0,
        shotsOnTargetAway: updatedFields.shotsOnTargetAway ?? 0,
        foulsHome: updatedFields.foulsHome ?? 0,
        foulsAway: updatedFields.foulsAway ?? 0,
        events: updatedFields.events ?? [],
        weekNumber: updatedFields.weekNumber ?? 1,
        matchType: updatedFields.matchType || 'Regular',
        status: updatedFields.status || 'scheduled',
        matchFormat: updatedFields.matchFormat || '8v8',
        halfDurationMinutes: updatedFields.halfDurationMinutes ?? 20,
        seasonNumber: updatedFields.seasonNumber ?? currentSeasonNumber,
        ...updatedFields,
      };
      return [...prev, newMatch];
    });

    // Save updated match fields safely to Cloud Firestore
    saveMatchToFirestore(matchId, { id: matchId, ...updatedFields });

    // Also update current open match modal if active
    if (selectedMatchForModal && selectedMatchForModal.id === matchId) {
      setSelectedMatchForModal((prev) => (prev ? { ...prev, ...updatedFields, id: matchId } : null));
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    setMatches((prev) => prev.filter((m) => m.id !== matchId));
    await deleteMatchFromFirestore(matchId);
    if (selectedMatchForModal && selectedMatchForModal.id === matchId) {
      setSelectedMatchForModal(null);
    }
  };

  // Update Roster Admin with automatic multi-component & Firestore lineup sync
  const handleUpdateRoster = (teamId: string, updatedRoster: Player[]) => {
    // 1. Update teams state
    setTeams((prev) =>
      prev.map((t) => (t.id === teamId ? { ...t, roster: updatedRoster, squadCount: updatedRoster.length } : t))
    );

    // 2. Save updated team roster to Firestore
    saveTeamRosterToFirestore(teamId, updatedRoster);

    // 3. Automatically clean up deleted player IDs from all matches involving this team
    const validPlayerIds = new Set(updatedRoster.map((p) => p.id));
    setMatches((prevMatches) => {
      let matchesChanged = false;
      const nextMatches = prevMatches.map((m) => {
        if (m.homeTeamId !== teamId && m.awayTeamId !== teamId) return m;

        const isHome = m.homeTeamId === teamId;
        const startingKey = isHome ? 'homeStartingPlayerIds' : 'awayStartingPlayerIds';
        const subKey = isHome ? 'homeSubstitutePlayerIds' : 'awaySubstitutePlayerIds';

        const currentStart = m[startingKey] || [];
        const currentSub = m[subKey] || [];

        const cleanStart = currentStart.filter((id) => validPlayerIds.has(id));
        const cleanSub = currentSub.filter((id) => validPlayerIds.has(id));

        if (cleanStart.length !== currentStart.length || cleanSub.length !== currentSub.length) {
          matchesChanged = true;
          const updatedMatch = {
            ...m,
            [startingKey]: cleanStart,
            [subKey]: cleanSub,
          };
          saveMatchToFirestore(m.id, {
            [startingKey]: cleanStart,
            [subKey]: cleanSub,
          });
          return updatedMatch;
        }

        return m;
      });

      return matchesChanged ? nextMatches : prevMatches;
    });

    // 4. Sync active player profile overlay if open
    if (selectedPlayerForProfile) {
      const updatedP = updatedRoster.find((p) => p.id === selectedPlayerForProfile.id);
      if (updatedP) {
        setSelectedPlayerForProfile(updatedP);
      }
    }

    if (selectedTeamForPlayer && selectedTeamForPlayer.id === teamId) {
      setSelectedTeamForPlayer((prev) => (prev ? { ...prev, roster: updatedRoster, squadCount: updatedRoster.length } : null));
    }

    // 5. Sync active open match modal if viewing live fixture
    if (selectedMatchForModal && (selectedMatchForModal.homeTeamId === teamId || selectedMatchForModal.awayTeamId === teamId)) {
      setSelectedMatchForModal((prev) => {
        if (!prev) return null;
        const isHome = prev.homeTeamId === teamId;
        const startingKey = isHome ? 'homeStartingPlayerIds' : 'awayStartingPlayerIds';
        const subKey = isHome ? 'homeSubstitutePlayerIds' : 'awaySubstitutePlayerIds';
        const currentStart = prev[startingKey] || [];
        const currentSub = prev[subKey] || [];

        return {
          ...prev,
          [startingKey]: currentStart.filter((id) => validPlayerIds.has(id)),
          [subKey]: currentSub.filter((id) => validPlayerIds.has(id)),
        };
      });
    }
  };

  // Update Club Details (motto, manager, head coach, bio, etc.)
  const handleUpdateTeamDetails = (teamId: string, details: Partial<Team>) => {
    setTeams((prev) =>
      prev.map((t) => (t.id === teamId ? { ...t, ...details } : t))
    );
    saveTeamToFirestore(teamId, details);
  };

  // Web Audio Whistle / Crowd Sound Effect
  const playWhistleSound = () => {
    if (!isSoundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();

      // High-pitched whistle oscillator
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(2800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(3200, ctx.currentTime + 0.1);

      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } catch (e) {
      // Audio context fallback
    }
  };

  return (
    <IPhoneFrame enabled={isIPhoneFrame}>
      {/* 3D WebGL Background Canvas (renders soccer field for State 2 and beyond) */}
      <ThreeSoccerCanvas
        scrollState={scrollState}
        scrollProgress={scrollProgress}
        cinematicTrigger={cinematicTrigger}
      />

      {/* State 1 Hero Video Background Loop (fades out smoothly when scrolling to State 2+) */}
      <div
        className={`fixed inset-0 w-full h-full overflow-hidden bg-[#05080c] transition-all duration-700 ease-in-out pointer-events-none transform-gpu ${
          scrollState === 1 ? 'opacity-100 visible z-[1]' : 'opacity-0 invisible z-[-1]'
        }`}
      >
        {/* High-Tech Ambient Stadium Backdrop Fallback (shows when video is paused/blocked by iOS Low Power Mode) */}
        <div 
          className="absolute inset-0 bg-[#05080c] bg-gradient-to-b from-[#09131d] via-[#05080c] to-[#08111a]"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[35rem] h-[35rem] bg-[#4C787E]/20 rounded-full blur-[140px] pointer-events-none" />
          <div className="absolute bottom-1/4 left-1/2 -translate-x-1/2 w-[35rem] h-[35rem] bg-[#B7CEEC]/10 rounded-full blur-[140px] pointer-events-none" />
        </div>

        {/* Dynamic Hero Media (Video or Image Array) */}
        {(() => {
          // Backward compatibility check for old config vs new array format
          let currentMedia;
          if (appConfig?.heroMedia && appConfig.heroMedia.length > 0) {
            currentMedia = appConfig.heroMedia[currentHeroIndex] || appConfig.heroMedia[0];
          } else {
            currentMedia = {
              url: appConfig?.heroMediaUrl || "https://res.cloudinary.com/s87ouqnz/video/upload/v1785915477/Change_the_player_s_jersey_to_jiveo0.mp4",
              type: appConfig?.heroMediaType || 'video'
            };
          }

          return currentMedia.type === 'image' ? (
            <div 
              key={currentMedia.url} // Force re-render for smooth transition
              className="absolute inset-0 w-full h-full bg-center bg-cover bg-no-repeat transition-opacity duration-700 opacity-100 animate-in fade-in"
              style={{ backgroundImage: `url(${currentMedia.url})` }}
            />
          ) : (
            <video
              key={currentMedia.url} // Force new video element on url change
              ref={heroVideoRef}
              className={`absolute inset-0 w-full h-full object-cover min-w-full min-h-full will-change-transform transform-gpu transition-opacity duration-700 ${
                isVideoPlaying ? 'opacity-100' : 'opacity-0'
              } animate-in fade-in`}
              autoPlay
              loop
              muted
              playsInline
              controls={false}
              preload="auto"
              onPlay={() => setIsVideoPlaying(true)}
              onPause={() => setIsVideoPlaying(false)}
              onCanPlay={attemptPlayHeroVideo}
              onLoadedData={attemptPlayHeroVideo}
              src={currentMedia.url}
            />
          );
        })()}

        {/* Dark Contrast Overlay for hero text readability */}
        <div 
          className="absolute inset-0 bg-gradient-to-b from-[#05080c]/65 via-[#05080c]/40 to-[#05080c]/80 backdrop-blur-[0.5px]" 
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        />
      </div>

      {/* Top Corner 3-Dot Hidden Navigation Menu & Slide-out Drawer */}
      <SlideOutMenu
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        onToggle={() => setIsMenuOpen((prev) => !prev)}
        scrollState={scrollState}
        onSelectState={handleJumpToState}
        teams={teams}
        activeAdminTeamId={activeAdminTeamId}
        onSelectAdminTeam={(teamId) => {
          setActiveAdminTeamId(teamId);
          const t = teams.find((x) => x.id === teamId);
          if (t) handleSelectClubCinematic(t);
        }}
        isIPhoneFrame={isIPhoneFrame}
        onToggleIPhoneFrame={() => setIsIPhoneFrame((prev) => !prev)}
        isSoundEnabled={isSoundEnabled}
        onToggleSound={() => setIsSoundEnabled((prev) => !prev)}
        notificationCount={notifications.length}
        onOpenNotifications={() => setIsMenuOpen(true)}
        onOpenAdminPortal={(mode) => {
          setAdminPortalMode(mode);
          setIsAdminPortalOpen(true);
        }}/>



      {/* Global Push Notification Permission Prompt */}
      <PushNotificationPrompt />

      {/* Scrollable Container with the 5 Sequential States */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto scroll-smooth snap-y snap-mandatory relative z-10 custom-scrollbar"
      >
        {/* State 1: Opening Hero Screen */}
        <div className="section-container relative snap-start snap-always w-full min-h-[100dvh]">
          <State1Hero 
            onNext={() => handleJumpToState(2)} 
            onJumpToState={handleJumpToState} 
            championData={appConfig?.seasonChampion}
            onOpenCelebration={() => {
              const activeCupFinal = displayMatches.find((m) => (m.isFinished || m.status === 'ended') && (m.id === 'FIX-007' || m.matchType === 'Finals' || m.matchType === 'Super Cup Final' || m.id.endsWith('-FINAL'))) || displayMatches.find((m) => m.id === 'FIX-007') || displayMatches[0];
              setCelebrationMatch(activeCupFinal || null);
            }}
          />
        </div>

        {/* State 2: Official Leaderboards (Standings & Cup Brackets) */}
        <div className="snap-start min-h-full">
          <State3Standings
            teams={displayTeams}
            matches={displayMatches}
            specialTournaments={specialTournaments}
            activeSeasonId={activeSeasonId}
            onSelectSeasonId={handleSelectSeasonId}
            onNext={() => handleJumpToState(3)}
            onSelectTeam={(team) => {
              handleSelectClubCinematic(team);
              if (activeAdminTeamId === team.id) {
                setSelectedTeamTeamForAdminModal(team);
              }
            }}
            onSelectPlayer={handleSelectPlayer}
            onOpenMatchModal={(match) => setSelectedMatchForModal(match)}
            onDeleteSpecialTournament={handleDeleteSpecialTournament}
            onCreateSpecialTournament={handleCreateSpecialTournament}
          />
        </div>

        {/* State 3: Live Action & Fixtures */}
        <div className="snap-start min-h-full">
          <State5LiveAction
            matches={displayMatches}
            teams={displayTeams}
            specialTournaments={specialTournaments}
            activeSeasonId={activeSeasonId}
            onSelectSeasonId={handleSelectSeasonId}
            onOpenMatchModal={(match) => setSelectedMatchForModal(match)}
            onSendPushNotification={handleSendPushNotification}
            onNext={() => handleJumpToState(4)}
            onSelectTeam={handleSelectClubCinematic}
          />
        </div>

        {/* State 4: Match Venue / Stadium */}
        <div className="snap-start min-h-full">
          <State2Stadium
            onNext={() => handleJumpToState(5)}
            isSoundEnabled={isSoundEnabled}
            onToggleSound={() => setIsSoundEnabled((prev) => !prev)}
          />
        </div>

        {/* State 5: Participating Clubs & Rosters */}
        <div className="snap-start min-h-full">
          <State4TopClubs
            teams={displayTeams}
            matches={displayMatches}
            specialTournaments={specialTournaments}
            activeSeasonId={activeSeasonId}
            onSelectSeasonId={handleSelectSeasonId}
            onNext={() => handleJumpToState(1)}
            onOpenAdmin={(team) => {
              if (activeAdminTeamId !== team.id && activeAdminTeamId !== 'all' && activeAdminTeamId !== 'league_commish') {
                setActiveAdminTeamId('');
              }
              setSelectedTeamTeamForAdminModal(team);
            }}
            onSelectTeam={(team) => {
              handleSelectClubCinematic(team);
            }}
            onSelectPlayer={handleSelectPlayer}
          />
        </div>
      </div>

      {/* Modals */}
      <CinematicClubModal
        team={
          selectedClubForCinematic
            ? displayTeams.find((t) => t.id === selectedClubForCinematic.id) || selectedClubForCinematic
            : null
        }
        allTeams={displayTeams}
        onClose={() => setSelectedClubForCinematic(null)}
        onSelectPlayer={handleSelectPlayer}
        onOpenAdmin={(team) => {
          setActiveAdminTeamId(team.id);
          setSelectedTeamTeamForAdminModal(team);
        }}
        onTriggerCinematic3D={() => setCinematicTrigger((prev) => prev + 1)}
        isSoundEnabled={isSoundEnabled}
      />

      <LiveMatchModal
        match={selectedMatchForModal}
        onClose={() => setSelectedMatchForModal(null)}
        teams={displayTeams}
        allMatches={displayMatches}
        activeAdminTeamId={activeAdminTeamId}
        onUpdateMatchScore={handleUpdateMatchScore}
        onSendPushNotification={handleSendPushNotification}
        onSelectPlayer={handleSelectPlayer}
      />

      <TeamAdminModal
        team={selectedTeamForAdminModal}
        onClose={() => setSelectedTeamTeamForAdminModal(null)}
        onUpdateRoster={handleUpdateRoster}
        onUpdateTeamDetails={handleUpdateTeamDetails}
        onSelectPlayer={handleSelectPlayer}
        activeAdminTeamId={activeAdminTeamId}
        isCommish={activeAdminTeamId === 'all' || activeAdminTeamId === 'league_commish'}
        onSelectAdminTeam={(teamId) => setActiveAdminTeamId(teamId)}
      />

      <AdminPortalModal
        mode={adminPortalMode}
        isOpen={isAdminPortalOpen}
        onClose={() => setIsAdminPortalOpen(false)}
        teams={displayTeams}
        matches={displayMatches}
        notifications={notifications}
        specialTournaments={specialTournaments}
        onUpdateRoster={handleUpdateRoster}
        onUpdateTeamDetails={handleUpdateTeamDetails}
        onUpdateMatchScore={handleUpdateMatchScore}
        onUpdateFullMatch={handleUpdateFullMatch}
        onDeleteMatch={handleDeleteMatch}
        onSendPushNotification={handleSendPushNotification}
        activeAdminTeamId={activeAdminTeamId}
        onSelectAdminTeam={(teamId) => setActiveAdminTeamId(teamId)}
        onSelectPlayer={handleSelectPlayer}
        onRolloverSeason={handleRolloverSeason}
        onConfirmSeasonSetup={handleConfirmSeasonSetup}
        currentSeasonNumber={currentSeasonNumber}
        onCreateSpecialTournament={handleCreateSpecialTournament}
        onDeleteSpecialTournament={handleDeleteSpecialTournament}
        onOpenChampionsCelebration={(m) => setCelebrationMatch(m)}
      />

      {/* 3D Player Profile Modal Overlay */}
      <PlayerProfileModal
        player={selectedPlayerForProfile}
        team={selectedTeamForPlayer}
        teams={displayTeams}
        onClose={() => {
          setSelectedPlayerForProfile(null);
          setSelectedTeamForPlayer(null);
        }}
        isSoundEnabled={isSoundEnabled}
        activeAdminTeamId={activeAdminTeamId}
        isCommish={activeAdminTeamId === 'all' || activeAdminTeamId === 'league_commish'}
        onUpdateRoster={handleUpdateRoster}
        specialTournaments={specialTournaments}
        matches={displayMatches}
        onSelectAdminTeam={(teamId) => setActiveAdminTeamId(teamId)}
      />

      {/* 3D Cup Champions Poster Celebration Modal */}
      {(() => {
        const activeCelebrationMatch = celebrationMatch || displayMatches.find((m) => m.id === 'FIX-007' && (m.isFinished || m.status === 'ended')) || null;
        
        let winnerTeam: Team | null = null;
        let runnerUpTeam: Team | null = null;

        if (activeCelebrationMatch) {
          const homeTeamObj = teams.find((t) => t.id === activeCelebrationMatch.homeTeamId);
          const awayTeamObj = teams.find((t) => t.id === activeCelebrationMatch.awayTeamId);

          if (activeCelebrationMatch.homeScore > activeCelebrationMatch.awayScore) {
            winnerTeam = homeTeamObj || null;
            runnerUpTeam = awayTeamObj || null;
          } else if (activeCelebrationMatch.awayScore > activeCelebrationMatch.homeScore) {
            winnerTeam = awayTeamObj || null;
            runnerUpTeam = homeTeamObj || null;
          } else if ((activeCelebrationMatch.homePenalties ?? 0) >= (activeCelebrationMatch.awayPenalties ?? 0)) {
            winnerTeam = homeTeamObj || null;
            runnerUpTeam = awayTeamObj || null;
          } else {
            winnerTeam = awayTeamObj || null;
            runnerUpTeam = homeTeamObj || null;
          }
        }

        return (
          <CupChampionsCelebrationModal
            isOpen={!!celebrationMatch}
            onClose={() => setCelebrationMatch(null)}
            match={activeCelebrationMatch}
            winnerTeam={winnerTeam}
            runnerUpTeam={runnerUpTeam}
            tournamentTitle={activeCelebrationMatch?.tournamentName || 'DASHAIN CUP 2026'}
            videoUrl={appConfig?.heroMediaUrl || undefined}
            onNavigateToBrackets={() => handleJumpToState(2)}
          />
        );
      })()}
    </IPhoneFrame>
  );
}
