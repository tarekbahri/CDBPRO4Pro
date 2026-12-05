import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Home } from 'lucide-react';
import { AmbientBuilderAudio } from './audio/AmbientBuilderAudio';
import { AudioEngine } from './audio/AudioEngine';
import {
  clampAmbientVolume,
  loadAppAudioSettings,
  saveAppAudioSettings,
  shouldAmbientPlay,
  type AppAudioSettings,
} from './audio/appAudioSettings';
import { playWelcomeIntro } from './audio/welcomeAudio';
import { AppSettingsDrawer, type AppSettingsTab } from './components/AppSettingsDrawer';
import { BuilderOverlay } from './components/BuilderOverlay';
import { CameraBar } from './components/CameraBar';
import { CinemaPathPanel } from './components/CinemaPathPanel';
import { DualScreenModal } from './components/DualScreenModal';
import { FxRigSetupOverlay } from './components/FxRigSetupOverlay';
import { HomeDashboardModal } from './components/HomeDashboardModal';
import { IntroSplashScreen } from './components/IntroSplashScreen';
import { LiveConsoleDeck } from './components/LiveConsoleDeck';
import {
  ProjectManagerModal,
  type ProjectModalTab,
} from './components/ProjectManagerModal';
import { StageSetsModal } from './components/StageSetsModal';
import { TopBar } from './components/TopBar';
import { useI18n } from './i18n/I18nContext';
import { useWakeLock } from './hooks/useWakeLock';
import {
  applyAppThemeToDocument,
  loadStoredAppTheme,
  normalizeAppTheme,
  saveStoredAppTheme,
  type AppThemeId,
} from './theme/appTheme';
import { decodeStageShareHash, encodeStageShareHash } from './utils/stageShare';
import { LedMediaManager } from './stage/LedMediaManager';
import {
  DUAL_MEDIA_CHUNK_BYTES,
  computeMediaChunkCount,
  formatMediaFileSize,
  inferVideoMimeType,
} from './utils/ledMediaHelpers';
import { StageCanvas } from './stage/StageCanvas';
import {
  createDefaultCinemaPath,
  normalizeCinemaPath,
  type CinemaPathConfig,
} from './stage/cinemaPath';
import {
  buildCustomStageSetExportPayload,
  buildStageTemplateExportPayload,
  deleteCustomStageSet,
  exportStageSetJsonFile,
  instantiateCustomStageSet,
  instantiateStageTemplate,
  loadCustomStageSets,
  parseAndValidateStageSetJson,
  upsertCustomStageSet,
  type CustomStageSet,
  type StageTemplateId,
} from './stage/stageTemplates';
import {
  CUES_STORAGE_KEY,
  applyCueToConsolePatch,
  captureCueSnapshot,
  loadSavedCues,
  resolveEffectiveCalibration,
} from './stage/calibration';
import { findMirroredBlockIds } from './stage/fxSetupHelpers';
import { getBlockDimensions } from './stage/fixtureBuilders';
import { exportProjectSourceZip } from './utils/exportSourceZip';
import {
  createProjectId,
  deleteSavedProject,
  exportProjectJsonFile,
  getStoredActiveProjectId,
  loadSavedProjects,
  normalizeSavedProject,
  parseImportedProjectJson,
  setStoredActiveProjectId,
  upsertSavedProject,
} from './utils/projectStorage';
import {
  enterLiveScreenMode,
  exitLiveScreenMode,
  shouldShowStandaloneLiveMode,
} from './utils/liveScreenMode';
import {
  DualScreenPeerManager,
  type DualConnectionStatus,
  type DualScreenRole,
  type DualSyncMessage,
} from './sync/DualScreenPeer';
import { VjStreamPeerManager } from './sync/VjStreamPeer';
import {
  CONTROL_HUB_PRESETS,
  GRID_HALF_EXTENT,
  isCalibratableType,
  isControlSystemType,
  isCrowdBlockType,
  type AppMode,
  type AudioMetrics,
  type AudioStatus,
  type BlockType,
  type CameraPresetId,
  type ConsoleState,
  type ControlSystemId,
  type ControllerSoundOutput,
  type CueSnapshot,
  type DmxGroupId,
  type FixtureCalibration,
  type LaserGroupOverride,
  type LedMediaState,
  type LedWallConfig,
  type PitchFlipMode,
  type ProLaserModelId,
  type SavedStageProject,
  type StageBlockConfig,
  type VjStreamStatus,
  type TrussConfig,
  type VoxelBlock,
} from './types/stage';

export default function App() {
  const { t } = useI18n();
  const isAutostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);
  const [showIntro, setShowIntro] = useState<boolean>(() => !isAutostart);
  const [introFading, setIntroFading] = useState<boolean>(false);
  const [appAudioSettings, setAppAudioSettings] = useState<AppAudioSettings>(() =>
    loadAppAudioSettings()
  );
  const [homeDashboardOpen, setHomeDashboardOpen] = useState<boolean>(() => !isAutostart);
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<AppSettingsTab>('general');
  const [mode, setMode] = useState<AppMode>('builder');
  const [blocks, setBlocks] = useState<VoxelBlock[]>([]);
  const [undoStack, setUndoStack] = useState<VoxelBlock[][]>([]);
  const [redoStack, setRedoStack] = useState<VoxelBlock[][]>([]);
  const [selectedBlockType, setSelectedBlockType] = useState<BlockType>('stage_block');
  const [stageConfig, setStageConfig] = useState<StageBlockConfig>({
    shape: 'cube',
    scaleW: 2,
    scaleH: 1,
  });
  const [ledConfig, setLedConfig] = useState<LedWallConfig>({
    width: 4,
    height: 2,
    useMedia: false,
    videoPlaying: true,
    mappingMode: 'unified',
  });
  const [trussConfig, setTrussConfig] = useState<TrussConfig>({
    subType: 'truss_vertical',
    spanLength: 2,
    whiteCanopy: true,
  });
  const [workLightEnabled, setWorkLightEnabled] = useState<boolean>(true);
  const [smartSnapEnabled, setSmartSnapEnabled] = useState<boolean>(true);
  const [ledMediaState, setLedMediaState] = useState<LedMediaState>({
    kind: 'none',
    name: '',
    useMedia: false,
    error: null,
  });
  const [audioStatus, setAudioStatus] = useState<AudioStatus>({
    source: 'none',
    isPlaying: false,
    trackName: '',
    error: null,
  });
  const [soundOutput, setSoundOutput] = useState<ControllerSoundOutput>('display');
  const [playbackProgress, setPlaybackProgress] = useState<{ currentTime: number; duration: number }>({
    currentTime: 0,
    duration: 0,
  });
  const [stageAudioUnmuted, setStageAudioUnmuted] = useState<boolean>(false);

  const [buildRotY, setBuildRotY] = useState<number>(0);
  const [buildPitchFlip, setBuildPitchFlip] = useState<PitchFlipMode>('upright');
  const [eraserMode, setEraserMode] = useState<boolean>(false);
  const [selectMode, setSelectMode] = useState<boolean>(false);
  const [selectedBlockIds, setSelectedBlockIds] = useState<string[]>([]);
  const [selectedFxBlockId, setSelectedFxBlockId] = useState<string | null>(null);
  const [selectedFxModelType, setSelectedFxModelType] = useState<BlockType>('kvant_spectrum');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [activeCamPreset, setActiveCamPreset] = useState<CameraPresetId>('front');
  const [cameraPresetRequest, setCameraPresetRequest] = useState<{
    id: CameraPresetId;
    seq: number;
  } | null>(null);

  // Lights OFF by default (masterPower: false = Blackout until user activates POWER ON)
  const [consoleState, setConsoleState] = useState<ConsoleState>(() => ({
    masterPower: false,
    activeGroups: {
      allLasers: true,
      ivlCurtains: true,
      skyLasers: true,
      beamBars: true,
      movingHeads: true,
      ledWall: true,
    },
    dmxGroups: {
      A: true,
      B: true,
      C: true,
      D: true,
    },
    laserPattern: 'fan',
    movementPreset: 'sweep',
    masterDimmer: 0.9,
    manualTiltHeight: 0.48,
    beamSpread: 0.5,
    patternRotate: 0.0,
    movementSpeed: 0.45,
    hazeDensity: 0.42,
    bpm: 128,
    bloomStrength: 0.45,
    beamZoom: 1.0,
    ivlCurtainTilt: 0.15,
    ledBrightness: 1.0,
    colorPalette: 'cyan',
    customColor: '#00f0ff',
    secondaryCustomColor: '#ff1ead',
    dualColorSplit: false,
    rainbowSpeed: 1.0,
    laserColorPalette: 'cyber_cyan',
    laserDualSplit: false,
    lightColorPalette: 'pure_white',
    ledColorPalette: 'original',
    logoLasText: 'BEYOND3D',
    laserGroups: {},
    modelCalibrations: {},
    savedCues: loadSavedCues(),
    activeCueId: null,
    moverPanOffset: 0,
    moverTiltOffset: 0,
    manualTiltHold: false,
    verticalSweep: false,
    horizontalPanScan: true,
    beamTwist: false,
    prismGobo: false,
    chopShutter: false,
    cinemaOrbit: false,
    cinemaPath: createDefaultCinemaPath(),
    laserOverdriveHold: false,
    manualBlinderHold: false,
    manualStrobeHold: false,
    cryoBurst: false,
    sparksBurst: false,
    flamesBurst: false,
    flameCannonHold: false,
    megaSmokeActive: false,
    fireworksSeq: 0,
    fakeoutHold: false,
    momentaryBlackoutHold: false,
    bassShakeEnabled: true,
    ledBrandBanner: true,
    activeControlMode: null,
    calibrationPreview: false,
    heavyDropSeq: 0,
    activeCamPreset: 'front',
    camPresetSeq: 0,
    tiltBeatAutoActive: false,
    tiltBeatBpm: 150,
    tiltKickSnareHold: false,
    beatSensitivity: 0.65,
    kickSyncEnabled: false,
    snareSyncEnabled: false,
    verticalTiltRange: 0.35,
    audioSyncOffsetMs: 0,
    autoDjEnabled: false,
    autoDjSensitivity: 0.65,
    autoDjDropMacrosEnabled: true,
    autoDjDetectedBpm: 0,
    mirrorRigEditing: false,
    laserSafetyEnabled: true,
    laserSafetyHeight: 1.8,
    laserOcclusion: true,
    floorPreset: (() => {
      try {
        return (localStorage.getItem('beyond3d_floor_preset') as ConsoleState['floorPreset']) || 'arena_marley';
      } catch {
        return 'arena_marley';
      }
    })(),
    skyMood: (() => {
      try {
        return (localStorage.getItem('beyond3d_sky_mood') as ConsoleState['skyMood']) || 'night';
      } catch {
        return 'night';
      }
    })(),
    venueSurrounding: (() => {
      try {
        return (
          (localStorage.getItem('beyond3d_venue_surrounding') as ConsoleState['venueSurrounding']) ||
          'none'
        );
      } catch {
        return 'none';
      }
    })(),
    timeOfDay: 1,
    autoSunsetCycle: false,
    wristbandMode: 'off',
    goboPattern: 'none',
    waterfallPyroActive: false,
    streamersSeq: 0,
    arenaBalloonsActive: false,
    kineticWaveActive: false,
    projectionMapping: false,
    multiCamAuto: false,
    fpvDroneCam: false,
    spatialAudioEnabled: false,
  }));

  const [hudHidden, setHudHidden] = useState<boolean>(false);
  const [appTheme, setAppTheme] = useState<AppThemeId>(() => loadStoredAppTheme());
  const [shareCopied, setShareCopied] = useState<boolean>(false);

  useEffect(() => {
    applyAppThemeToDocument(appTheme);
    saveStoredAppTheme(appTheme);
  }, [appTheme]);

  const handleChangeAppTheme = useCallback((next: AppThemeId) => {
    setAppTheme(normalizeAppTheme(next));
  }, []);

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState<boolean>(true);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const audioEngine = useMemo(() => new AudioEngine(), []);
  const ambientAudio = useMemo(() => new AmbientBuilderAudio(), []);
  const ledMediaManager = useMemo(() => new LedMediaManager(), []);
  const welcomeTriggeredRef = useRef<boolean>(false);
  const blockSeqRef = useRef(1);
  const statusTimerRef = useRef<number | null>(null);
  const autoDropReleaseTimerRef = useRef<number | null>(null);
  const autoDropStrobeTimerRef = useRef<number | null>(null);
  const lastAutoDropAtRef = useRef<number>(0);
  const lastBpmUiCommitAtRef = useRef<number>(0);
  const noopAudioFrame = useCallback((_metrics: AudioMetrics) => {}, []);

  // Keep screen awake during active sessions (critical for mobile Stage Display & Controller)
  useWakeLock(true);

  // Dual-Screen PeerJS remote sync state
  const [dualRole, setDualRole] = useState<DualScreenRole>('none');
  const [dualStatus, setDualStatus] = useState<DualConnectionStatus>('idle');
  const [dualRoomCode, setDualRoomCode] = useState<string>('');
  const [dualError, setDualError] = useState<string | null>(null);
  const [dualModalOpen, setDualModalOpen] = useState<boolean>(false);
  const [badgeFaded, setBadgeFaded] = useState<boolean>(false);
  const [cleanCinemaMode, setCleanCinemaMode] = useState<boolean>(false);
  const [isPackagingZip, setIsPackagingZip] = useState<boolean>(false);

  // Live External VJ Stream (PeerJS 4-digit link -> LED Video Wall VideoTexture)
  const [vjStreamStatus, setVjStreamStatus] = useState<VjStreamStatus>('idle');
  const [vjStreamCode, setVjStreamCode] = useState<string>('');
  const [vjStreamError, setVjStreamError] = useState<string | null>(null);

  // Project Manager state (Multi-session localStorage + JSON export/import)
  const [savedProjects, setSavedProjects] = useState<SavedStageProject[]>(() => loadSavedProjects());
  const [customStageSets, setCustomStageSets] = useState<CustomStageSet[]>(() =>
    loadCustomStageSets()
  );
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() =>
    getStoredActiveProjectId()
  );
  const [projectModalOpen, setProjectModalOpen] = useState<boolean>(false);
  const [projectModalTab, setProjectModalTab] = useState<ProjectModalTab>('save');
  const [stageSetsModalOpen, setStageSetsModalOpen] = useState<boolean>(false);
  const [camPathModalOpen, setCamPathModalOpen] = useState<boolean>(false);

  const remoteAudioRef = useRef<{ metrics: AudioMetrics; receivedAt: number } | null>(null);
  const remoteBeatTriggerRef = useRef<{ kickSeq: number; snareSeq: number }>({
    kickSeq: 0,
    snareSeq: 0,
  });
  const remoteAudioElRef = useRef<HTMLAudioElement | null>(null);
  const remoteAudioStreamRef = useRef<MediaStream | null>(null);
  const soundOutputRef = useRef<ControllerSoundOutput>(soundOutput);
  const stageAudioUnmutedRef = useRef<boolean>(stageAudioUnmuted);
  soundOutputRef.current = soundOutput;
  stageAudioUnmutedRef.current = stageAudioUnmuted;
  const blocksRef = useRef(blocks);
  const consoleStateRef = useRef(consoleState);
  const liveConsoleRef = useRef<ConsoleState>(consoleState);
  const stageConfigRef = useRef(stageConfig);
  const ledConfigRef = useRef(ledConfig);
  const trussConfigRef = useRef(trussConfig);
  const savedProjectsRef = useRef(savedProjects);
  const activeProjectIdRef = useRef(activeProjectId);
  const dualRoleRef = useRef(dualRole);
  const dualStatusRef = useRef(dualStatus);
  const livePatchQueueRef = useRef<Partial<ConsoleState>>({});
  const reactCommitTimerRef = useRef<number | null>(null);
  const peerSyncTimerRef = useRef<number | null>(null);
  const lastPeerSentAtRef = useRef<number>(0);

  blocksRef.current = blocks;
  consoleStateRef.current = consoleState;
  stageConfigRef.current = stageConfig;
  ledConfigRef.current = ledConfig;
  trussConfigRef.current = trussConfig;
  savedProjectsRef.current = savedProjects;
  activeProjectIdRef.current = activeProjectId;
  dualRoleRef.current = dualRole;
  dualStatusRef.current = dualStatus;

  const peerManagerRef = useRef<DualScreenPeerManager | null>(null);
  if (!peerManagerRef.current) {
    peerManagerRef.current = new DualScreenPeerManager({
      onStatusChange: () => {},
      onMessage: () => {},
      onPeerConnected: () => {},
      onPeerDisconnected: () => {},
    });
  }

  const vjPeerManagerRef = useRef<VjStreamPeerManager | null>(null);
  const incomingMediaChunksRef = useRef<{
    transferId: string;
    name: string;
    mimeType: string;
    totalChunks: number;
    parts: ArrayBuffer[];
  } | null>(null);
  if (!vjPeerManagerRef.current) {
    vjPeerManagerRef.current = new VjStreamPeerManager({
      onStatusChange: () => {},
      onVideoStream: () => {},
    });
  }

  const flashStatus = useCallback((msg: string, durationMs = 2600) => {
    setStatusMessage(msg);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMessage(null), durationMs);
  }, []);

  useEffect(() => {
    const manager = peerManagerRef.current!;
    manager.updateCallbacks({
      onStatusChange: (status, roomCode, error) => {
        setDualRole(manager.getRole());
        setDualStatus(status);
        setDualRoomCode(roomCode);
        setDualError(error);
      },
      onPeerConnected: () => {
        const role = manager.getRole();
        setDualModalOpen(false);
        if (role === 'controller') {
          setMode('console');
          const cleanConsole: ConsoleState = {
            ...liveConsoleRef.current,
            calibrationPreview: false,
          };
          liveConsoleRef.current = cleanConsole;
          setConsoleState(cleanConsole);
          audioEngine.setLocalMuted(soundOutputRef.current === 'display');
          manager.send({ type: 'REQUEST_STATE' });
          const src = audioEngine.getSource();
          if (src === 'file' || src === 'synth' || src === 'mic') {
            const stream = audioEngine.getOutboundStream();
            if (stream) manager.startAudioCall(stream);
          }
          flashStatus('Linked to Stage Display');
        } else if (role === 'display') {
          flashStatus('Controller linked');
        }
      },
      onPeerDisconnected: () => {
        remoteAudioRef.current = null;
        remoteAudioStreamRef.current = null;
        audioEngine.detachRemoteStream();
        if (remoteAudioElRef.current) {
          remoteAudioElRef.current.srcObject = null;
        }
      },
      onRemoteAudioStream: (stream) => {
        remoteAudioStreamRef.current = stream;
        if (stream) {
          audioEngine.attachRemoteStream(stream);
          const el = remoteAudioElRef.current;
          if (el) {
            el.srcObject = stream;
            (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
            el.setAttribute('playsinline', 'true');
            el.autoplay = true;
            el.volume = 1;
            if (stageAudioUnmutedRef.current) {
              el.muted = false;
              void el.play().catch(() => {});
            } else {
              el.muted = false;
              void el.play().catch(() => {
                el.muted = true;
                void el.play().catch(() => {});
              });
            }
          }
        } else {
          audioEngine.detachRemoteStream();
          if (remoteAudioElRef.current) {
            remoteAudioElRef.current.srcObject = null;
          }
        }
      },
      onMessage: (msg: DualSyncMessage) => {
        switch (msg.type) {
          case 'SYNC_STATE': {
            if (Array.isArray(msg.blocks)) {
              if (
                manager.getRole() === 'controller' &&
                msg.blocks.length === 0 &&
                blocksRef.current.length > 0
              ) {
                manager.send({
                  type: 'SYNC_STATE',
                  blocks: blocksRef.current,
                  consoleState: liveConsoleRef.current,
                  ledConfig: ledConfigRef.current,
                });
                break;
              }
              setBlocks(msg.blocks);
            }
            if (reactCommitTimerRef.current) {
              window.clearTimeout(reactCommitTimerRef.current);
              reactCommitTimerRef.current = null;
            }
            setConsoleState((prev) => {
              const next: ConsoleState = {
                ...prev,
                ...msg.consoleState,
                activeGroups: msg.consoleState.activeGroups ?? prev.activeGroups,
                dmxGroups: msg.consoleState.dmxGroups ?? prev.dmxGroups,
                modelCalibrations: msg.consoleState.modelCalibrations ?? prev.modelCalibrations,
                savedCues: msg.consoleState.savedCues ?? prev.savedCues,
              };
              liveConsoleRef.current = next;
              return next;
            });
            setLedConfig((prev) => ({ ...prev, ...msg.ledConfig }));
            break;
          }
          case 'BLOCKS_SYNC': {
            if (Array.isArray(msg.blocks)) {
              setBlocks(msg.blocks);
            }
            break;
          }
          case 'REQUEST_STATE': {
            manager.send({
              type: 'SYNC_STATE',
              blocks: blocksRef.current,
              consoleState: liveConsoleRef.current,
              ledConfig: ledConfigRef.current,
            });
            if (manager.getRole() === 'display') {
              const activeSaved = activeProjectIdRef.current
                ? savedProjectsRef.current.find((p) => p.id === activeProjectIdRef.current)
                : undefined;
              const targetProject =
                blocksRef.current.length > 0
                  ? {
                      version: 1 as const,
                      id: activeSaved?.id ?? activeProjectIdRef.current ?? createProjectId(),
                      name: activeSaved?.name || 'Stage Display Custom Build',
                      updatedAt: activeSaved?.updatedAt ?? Date.now(),
                      blocks: blocksRef.current,
                      stageConfig: stageConfigRef.current,
                      ledConfig: ledConfigRef.current,
                      trussConfig: trussConfigRef.current,
                      modelCalibrations: liveConsoleRef.current.modelCalibrations ?? {},
                      laserGroups: liveConsoleRef.current.laserGroups ?? {},
                      logoLasText: liveConsoleRef.current.logoLasText || 'BEYOND3D',
                      savedCues: liveConsoleRef.current.savedCues ?? [],
                      activeControlMode: liveConsoleRef.current.activeControlMode ?? null,
                    }
                  : activeSaved ?? savedProjectsRef.current[0];
              if (targetProject && targetProject.blocks.length > 0) {
                manager.send({
                  type: 'STAGE_PROJECT_SYNC',
                  project: targetProject,
                  sourceRole: 'display',
                  autoApply: blocksRef.current.length > 0,
                });
              }
            }
            break;
          }
          case 'CONSOLE_PATCH': {
            liveConsoleRef.current = { ...liveConsoleRef.current, ...msg.patch };
            setConsoleState((prev) => ({ ...prev, ...msg.patch }));
            if (msg.patch.activeCamPreset) {
              setActiveCamPreset(msg.patch.activeCamPreset);
            }
            break;
          }
          case 'CAMERA_PRESET': {
            setActiveCamPreset(msg.preset);
            setCameraPresetRequest({ id: msg.preset, seq: msg.seq });
            liveConsoleRef.current = {
              ...liveConsoleRef.current,
              cinemaOrbit: false,
              activeCamPreset: msg.preset,
              camPresetSeq: msg.seq,
            };
            setConsoleState((prev) => ({
              ...prev,
              cinemaOrbit: false,
              activeCamPreset: msg.preset,
              camPresetSeq: msg.seq,
            }));
            break;
          }
          case 'LASER_GROUP_PATCH': {
            setConsoleState((prev) => {
              const existing: LaserGroupOverride = prev.laserGroups[msg.modelId] ?? {
                enabled: true,
                colorPalette: 'inherit',
                customColor: '#00f0ff',
                pattern: 'inherit',
              };
              const next: ConsoleState = {
                ...prev,
                laserGroups: {
                  ...prev.laserGroups,
                  [msg.modelId]: { ...existing, ...msg.patch },
                },
              };
              liveConsoleRef.current = next;
              return next;
            });
            break;
          }
          case 'LED_CONFIG_PATCH': {
            setLedConfig((prev) => ({ ...prev, ...msg.patch }));
            if (msg.patch.useMedia !== undefined) {
              setLedMediaState((prev) => ({ ...prev, useMedia: msg.patch.useMedia! }));
            }
            break;
          }
          case 'LED_MEDIA_FILE': {
            const file = new File([msg.data], msg.name, { type: msg.mimeType });
            void ledMediaManager
              .loadMediaFile(file)
              .then((res) => {
                setLedConfig((prev) => ({ ...prev, useMedia: true, videoPlaying: true }));
                setLedMediaState({
                  kind: res.kind,
                  name: res.name,
                  sizeBytes: res.sizeBytes,
                  useMedia: true,
                  loading: false,
                  error: null,
                });
              })
              .catch(() => {
                // ignore malformed remote media
              });
            break;
          }
          case 'LED_MEDIA_CHUNK_START': {
            incomingMediaChunksRef.current = {
              transferId: msg.transferId,
              name: msg.name,
              mimeType: msg.mimeType,
              totalChunks: msg.totalChunks,
              parts: new Array<ArrayBuffer>(msg.totalChunks),
            };
            setLedMediaState((prev) => ({ ...prev, loading: true, error: null }));
            break;
          }
          case 'LED_MEDIA_CHUNK': {
            const cur = incomingMediaChunksRef.current;
            if (cur && cur.transferId === msg.transferId && msg.index >= 0 && msg.index < cur.totalChunks) {
              cur.parts[msg.index] = msg.data;
            }
            break;
          }
          case 'LED_MEDIA_CHUNK_END': {
            const cur = incomingMediaChunksRef.current;
            if (cur && cur.transferId === msg.transferId) {
              incomingMediaChunksRef.current = null;
              const validParts = cur.parts.filter(Boolean);
              const blob = new Blob(validParts, { type: cur.mimeType || 'video/mp4' });
              const file = new File([blob], cur.name, { type: cur.mimeType || 'video/mp4' });
              void ledMediaManager
                .loadMediaFile(file)
                .then((res) => {
                  setLedConfig((prev) => ({ ...prev, useMedia: true, videoPlaying: true }));
                  setLedMediaState({
                    kind: res.kind,
                    name: res.name,
                    sizeBytes: res.sizeBytes,
                    useMedia: true,
                    loading: false,
                    error: null,
                  });
                })
                .catch((err) => {
                  setLedMediaState((prev) => ({
                    ...prev,
                    loading: false,
                    error: err instanceof Error ? err.message : 'Remote media load failed.',
                  }));
                });
            }
            break;
          }
          case 'LED_MEDIA_CLEAR': {
            incomingMediaChunksRef.current = null;
            ledMediaManager.clearMedia();
            setLedConfig((prev) => ({ ...prev, useMedia: false }));
            setLedMediaState({
              kind: 'none',
              name: '',
              sizeBytes: 0,
              useMedia: false,
              loading: false,
              error: null,
            });
            break;
          }
          case 'AUDIO_METRICS': {
            if (
              manager.getRole() === 'display' &&
              (!audioEngine.hasLiveRemoteStream() || audioEngine.isContextSuspended())
            ) {
              remoteAudioRef.current = {
                metrics: msg.metrics,
                receivedAt: performance.now(),
              };
            }
            break;
          }
          case 'VJ_STREAM_CONNECT': {
            vjPeerManagerRef.current?.connect(msg.code);
            break;
          }
          case 'VJ_STREAM_DISCONNECT': {
            vjPeerManagerRef.current?.disconnect();
            break;
          }
          case 'VJ_STREAM_STATUS': {
            setVjStreamStatus(msg.status);
            setVjStreamCode(msg.code);
            setVjStreamError(msg.error);
            if (msg.status === 'streaming') {
              setLedConfig((prev) => ({ ...prev, useMedia: true, videoPlaying: true }));
              setLedMediaState({
                kind: 'stream',
                name: `VJ Stream #${msg.code}`,
                useMedia: true,
                error: null,
              });
            } else if (msg.status === 'idle') {
              setLedMediaState((prev) =>
                prev.kind === 'stream'
                  ? { kind: 'none', name: '', useMedia: false, error: null }
                  : prev
              );
            }
            break;
          }
          case 'STAGE_PROJECT_SYNC': {
            try {
              const incoming = normalizeSavedProject(
                {
                  ...msg.project,
                  syncedFromDisplay: msg.sourceRole === 'display',
                  syncedAt: Date.now(),
                },
                msg.project?.name || 'Synced Stage'
              );
              const updated = upsertSavedProject(incoming);
              setSavedProjects(updated);
              if (msg.autoApply !== false) {
                setBlocks(incoming.blocks);
                setStageConfig(incoming.stageConfig);
                setLedConfig(incoming.ledConfig);
                setTrussConfig(incoming.trussConfig);
                setEraserMode(false);
                setSelectMode(false);
                setSelectedBlockIds([]);
                setSelectedFxBlockId(null);
                try {
                  localStorage.setItem(CUES_STORAGE_KEY, JSON.stringify(incoming.savedCues));
                } catch {
                  // ignore quota
                }
                const nextConsole: ConsoleState = {
                  ...liveConsoleRef.current,
                  modelCalibrations: incoming.modelCalibrations ?? {},
                  laserGroups: incoming.laserGroups ?? {},
                  logoLasText: incoming.logoLasText || 'BEYOND3D',
                  savedCues: incoming.savedCues,
                  activeCueId: null,
                  activeControlMode: incoming.activeControlMode ?? null,
                };
                liveConsoleRef.current = nextConsole;
                setConsoleState(nextConsole);
                setActiveProjectId(incoming.id);
                setStoredActiveProjectId(incoming.id);
              }
              manager.send({
                type: 'STAGE_PROJECT_SYNC_ACK',
                projectId: incoming.id,
                projectName: incoming.name,
              });
              flashStatus(
                msg.sourceRole === 'display'
                  ? `Custom Stage "${incoming.name}" Synced & Saved from Stage Display`
                  : `Custom Stage "${incoming.name}" Synced & Saved`,
                3800
              );
            } catch {
              // ignore malformed project payload
            }
            break;
          }
          case 'STAGE_PROJECT_SYNC_ACK': {
            flashStatus(`Synced & saved "${msg.projectName}" on Remote`, 3200);
            break;
          }
        }
      },
    });
  }, [audioEngine, flashStatus, ledMediaManager]);

  useEffect(() => {
    const vjManager = vjPeerManagerRef.current!;
    vjManager.updateCallbacks({
      onStatusChange: (status, code, error) => {
        setVjStreamStatus(status);
        setVjStreamCode(code);
        setVjStreamError(error);
        if (dualRoleRef.current === 'display' && dualStatusRef.current === 'connected') {
          peerManagerRef.current?.send({
            type: 'VJ_STREAM_STATUS',
            status,
            code,
            error,
          });
        }
      },
      onVideoStream: (stream, code) => {
        if (stream) {
          const res = ledMediaManager.loadMediaStream(stream, `VJ Stream #${code}`);
          setLedConfig((prev) => ({ ...prev, useMedia: true, videoPlaying: true }));
          setLedMediaState({
            kind: res.kind,
            name: res.name,
            useMedia: true,
            error: null,
          });
          if (liveConsoleRef.current.ledColorPalette !== 'original') {
            liveConsoleRef.current = {
              ...liveConsoleRef.current,
              ledColorPalette: 'original',
            };
            setConsoleState((prev) => ({ ...prev, ledColorPalette: 'original' }));
          }
          flashStatus(`Live VJ Stream #${code} active`);
        } else if (ledMediaManager.getKind() === 'stream') {
          ledMediaManager.clearMedia();
          setLedConfig((prev) => ({ ...prev, useMedia: false }));
          setLedMediaState({
            kind: 'none',
            name: '',
            useMedia: false,
            error: null,
          });
        }
      },
    });
  }, [flashStatus, ledMediaManager]);

  // Keep LED Video Wall playback synchronized with ledConfig.videoPlaying
  useEffect(() => {
    ledMediaManager.setVideoPlaying(ledConfig.videoPlaying ?? true);
  }, [ledMediaManager, ledConfig.videoPlaying, ledMediaState.kind]);

  // Auto-fade the Stage Display Room Code badge 5s after connecting
  useEffect(() => {
    if (dualRole === 'display' && dualStatus === 'connected') {
      setBadgeFaded(false);
      const timer = window.setTimeout(() => setBadgeFaded(true), 5000);
      return () => window.clearTimeout(timer);
    }
    setBadgeFaded(false);
    if (dualRole !== 'display') {
      setCleanCinemaMode(false);
    }
    return undefined;
  }, [dualRole, dualStatus]);

  useEffect(() => {
    audioEngine.setBeatSensitivity(
      consoleState.autoDjSensitivity ?? consoleState.beatSensitivity ?? 0.65
    );
  }, [audioEngine, consoleState.autoDjSensitivity, consoleState.beatSensitivity]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
      if (reactCommitTimerRef.current) window.clearTimeout(reactCommitTimerRef.current);
      if (peerSyncTimerRef.current) window.clearTimeout(peerSyncTimerRef.current);
      if (autoDropReleaseTimerRef.current) window.clearTimeout(autoDropReleaseTimerRef.current);
      if (autoDropStrobeTimerRef.current) window.clearTimeout(autoDropStrobeTimerRef.current);
      peerManagerRef.current?.disconnect();
      vjPeerManagerRef.current?.disconnect();
      audioEngine.dispose();
      ambientAudio.dispose();
      ledMediaManager.dispose();
    };
  }, [audioEngine, ambientAudio, ledMediaManager]);

  // Persist audio & startup settings and keep ambient synth volume synchronized
  useEffect(() => {
    saveAppAudioSettings(appAudioSettings);
    ambientAudio.setVolume(appAudioSettings.ambientVolume);
  }, [appAudioSettings, ambientAudio]);

  // Auto-play / auto-pause ambient lo-fi builder synth (pauses in Live Console, Auto-DJ Mic Sync, MP3 track, or Display)
  const ambientShouldPlay = shouldAmbientPlay({
    ambientEnabled: appAudioSettings.ambientMusicEnabled,
    mode,
    autoDjEnabled: Boolean(consoleState.autoDjEnabled),
    trackPlaying: audioStatus.source === 'file' && audioStatus.isPlaying,
    dualRole,
  });

  useEffect(() => {
    if (!ambientShouldPlay) {
      ambientAudio.stop(450);
      return undefined;
    }

    let cancelled = false;
    let cleanupListeners: (() => void) | null = null;

    const tryStart = async () => {
      const ok = await ambientAudio.start(appAudioSettings.ambientVolume);
      if (cancelled || ok) {
        cleanupListeners?.();
        return;
      }
      if (!cleanupListeners) {
        const onGesture = () => {
          void ambientAudio.start(appAudioSettings.ambientVolume).then((started) => {
            if (started) cleanupListeners?.();
          });
        };
        window.addEventListener('pointerdown', onGesture, { passive: true });
        window.addEventListener('keydown', onGesture, { passive: true });
        cleanupListeners = () => {
          window.removeEventListener('pointerdown', onGesture);
          window.removeEventListener('keydown', onGesture);
          cleanupListeners = null;
        };
      }
    };

    void tryStart();
    return () => {
      cancelled = true;
      cleanupListeners?.();
    };
  }, [ambientShouldPlay, ambientAudio, appAudioSettings.ambientVolume]);

  // Trigger futuristic welcome chime + voice on app entry or first user gesture (Safari/iOS autoplay safe)
  const triggerWelcomeIntro = useCallback(
    async (force = false) => {
      if (!force && !appAudioSettings.startupSoundEnabled) return;
      if (!force && welcomeTriggeredRef.current) return;
      const ok = await playWelcomeIntro({ force, phrase: t.welcomePhrase });
      if (ok && !force) {
        welcomeTriggeredRef.current = true;
      }
    },
    [appAudioSettings.startupSoundEnabled, t.welcomePhrase]
  );

  useEffect(() => {
    if (isAutostart || !appAudioSettings.startupSoundEnabled || welcomeTriggeredRef.current) {
      return undefined;
    }

    const onFirstInteraction = () => {
      void triggerWelcomeIntro(false).then(() => {
        if (welcomeTriggeredRef.current) {
          window.removeEventListener('pointerdown', onFirstInteraction);
          window.removeEventListener('keydown', onFirstInteraction);
        }
      });
    };

    window.addEventListener('pointerdown', onFirstInteraction, { passive: true });
    window.addEventListener('keydown', onFirstInteraction, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstInteraction);
      window.removeEventListener('keydown', onFirstInteraction);
    };
  }, [isAutostart, appAudioSettings.startupSoundEnabled, triggerWelcomeIntro]);

  const handleToggleAmbientMusic = useCallback(() => {
    setAppAudioSettings((prev) => {
      const nextEnabled = !prev.ambientMusicEnabled;
      if (nextEnabled) {
        void ambientAudio.start(prev.ambientVolume);
      } else {
        ambientAudio.stop(350);
      }
      return { ...prev, ambientMusicEnabled: nextEnabled };
    });
  }, [ambientAudio]);

  const handleChangeAmbientVolume = useCallback(
    (vol: number) => {
      const clamped = clampAmbientVolume(vol);
      ambientAudio.setVolume(clamped);
      setAppAudioSettings((prev) => ({ ...prev, ambientVolume: clamped }));
    },
    [ambientAudio]
  );

  // Keep selectedBlockIds & selectedFxBlockId synchronized with existing blocks
  useEffect(() => {
    const existing = new Set(blocks.map((b) => b.id));
    setSelectedBlockIds((prev) => {
      const next = prev.filter((id) => existing.has(id));
      return next.length === prev.length ? prev : next;
    });
    setSelectedFxBlockId((prev) => (prev && !existing.has(prev) ? null : prev));
  }, [blocks]);

  const sendToDisplayIfController = useCallback((msg: DualSyncMessage) => {
    if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
      peerManagerRef.current?.send(msg);
    }
  }, []);

  const handleTogglePower = useCallback(() => {
    if (reactCommitTimerRef.current) {
      window.clearTimeout(reactCommitTimerRef.current);
      reactCommitTimerRef.current = null;
    }
    const nextPower = !liveConsoleRef.current.masterPower;
    const nextState: ConsoleState = {
      ...liveConsoleRef.current,
      masterPower: nextPower,
    };
    liveConsoleRef.current = nextState;
    setConsoleState(nextState);
    sendToDisplayIfController({
      type: 'CONSOLE_PATCH',
      patch: { masterPower: nextPower },
    });
  }, [sendToDisplayIfController]);

  const handleLiveConsoleChange = useCallback(
    (patch: Partial<ConsoleState>) => {
      liveConsoleRef.current = { ...liveConsoleRef.current, ...patch };

      if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
        livePatchQueueRef.current = { ...livePatchQueueRef.current, ...patch };
        const now = performance.now();
        const elapsed = now - lastPeerSentAtRef.current;
        if (elapsed >= 28) {
          if (peerSyncTimerRef.current) {
            window.clearTimeout(peerSyncTimerRef.current);
            peerSyncTimerRef.current = null;
          }
          const queued = livePatchQueueRef.current;
          livePatchQueueRef.current = {};
          lastPeerSentAtRef.current = now;
          peerManagerRef.current?.send({ type: 'CONSOLE_PATCH', patch: queued });
        } else if (!peerSyncTimerRef.current) {
          peerSyncTimerRef.current = window.setTimeout(() => {
            peerSyncTimerRef.current = null;
            const queued = livePatchQueueRef.current;
            livePatchQueueRef.current = {};
            lastPeerSentAtRef.current = performance.now();
            if (Object.keys(queued).length > 0) {
              sendToDisplayIfController({ type: 'CONSOLE_PATCH', patch: queued });
            }
          }, Math.max(8, 28 - elapsed));
        }
      }

      if (!reactCommitTimerRef.current) {
        reactCommitTimerRef.current = window.setTimeout(() => {
          reactCommitTimerRef.current = null;
          setConsoleState(liveConsoleRef.current);
        }, 80);
      }
    },
    [sendToDisplayIfController]
  );

  const handleChangeConsole = useCallback(
    (patch: Partial<ConsoleState>) => {
      if (reactCommitTimerRef.current) {
        window.clearTimeout(reactCommitTimerRef.current);
        reactCommitTimerRef.current = null;
      }
      if (peerSyncTimerRef.current) {
        window.clearTimeout(peerSyncTimerRef.current);
        peerSyncTimerRef.current = null;
      }
      const nextState: ConsoleState = { ...liveConsoleRef.current, ...patch };
      liveConsoleRef.current = nextState;
      setConsoleState(nextState);

      const combinedPatch = { ...livePatchQueueRef.current, ...patch };
      livePatchQueueRef.current = {};
      lastPeerSentAtRef.current = performance.now();
      sendToDisplayIfController({ type: 'CONSOLE_PATCH', patch: combinedPatch });
    },
    [sendToDisplayIfController]
  );

  const handleChangeMode = useCallback(
    (nextMode: AppMode) => {
      setMode(nextMode);
      if (nextMode !== 'builder') {
        setEraserMode(false);
        setSelectMode(false);
      }
      if (nextMode !== 'fx_setup') {
        setSelectedFxBlockId(null);
      }
      handleChangeConsole({ calibrationPreview: nextMode === 'fx_setup' });
      if (nextMode === 'console') {
        window.scrollTo(0, 0);
        enterLiveScreenMode();
      } else {
        exitLiveScreenMode();
      }
    },
    [handleChangeConsole]
  );

  const handleSelectCameraPreset = useCallback(
    (id: CameraPresetId) => {
      const nextSeq = (liveConsoleRef.current.camPresetSeq ?? 0) + 1;
      setActiveCamPreset(id);
      setCameraPresetRequest((prev) => ({ id, seq: Math.max(nextSeq, (prev?.seq ?? 0) + 1) }));
      handleChangeConsole({
        cinemaOrbit: false,
        activeCamPreset: id,
        camPresetSeq: nextSeq,
      });
      sendToDisplayIfController({ type: 'CAMERA_PRESET', preset: id, seq: nextSeq });
    },
    [handleChangeConsole, sendToDisplayIfController]
  );

  const handleToggleCinemaOrbit = useCallback(() => {
    const next = !consoleStateRef.current.cinemaOrbit;
    handleChangeConsole({ cinemaOrbit: next });
  }, [handleChangeConsole]);

  const handleChangeCinemaPath = useCallback(
    (nextPath: CinemaPathConfig) => {
      handleChangeConsole({ cinemaPath: normalizeCinemaPath(nextPath) });
    },
    [handleChangeConsole]
  );

  const handleLaunchCinemaFlight = useCallback(() => {
    const path = normalizeCinemaPath(consoleStateRef.current.cinemaPath);
    handleChangeConsole({ cinemaPath: path, cinemaOrbit: true });
    setCamPathModalOpen(false);
    flashStatus('Cinema Flight launched (synced to Stage Display)');
  }, [handleChangeConsole, flashStatus]);

  const handleStopCinemaFlight = useCallback(() => {
    handleChangeConsole({ cinemaOrbit: false });
    flashStatus('Cinema Flight stopped');
  }, [handleChangeConsole, flashStatus]);

  const handleUpdateLaserGroup = useCallback(
    (modelId: ProLaserModelId, patch: Partial<LaserGroupOverride>) => {
      setConsoleState((prev) => {
        const existing: LaserGroupOverride = prev.laserGroups[modelId] ?? {
          enabled: true,
          colorPalette: 'inherit',
          customColor: '#00f0ff',
          pattern: 'inherit',
        };
        return {
          ...prev,
          laserGroups: {
            ...prev.laserGroups,
            [modelId]: { ...existing, ...patch },
          },
        };
      });
      sendToDisplayIfController({ type: 'LASER_GROUP_PATCH', modelId, patch });
    },
    [sendToDisplayIfController]
  );

  const handleUpdateBlockCalibration = useCallback(
    (blockId: string, patch: Partial<FixtureCalibration>) => {
      const mirrorEnabled = Boolean(consoleStateRef.current.mirrorRigEditing);
      const mirrorAxisEdit =
        mirrorEnabled && (patch.panOffset !== undefined || patch.tiltOffset !== undefined);
      const selected = mirrorAxisEdit
        ? blocksRef.current.find((b) => b.id === blockId) ?? null
        : null;
      const mirroredIds =
        selected && mirrorAxisEdit
          ? new Set(findMirroredBlockIds(selected, blocksRef.current))
          : null;

      const nextBlocks = blocksRef.current.map((b) => {
        if (b.id === blockId) {
          return {
            ...b,
            calibration: {
              ...(b.calibration ?? {}),
              ...patch,
            },
          };
        }
        if (mirroredIds && mirroredIds.has(b.id)) {
          const mirrorPatch: Partial<FixtureCalibration> = {};
          if (patch.panOffset !== undefined) mirrorPatch.panOffset = -patch.panOffset;
          if (patch.tiltOffset !== undefined) mirrorPatch.tiltOffset = patch.tiltOffset;
          if (patch.beamThickness !== undefined) mirrorPatch.beamThickness = patch.beamThickness;
          return {
            ...b,
            calibration: {
              ...(b.calibration ?? {}),
              ...mirrorPatch,
            },
          };
        }
        return b;
      });
      setBlocks(nextBlocks);
      sendToDisplayIfController({ type: 'BLOCKS_SYNC', blocks: nextBlocks });
    },
    [sendToDisplayIfController]
  );

  const handleBatchUpdateBlockCalibrations = useCallback(
    (updates: Record<string, Partial<FixtureCalibration>>) => {
      const ids = Object.keys(updates);
      if (ids.length === 0) return;
      const nextBlocks = blocksRef.current.map((b) => {
        const patch = updates[b.id];
        if (!patch) return b;
        return {
          ...b,
          calibration: {
            ...(b.calibration ?? {}),
            ...patch,
          },
        };
      });
      setBlocks(nextBlocks);
      sendToDisplayIfController({ type: 'BLOCKS_SYNC', blocks: nextBlocks });
    },
    [sendToDisplayIfController]
  );

  const handleUpdateModelCalibration = useCallback(
    (type: BlockType, patch: Partial<FixtureCalibration>) => {
      const current = consoleStateRef.current.modelCalibrations ?? {};
      const nextMap = {
        ...current,
        [type]: {
          ...(current[type] ?? {}),
          ...patch,
        },
      };
      handleChangeConsole({ modelCalibrations: nextMap });
    },
    [handleChangeConsole]
  );

  const handleSaveCue = useCallback(
    (slotId: number, name: string) => {
      const snap = captureCueSnapshot(slotId, name, consoleStateRef.current);
      const nextCues = consoleStateRef.current.savedCues.map((c) =>
        c.id === slotId ? snap : c
      );
      try {
        localStorage.setItem(CUES_STORAGE_KEY, JSON.stringify(nextCues));
      } catch {
        // ignore storage quota errors
      }
      handleChangeConsole({
        savedCues: nextCues,
        activeCueId: slotId,
      });
      flashStatus(`Saved ${snap.name}`);
    },
    [handleChangeConsole, flashStatus]
  );

  const handleLoadCue = useCallback(
    (cue: CueSnapshot) => {
      if (!cue.occupied) return;
      handleChangeConsole(applyCueToConsolePatch(cue));
      flashStatus(`Loaded ${cue.name}`);
    },
    [handleChangeConsole, flashStatus]
  );

  const handleClearCue = useCallback(
    (slotId: number) => {
      const nextCues = consoleStateRef.current.savedCues.map((c) =>
        c.id === slotId
          ? {
              ...c,
              name: `Cue ${slotId}`,
              occupied: false,
            }
          : c
      );
      try {
        localStorage.setItem(CUES_STORAGE_KEY, JSON.stringify(nextCues));
      } catch {
        // ignore storage quota errors
      }
      handleChangeConsole({
        savedCues: nextCues,
        activeCueId:
          consoleStateRef.current.activeCueId === slotId
            ? null
            : consoleStateRef.current.activeCueId,
      });
      flashStatus(`Cleared Cue ${slotId}`);
    },
    [handleChangeConsole, flashStatus]
  );

  const handleChangeStageConfig = useCallback((patch: Partial<StageBlockConfig>) => {
    setStageConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChangeLedConfig = useCallback(
    (patch: Partial<LedWallConfig>) => {
      setLedConfig((prev) => ({ ...prev, ...patch }));
      if (patch.useMedia !== undefined) {
        setLedMediaState((prev) => ({ ...prev, useMedia: patch.useMedia! }));
      }
      sendToDisplayIfController({ type: 'LED_CONFIG_PATCH', patch });
    },
    [sendToDisplayIfController]
  );

  const handleUploadLedMedia = useCallback(
    async (file: File) => {
      const sizeLabel = formatMediaFileSize(file.size);
      setLedMediaState((prev) => ({
        ...prev,
        loading: true,
        error: null,
      }));
      try {
        vjPeerManagerRef.current?.disconnect();
        const res = await ledMediaManager.loadMediaFile(file);
        setLedConfig((prev) => ({ ...prev, useMedia: true, videoPlaying: true }));
        setLedMediaState({
          kind: res.kind,
          name: res.name,
          sizeBytes: res.sizeBytes,
          useMedia: true,
          loading: false,
          error: null,
        });
        const powerHint = liveConsoleRef.current.masterPower ? '' : ' (turn POWER ON to view)';
        const shortName = res.name.length > 26 ? `${res.name.slice(0, 23)}...` : res.name;
        flashStatus(
          `Loaded ${res.kind}: ${shortName}${sizeLabel ? ` (${sizeLabel})` : ''}${powerHint}`
        );

        // Stream ANY file size to Dual-Screen Stage Display using 256 KB slice chunks (zero size cap)
        if (
          dualRoleRef.current === 'controller' &&
          dualStatusRef.current === 'connected' &&
          peerManagerRef.current
        ) {
          const mimeType = inferVideoMimeType(file);
          const totalChunks = computeMediaChunkCount(file.size, DUAL_MEDIA_CHUNK_BYTES);
          if (totalChunks <= 1) {
            const buffer = await file.arrayBuffer();
            peerManagerRef.current.send({
              type: 'LED_MEDIA_FILE',
              name: file.name,
              mimeType,
              data: buffer,
            });
          } else {
            const transferId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            peerManagerRef.current.send({
              type: 'LED_MEDIA_CHUNK_START',
              transferId,
              name: file.name,
              mimeType,
              totalBytes: file.size,
              totalChunks,
            });
            void (async () => {
              for (let idx = 0; idx < totalChunks; idx++) {
                if (dualStatusRef.current !== 'connected' || !peerManagerRef.current) return;
                const start = idx * DUAL_MEDIA_CHUNK_BYTES;
                const end = Math.min(file.size, start + DUAL_MEDIA_CHUNK_BYTES);
                const chunkBuf = await file.slice(start, end).arrayBuffer();
                peerManagerRef.current.send({
                  type: 'LED_MEDIA_CHUNK',
                  transferId,
                  index: idx,
                  data: chunkBuf,
                });
                if (idx % 8 === 7) {
                  await new Promise((r) => window.setTimeout(r, 12));
                }
              }
              peerManagerRef.current?.send({
                type: 'LED_MEDIA_CHUNK_END',
                transferId,
              });
            })();
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Media load failed.';
        setLedMediaState((prev) => ({
          ...prev,
          loading: false,
          error: msg,
        }));
        flashStatus(msg.slice(0, 64));
      }
    },
    [ledMediaManager, flashStatus]
  );

  const handleClearLedMedia = useCallback(() => {
    vjPeerManagerRef.current?.disconnect();
    ledMediaManager.clearMedia();
    setLedConfig((prev) => ({ ...prev, useMedia: false }));
    setLedMediaState({
      kind: 'none',
      name: '',
      sizeBytes: 0,
      useMedia: false,
      loading: false,
      error: null,
    });
    sendToDisplayIfController({ type: 'LED_MEDIA_CLEAR' });
    flashStatus('LED media cleared — shader active');
  }, [ledMediaManager, sendToDisplayIfController, flashStatus]);

  const handleConnectVjStream = useCallback(
    (rawCode: string) => {
      const code = rawCode.replace(/\D/g, '').slice(0, 4);
      if (code.length !== 4) {
        setVjStreamStatus('error');
        setVjStreamError('Enter a 4-digit VJ App code.');
        return;
      }
      if (liveConsoleRef.current.ledColorPalette !== 'original') {
        liveConsoleRef.current = {
          ...liveConsoleRef.current,
          ledColorPalette: 'original',
        };
        setConsoleState((prev) => ({ ...prev, ledColorPalette: 'original' }));
        sendToDisplayIfController({
          type: 'CONSOLE_PATCH',
          patch: { ledColorPalette: 'original' },
        });
      }
      if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
        setVjStreamStatus('connecting');
        setVjStreamCode(code);
        setVjStreamError(null);
        peerManagerRef.current?.send({ type: 'VJ_STREAM_CONNECT', code });
        flashStatus(`Linking Stage Display to VJ App #${code}`);
        return;
      }
      vjPeerManagerRef.current?.connect(code);
      flashStatus(`Linking VJ App #${code}…`);
    },
    [flashStatus, sendToDisplayIfController]
  );

  const handleDisconnectVjStream = useCallback(() => {
    if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
      peerManagerRef.current?.send({ type: 'VJ_STREAM_DISCONNECT' });
      setVjStreamStatus('idle');
      setVjStreamCode('');
      setVjStreamError(null);
      setLedConfig((prev) => ({ ...prev, useMedia: false }));
      setLedMediaState((prev) =>
        prev.kind === 'stream'
          ? { kind: 'none', name: '', useMedia: false, error: null }
          : prev
      );
      flashStatus('Disconnected VJ Stream');
      return;
    }
    vjPeerManagerRef.current?.disconnect();
    flashStatus('Disconnected VJ Stream');
  }, [flashStatus]);

  const handleUploadMusic = useCallback(
    async (file: File) => {
      try {
        await audioEngine.unlockContext();
        const isCtrlLinked =
          dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected';
        audioEngine.setLocalMuted(isCtrlLinked && soundOutputRef.current === 'display');
        const trackName = await audioEngine.loadAudioFile(file);
        setAudioStatus({
          source: 'file',
          isPlaying: true,
          trackName,
          error: null,
        });
        setPlaybackProgress(audioEngine.getPlaybackProgress());
        if (isCtrlLinked) {
          const stream = audioEngine.getOutboundStream();
          if (stream) peerManagerRef.current?.startAudioCall(stream);
        }
        flashStatus(`Playing: ${trackName.slice(0, 24)}`);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Audio load failed.';
        setAudioStatus({
          source: audioEngine.getSource(),
          isPlaying: audioEngine.getIsPlaying(),
          trackName: audioEngine.getTrackName(),
          error: message,
        });
        flashStatus(message);
      }
    },
    [audioEngine, flashStatus]
  );

  const handleToggleAudioPlayPause = useCallback(() => {
    void audioEngine.unlockContext();
    const isCtrlLinked =
      dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected';
    audioEngine.setLocalMuted(isCtrlLinked && soundOutputRef.current === 'display');
    const playing = audioEngine.togglePlayPause();
    setAudioStatus({
      source: audioEngine.getSource(),
      isPlaying: playing,
      trackName: audioEngine.getTrackName(),
      error: null,
    });
    if (playing && isCtrlLinked && !peerManagerRef.current?.hasActiveAudioCall()) {
      const stream = audioEngine.getOutboundStream();
      if (stream) peerManagerRef.current?.startAudioCall(stream);
    }
  }, [audioEngine]);

  const handleSeekAudio = useCallback(
    (seconds: number) => {
      const nextTime = audioEngine.seekTo(seconds);
      setPlaybackProgress((prev) => ({ ...prev, currentTime: nextTime }));
    },
    [audioEngine]
  );

  const handleChangeSoundOutput = useCallback(
    (next: ControllerSoundOutput) => {
      setSoundOutput(next);
      void audioEngine.unlockContext();
      const isCtrlLinked =
        dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected';
      audioEngine.setLocalMuted(isCtrlLinked && next === 'display');
    },
    [audioEngine]
  );

  const handleUnmuteStageAudio = useCallback(() => {
    void audioEngine.unlockContext();
    const el = remoteAudioElRef.current;
    if (el) {
      el.muted = false;
      el.volume = 1;
      if (remoteAudioStreamRef.current && el.srcObject !== remoteAudioStreamRef.current) {
        el.srcObject = remoteAudioStreamRef.current;
      }
      void el.play().catch(() => {});
    }
    setStageAudioUnmuted(true);
    flashStatus('Stage Audio Unmuted');
  }, [audioEngine, flashStatus]);

  const handleStopAudio = useCallback(() => {
    audioEngine.stopAll();
    peerManagerRef.current?.endAudioCall();
    setAudioStatus({
      source: 'none',
      isPlaying: false,
      trackName: '',
      error: null,
    });
    setPlaybackProgress({ currentTime: 0, duration: 0 });
    if (liveConsoleRef.current.autoDjEnabled) {
      handleChangeConsole({ autoDjEnabled: false, autoDjDetectedBpm: 0 });
    }
    flashStatus('Music stopped');
  }, [audioEngine, flashStatus, handleChangeConsole]);

  const handleAutoDjBpmChange = useCallback(
    (bpm: number) => {
      const rounded = Math.round(bpm);
      const now = performance.now();
      if (
        rounded > 0 &&
        rounded !== Math.round(liveConsoleRef.current.autoDjDetectedBpm ?? 0) &&
        now - lastBpmUiCommitAtRef.current >= 300
      ) {
        lastBpmUiCommitAtRef.current = now;
        handleChangeConsole({ autoDjDetectedBpm: rounded });
      }
    },
    [handleChangeConsole]
  );

  const handleAutoDjDrop = useCallback(() => {
    const cur = liveConsoleRef.current;
    if (!cur.autoDjEnabled || cur.autoDjDropMacrosEnabled === false) return;
    const now = Date.now();
    if (now - lastAutoDropAtRef.current < 5000) return;
    lastAutoDropAtRef.current = now;

    if (autoDropStrobeTimerRef.current) window.clearTimeout(autoDropStrobeTimerRef.current);
    if (autoDropReleaseTimerRef.current) window.clearTimeout(autoDropReleaseTimerRef.current);

    handleChangeConsole({
      laserPattern: 'x_beams',
      laserOverdriveHold: true,
      manualStrobeHold: true,
      flamesBurst: true,
      cryoBurst: true,
      fakeoutHold: false,
      masterDimmer: Math.max(cur.masterDimmer, 0.95),
      heavyDropSeq: (cur.heavyDropSeq ?? 0) + 1,
    });

    autoDropStrobeTimerRef.current = window.setTimeout(() => {
      autoDropStrobeTimerRef.current = null;
      handleChangeConsole({ manualStrobeHold: false });
    }, 650);

    autoDropReleaseTimerRef.current = window.setTimeout(() => {
      autoDropReleaseTimerRef.current = null;
      handleChangeConsole({
        laserOverdriveHold: false,
        flamesBurst: false,
        cryoBurst: false,
      });
    }, 1650);
  }, [handleChangeConsole]);

  const handleToggleAutoDj = useCallback(async () => {
    const currentlyEnabled = Boolean(liveConsoleRef.current.autoDjEnabled);
    if (currentlyEnabled) {
      if (autoDropStrobeTimerRef.current) {
        window.clearTimeout(autoDropStrobeTimerRef.current);
        autoDropStrobeTimerRef.current = null;
      }
      if (autoDropReleaseTimerRef.current) {
        window.clearTimeout(autoDropReleaseTimerRef.current);
        autoDropReleaseTimerRef.current = null;
      }
      if (audioEngine.getSource() === 'mic') {
        audioEngine.stopAll();
        peerManagerRef.current?.endAudioCall();
        setAudioStatus({
          source: 'none',
          isPlaying: false,
          trackName: '',
          error: null,
        });
      }
      handleChangeConsole({
        autoDjEnabled: false,
        autoDjDetectedBpm: 0,
        manualStrobeHold: false,
        laserOverdriveHold: false,
        flamesBurst: false,
        cryoBurst: false,
      });
      flashStatus('Auto-DJ Mic Sync OFF');
      return;
    }

    try {
      await audioEngine.unlockContext();
      await audioEngine.startMicrophone();
      const sens =
        liveConsoleRef.current.autoDjSensitivity ??
        liveConsoleRef.current.beatSensitivity ??
        0.65;
      audioEngine.setBeatSensitivity(sens);
      setAudioStatus({
        source: 'mic',
        isPlaying: true,
        trackName: 'Live Microphone Input',
        error: null,
      });
      handleChangeConsole({
        autoDjEnabled: true,
        masterPower: true,
        autoDjDetectedBpm: 0,
      });
      const isCtrlLinked =
        dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected';
      if (isCtrlLinked) {
        const stream = audioEngine.getOutboundStream();
        if (stream) peerManagerRef.current?.startAudioCall(stream);
      }
      flashStatus('AUTO-DJ / MIC SYNC Active — Listening for beats & drops', 3200);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Microphone access denied or unavailable.';
      setAudioStatus((prev) => ({ ...prev, error: msg }));
      handleChangeConsole({ autoDjEnabled: false, autoDjDetectedBpm: 0 });
      flashStatus(`Mic Sync error: ${msg}`, 3600);
    }
  }, [audioEngine, flashStatus, handleChangeConsole]);

  useEffect(() => {
    const isCtrlLinked = dualRole === 'controller' && dualStatus === 'connected';
    const needsAudioBroadcast =
      isCtrlLinked &&
      audioStatus.isPlaying &&
      Boolean(consoleState.tiltKickSnareHold || consoleState.autoDjEnabled);
    const hasLocalStageLoop =
      dualRole === 'display' ||
      mode !== 'console' ||
      (isMobileViewport && mobilePreviewOpen);
    const needsHeadlessAutoDjLoop =
      Boolean(consoleState.autoDjEnabled) &&
      audioStatus.isPlaying &&
      !hasLocalStageLoop;

    if (!needsAudioBroadcast && !needsHeadlessAutoDjLoop) {
      return undefined;
    }

    let lastTs = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0.008, (now - lastTs) * 0.001));
      lastTs = now;
      const metrics = audioEngine.getMetrics(dt);
      if (needsAudioBroadcast) {
        peerManagerRef.current?.send({
          type: 'AUDIO_METRICS',
          metrics,
          source: audioStatus.source,
          isPlaying: audioStatus.isPlaying,
          trackName: audioStatus.trackName,
        });
      }
      if (liveConsoleRef.current.autoDjEnabled) {
        if (metrics.detectedBpm && metrics.detectedBpm > 0) {
          handleAutoDjBpmChange(metrics.detectedBpm);
        }
        if (metrics.dropDetected) {
          handleAutoDjDrop();
        }
      }
    }, 33);
    return () => window.clearInterval(timer);
  }, [
    audioEngine,
    audioStatus.isPlaying,
    audioStatus.source,
    audioStatus.trackName,
    consoleState.autoDjEnabled,
    consoleState.tiltKickSnareHold,
    dualRole,
    dualStatus,
    handleAutoDjBpmChange,
    handleAutoDjDrop,
    isMobileViewport,
    mobilePreviewOpen,
    mode,
  ]);

  useEffect(() => {
    const isCtrlLinked = dualRole === 'controller' && dualStatus === 'connected';
    audioEngine.setLocalMuted(isCtrlLinked && soundOutput === 'display');
  }, [audioEngine, dualRole, dualStatus, soundOutput]);

  useEffect(() => {
    if (audioStatus.source !== 'file') {
      setPlaybackProgress({ currentTime: 0, duration: 0 });
      return undefined;
    }
    setPlaybackProgress(audioEngine.getPlaybackProgress());
    const id = window.setInterval(() => {
      setPlaybackProgress(audioEngine.getPlaybackProgress());
    }, 250);
    return () => window.clearInterval(id);
  }, [audioEngine, audioStatus.source, audioStatus.trackName, audioStatus.isPlaying]);

  const handleChangeTrussConfig = useCallback((patch: Partial<TrussConfig>) => {
    setTrussConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleWorkLight = useCallback(() => {
    setWorkLightEnabled((v) => !v);
  }, []);

  const handleToggleSmartSnap = useCallback(() => {
    setSmartSnapEnabled((v) => !v);
  }, []);

  const commitBlocks = useCallback((updater: (prev: VoxelBlock[]) => VoxelBlock[] | null) => {
    setBlocks((prev) => {
      const next = updater(prev);
      if (!next || next === prev) return prev;
      setUndoStack((u) => [...u.slice(-49), prev]);
      setRedoStack([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setBlocks((curr) => {
        setRedoStack((r) => [...r.slice(-49), curr]);
        return previous;
      });
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const restored = r[r.length - 1];
      setBlocks((curr) => {
        setUndoStack((u) => [...u.slice(-49), curr]);
        return restored;
      });
      return r.slice(0, -1);
    });
  }, []);

  const handleToggleSelectBlock = useCallback((id: string) => {
    setSelectedBlockIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleSelectAll = useCallback(() => {
    setSelectedBlockIds(blocks.map((b) => b.id));
  }, [blocks]);

  const handleDeselectAll = useCallback(() => {
    setSelectedBlockIds([]);
  }, []);

  const handleNudgeGroup = useCallback(
    (dx: number, dy: number, dz: number) => {
      if (selectedBlockIds.length === 0) return;
      const selSet = new Set(selectedBlockIds);
      commitBlocks((prev) => {
        const selected = prev.filter((b) => selSet.has(b.id));
        if (selected.length === 0) return null;

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (const b of selected) {
          if (b.gx < minX) minX = b.gx;
          if (b.gx > maxX) maxX = b.gx;
          if (b.gy < minY) minY = b.gy;
          if (b.gy > maxY) maxY = b.gy;
          if (b.gz < minZ) minZ = b.gz;
          if (b.gz > maxZ) maxZ = b.gz;
        }

        const clampedDx =
          dx < 0
            ? Math.max(dx, -GRID_HALF_EXTENT - minX)
            : dx > 0
            ? Math.min(dx, GRID_HALF_EXTENT - maxX)
            : 0;
        const clampedDy =
          dy < 0 ? Math.max(dy, -minY) : dy > 0 ? Math.min(dy, 24 - maxY) : 0;
        const clampedDz =
          dz < 0
            ? Math.max(dz, -GRID_HALF_EXTENT - minZ)
            : dz > 0
            ? Math.min(dz, GRID_HALF_EXTENT - maxZ)
            : 0;

        if (
          Math.abs(clampedDx) < 1e-5 &&
          Math.abs(clampedDy) < 1e-5 &&
          Math.abs(clampedDz) < 1e-5
        ) {
          return null;
        }

        return prev.map((b) =>
          selSet.has(b.id)
            ? {
                ...b,
                gx: Number((b.gx + clampedDx).toFixed(4)),
                gy: Number((b.gy + clampedDy).toFixed(4)),
                gz: Number((b.gz + clampedDz).toFixed(4)),
              }
            : b
        );
      });
    },
    [commitBlocks, selectedBlockIds]
  );

  const handleRotateGroup90 = useCallback(() => {
    if (selectedBlockIds.length === 0) return;
    const selSet = new Set(selectedBlockIds);
    commitBlocks((prev) => {
      const selected = prev.filter((b) => selSet.has(b.id));
      if (selected.length === 0) return null;

      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const b of selected) {
        if (b.gx < minX) minX = b.gx;
        if (b.gx > maxX) maxX = b.gx;
        if (b.gz < minZ) minZ = b.gz;
        if (b.gz > maxZ) maxZ = b.gz;
      }
      const cx = Math.round(((minX + maxX) / 2) * 2) / 2;
      const cz = Math.round(((minZ + maxZ) / 2) * 2) / 2;

      const rotated = selected.map((b) => {
        const relX = b.gx - cx;
        const relZ = b.gz - cz;
        return {
          ...b,
          gx: Number((cx + relZ).toFixed(4)),
          gz: Number((cz - relX).toFixed(4)),
          rotY: (b.rotY + Math.PI / 2) % (Math.PI * 2),
        };
      });

      let rMinX = Infinity;
      let rMaxX = -Infinity;
      let rMinZ = Infinity;
      let rMaxZ = -Infinity;
      for (const b of rotated) {
        if (b.gx < rMinX) rMinX = b.gx;
        if (b.gx > rMaxX) rMaxX = b.gx;
        if (b.gz < rMinZ) rMinZ = b.gz;
        if (b.gz > rMaxZ) rMaxZ = b.gz;
      }
      const shiftX =
        rMinX < -GRID_HALF_EXTENT
          ? -GRID_HALF_EXTENT - rMinX
          : rMaxX > GRID_HALF_EXTENT
          ? GRID_HALF_EXTENT - rMaxX
          : 0;
      const shiftZ =
        rMinZ < -GRID_HALF_EXTENT
          ? -GRID_HALF_EXTENT - rMinZ
          : rMaxZ > GRID_HALF_EXTENT
          ? GRID_HALF_EXTENT - rMaxZ
          : 0;
      const byId = new Map(
        rotated.map((b) => [
          b.id,
          {
            ...b,
            gx: Number((b.gx + shiftX).toFixed(4)),
            gz: Number((b.gz + shiftZ).toFixed(4)),
          },
        ])
      );

      return prev.map((b) => byId.get(b.id) ?? b);
    });
    flashStatus(`Rotated ${selectedBlockIds.length} item${selectedBlockIds.length > 1 ? 's' : ''} 90°`);
  }, [commitBlocks, selectedBlockIds, flashStatus]);

  const handleDuplicateGroup = useCallback(() => {
    if (selectedBlockIds.length === 0) return;
    const selSet = new Set(selectedBlockIds);
    const createdIds: string[] = [];

    commitBlocks((prev) => {
      const selected = prev.filter((b) => selSet.has(b.id));
      if (selected.length === 0) return null;

      let maxX = -Infinity;
      let minX = Infinity;
      for (const b of selected) {
        if (b.gx > maxX) maxX = b.gx;
        if (b.gx < minX) minX = b.gx;
      }
      const offX =
        maxX + 1 <= GRID_HALF_EXTENT ? 1 : minX - 1 >= -GRID_HALF_EXTENT ? -1 : 0;
      const offZ = offX === 0 ? 1 : 0;

      const clones = selected.map((b) => {
        const newId = `vb-${++blockSeqRef.current}-${Date.now().toString(36)}`;
        createdIds.push(newId);
        return {
          ...b,
          id: newId,
          gx: Number((b.gx + offX).toFixed(4)),
          gz: Number((b.gz + offZ).toFixed(4)),
        };
      });

      return [...prev, ...clones];
    });

    if (createdIds.length > 0) {
      setSelectedBlockIds(createdIds);
      flashStatus(`Duplicated ${createdIds.length} item${createdIds.length > 1 ? 's' : ''}`);
    }
  }, [commitBlocks, selectedBlockIds, flashStatus]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedBlockIds.length === 0) return;
    const count = selectedBlockIds.length;
    const selSet = new Set(selectedBlockIds);
    commitBlocks((prev) => {
      const filtered = prev.filter((b) => !selSet.has(b.id));
      return filtered.length === prev.length ? null : filtered;
    });
    setSelectedBlockIds([]);
    flashStatus(`Deleted ${count} item${count > 1 ? 's' : ''}`);
  }, [commitBlocks, selectedBlockIds, flashStatus]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (mode !== 'builder') return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Escape' && selectedBlockIds.length > 0) {
        setSelectedBlockIds([]);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedBlockIds.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
      } else if (!mod && !e.altKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setHudHidden((prev) => !prev);
      } else if (!mod && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleChangeConsole({
          masterPower: true,
          fireworksSeq: (consoleStateRef.current.fireworksSeq ?? 0) + 1,
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, handleUndo, handleRedo, selectedBlockIds.length, handleDeleteSelected, handleChangeConsole]);

  const handlePlaceBlock = useCallback(
    (gx: number, gy: number, gz: number, rotX = 0, rotY = buildRotY, rotZ = 0) => {
      commitBlocks((prev) => {
        const occupied = prev.some(
          (b) =>
            Math.abs(b.gx - gx) < 0.06 &&
            Math.abs(b.gy - gy) < 0.06 &&
            Math.abs(b.gz - gz) < 0.06
        );
        if (occupied) return null;
        const id = `vb-${++blockSeqRef.current}-${Date.now().toString(36)}`;
        const nextBlock: VoxelBlock = {
          id,
          type: selectedBlockType,
          gx,
          gy,
          gz,
          rotY,
          ...(Math.abs(rotX) > 0.001 ? { rotX } : {}),
          ...(Math.abs(rotZ) > 0.001 ? { rotZ } : {}),
          ...(selectedBlockType === 'stage_block'
            ? {
                shape: stageConfig.shape,
                scaleW: stageConfig.scaleW,
                scaleH: stageConfig.scaleH,
              }
            : {}),
          ...(selectedBlockType === 'led_wall'
            ? {
                ledW: ledConfig.width,
                ledH: ledConfig.height,
              }
            : {}),
          ...(selectedBlockType === 'truss_horizontal'
            ? {
                trussLen: trussConfig.spanLength,
              }
            : {}),
          ...(selectedBlockType === 'truss_gable' || selectedBlockType === 'truss_pyramid_roof'
            ? {
                whiteCanopy: trussConfig.whiteCanopy,
              }
            : {}),
        };
        return [...prev, nextBlock];
      });
      if (isControlSystemType(selectedBlockType)) {
        const preset = CONTROL_HUB_PRESETS[selectedBlockType];
        flashStatus(`Added ${preset.title} — Console Preset Unlocked`);
      } else if (selectedBlockType === 'madrix_pixel_ctrl') {
        flashStatus('Madrix Art-Net Controller Active — Sequential Pixel Chases Boosted');
      }
    },
    [commitBlocks, selectedBlockType, buildRotY, stageConfig, ledConfig, trussConfig, flashStatus]
  );

  const handleDeleteBlock = useCallback(
    (id: string) => {
      commitBlocks((prev) => {
        const filtered = prev.filter((b) => b.id !== id);
        return filtered.length === prev.length ? null : filtered;
      });
    },
    [commitBlocks]
  );

  const handleSelectBlockType = useCallback((type: BlockType) => {
    setSelectedBlockType(type);
    setEraserMode(false);
    setSelectMode(false);
  }, []);

  const crowdCount = useMemo(
    () => blocks.filter((b) => isCrowdBlockType(b.type)).length,
    [blocks]
  );

  const placedControlHubs = useMemo<ControlSystemId[]>(() => {
    const seen = new Set<ControlSystemId>();
    for (const b of blocks) {
      if (isControlSystemType(b.type)) seen.add(b.type);
    }
    return Array.from(seen);
  }, [blocks]);

  const handleRotate45 = useCallback(() => {
    setBuildRotY((prev) => (prev + Math.PI / 4) % (Math.PI * 2));
  }, []);

  const handleCyclePitchFlip = useCallback(() => {
    setBuildPitchFlip((prev) => {
      if (prev === 'upright') return 'flip_180';
      if (prev === 'flip_180') return 'tilt_down';
      if (prev === 'tilt_down') return 'tilt_up';
      return 'upright';
    });
  }, []);

  const handleSelectStageTemplate = useCallback(
    (templateId: StageTemplateId, opts?: { goLive?: boolean }) => {
      const { blocks: templateBlocks, name, nextSeq } = instantiateStageTemplate(
        templateId,
        blockSeqRef.current
      );
      blockSeqRef.current = nextSeq;
      commitBlocks(() => templateBlocks);
      setEraserMode(false);
      setSelectMode(false);
      setSelectedBlockIds([]);
      setSelectedFxBlockId(null);
      setStageSetsModalOpen(false);
      setProjectModalOpen(false);

      const goLive = Boolean(opts?.goLive) && templateId !== 'empty_arena';
      const nextConsole: ConsoleState = {
        ...liveConsoleRef.current,
        masterPower: goLive,
        momentaryBlackoutHold: false,
        calibrationPreview: false,
        activeCueId: null,
      };
      liveConsoleRef.current = nextConsole;
      setConsoleState(nextConsole);
      setActiveCamPreset('front');
      setCameraPresetRequest((prev) => ({ id: 'front', seq: (prev?.seq ?? 0) + 1 }));

      if (goLive) {
        setMode('console');
        window.scrollTo(0, 0);
        enterLiveScreenMode();
      }

      if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
        peerManagerRef.current?.send({
          type: 'SYNC_STATE',
          blocks: templateBlocks,
          consoleState: nextConsole,
          ledConfig: ledConfigRef.current,
        });
      }

      flashStatus(
        templateId === 'empty_arena'
          ? 'Cleared stage — Empty Arena ready'
          : goLive
          ? `LIVE READY: "${name}" (${templateBlocks.length} items · POWER ON)`
          : `Loaded "${name}" (${templateBlocks.length} items · Lights OFF)`
      );
    },
    [commitBlocks, flashStatus]
  );

  const handleSelectCustomStageSet = useCallback(
    (set: CustomStageSet) => {
      const { blocks: customBlocks, name, nextSeq } = instantiateCustomStageSet(
        set,
        blockSeqRef.current
      );
      blockSeqRef.current = nextSeq;
      commitBlocks(() => customBlocks);
      setEraserMode(false);
      setSelectMode(false);
      setSelectedBlockIds([]);
      setSelectedFxBlockId(null);
      setStageSetsModalOpen(false);
      setProjectModalOpen(false);

      const nextConsole: ConsoleState = {
        ...liveConsoleRef.current,
        masterPower: false,
        momentaryBlackoutHold: false,
        calibrationPreview: false,
        activeCueId: null,
      };
      liveConsoleRef.current = nextConsole;
      setConsoleState(nextConsole);
      setActiveCamPreset('front');
      setCameraPresetRequest((prev) => ({ id: 'front', seq: (prev?.seq ?? 0) + 1 }));

      if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
        peerManagerRef.current?.send({
          type: 'SYNC_STATE',
          blocks: customBlocks,
          consoleState: nextConsole,
          ledConfig: ledConfigRef.current,
        });
      }

      flashStatus(`Loaded "${name}" (${customBlocks.length} items · Lights OFF)`);
    },
    [commitBlocks, flashStatus]
  );

  const handleImportCustomStageSet = useCallback(
    async (file: File, loadImmediately: boolean): Promise<CustomStageSet> => {
      const text = await file.text();
      const parsedSet = parseAndValidateStageSetJson(text, file.name);
      const updated = upsertCustomStageSet(parsedSet);
      setCustomStageSets(updated);

      if (loadImmediately) {
        handleSelectCustomStageSet(parsedSet);
      } else {
        flashStatus(`Imported "${parsedSet.title}" (${parsedSet.itemCount} items) to Stage Sets`);
      }

      return parsedSet;
    },
    [flashStatus, handleSelectCustomStageSet]
  );

  const handleDeleteCustomStageSet = useCallback(
    (setId: string) => {
      const updated = deleteCustomStageSet(setId);
      setCustomStageSets(updated);
      flashStatus('Removed custom stage set');
    },
    [flashStatus]
  );

  const handleExportStageTemplate = useCallback(
    (templateId: StageTemplateId) => {
      const payload = buildStageTemplateExportPayload(templateId);
      exportStageSetJsonFile(payload);
      flashStatus(`Exported ${payload.title} JSON template`);
    },
    [flashStatus]
  );

  const handleExportCustomStageSet = useCallback(
    (set: CustomStageSet) => {
      const payload = buildCustomStageSetExportPayload(set);
      exportStageSetJsonFile(payload);
      flashStatus(`Exported ${payload.title} JSON`);
    },
    [flashStatus]
  );

  const handleExportSavedProjectAsStageSet = useCallback(
    (project: SavedStageProject) => {
      const cleanSpecs = project.blocks.map(({ id: _id, ...spec }) => spec);
      exportStageSetJsonFile({
        schema: 'beyond3d-stage-set-v1',
        id: project.id,
        title: project.name,
        name: project.name,
        subtitle: 'Custom saved stage build',
        vibe: 'Custom Build',
        accent: 'cyan',
        specs: 'Custom Layout · Cues & Channels Ready',
        highlights: 'Custom Layout · Cues & Channels Ready',
        itemCount: cleanSpecs.length,
        blocks: cleanSpecs,
      });
      flashStatus(`Exported ${project.name} stage set JSON`);
    },
    [flashStatus]
  );

  const handleFillArenaCrowd = useCallback(() => {
    const existing = blocksRef.current;
    const getFootprint = (b: VoxelBlock) => {
      const dims = getBlockDimensions(
        b.type,
        { shape: b.shape, scaleW: b.scaleW, scaleH: b.scaleH },
        { width: b.ledW, height: b.ledH },
        { spanLength: b.trussLen, whiteCanopy: b.whiteCanopy }
      );
      const c = Math.abs(Math.cos(b.rotY));
      const s = Math.abs(Math.sin(b.rotY));
      return {
        w: dims.w * c + dims.d * s,
        d: dims.w * s + dims.d * c,
      };
    };

    // Detect front edge of barricades or ground-level stage deck to place fans right behind it
    let barrierFrontZ = -Infinity;
    let stageFrontZ = -Infinity;
    for (const b of existing) {
      if (isCrowdBlockType(b.type) || b.type === 'foh_booth') continue;
      if (b.gy >= 2.2) continue;
      const fp = getFootprint(b);
      const frontEdge = b.gz + fp.d * 0.5;
      if (b.type === 'mojo_barrier' && b.gz > -2 && b.gz < 9) {
        if (frontEdge > barrierFrontZ) barrierFrontZ = frontEdge;
      } else if (b.type === 'stage_block' && b.gz > -8 && b.gz < 7) {
        if (frontEdge > stageFrontZ) stageFrontZ = frontEdge;
      }
    }

    const baseEdgeZ =
      barrierFrontZ > -Infinity
        ? barrierFrontZ
        : stageFrontZ > -Infinity
          ? stageFrontZ + 0.9
          : 1.6;
    const rowStartZ = Math.max(2.4, Math.min(8.5, Number((baseEdgeZ + 1.15).toFixed(2))));

    const footprints = existing
      .filter((b) => b.gy < 2.4)
      .map((b) => {
        const fp = getFootprint(b);
        return { x: b.gx, z: b.gz, w: fp.w, d: fp.d };
      });

    const collides = (cx: number, cz: number, cw: number, cd: number) =>
      footprints.some(
        (f) =>
          Math.abs(cx - f.x) < (cw + f.w) * 0.5 + 0.18 &&
          Math.abs(cz - f.z) < (cd + f.d) * 0.5 + 0.18
      );

    const added: VoxelBlock[] = [];
    const nowTag = Date.now().toString(36);

    // 1. Front-row concert line right behind the barricade / stage front
    const frontXs = [-11.4, -7.6, -3.8, 0, 3.8, 7.6, 11.4];
    for (const x of frontXs) {
      if (!collides(x, rowStartZ, 3.6, 1.4)) {
        added.push({
          id: `vb-${++blockSeqRef.current}-${nowTag}`,
          type: 'crowd_row',
          gx: x,
          gy: 0,
          gz: rowStartZ,
          rotY: 0,
        });
        footprints.push({ x, z: rowStartZ, w: 3.6, d: 1.4 });
      }
    }

    // 2. Main festival arena floor crowd patches
    const patchXs = [-9.6, -4.8, 0, 4.8, 9.6];
    for (let z = Number((rowStartZ + 3.25).toFixed(2)); z <= 15.6; z = Number((z + 4.8).toFixed(2))) {
      for (const x of patchXs) {
        if (!collides(x, z, 4.6, 4.6)) {
          added.push({
            id: `vb-${++blockSeqRef.current}-${nowTag}`,
            type: 'crowd_large',
            gx: x,
            gy: 0,
            gz: z,
            rotY: 0,
          });
          footprints.push({ x, z, w: 4.6, d: 4.6 });
        }
      }
    }

    if (added.length === 0) {
      flashStatus('Arena crowd area already filled');
      return;
    }

    commitBlocks((prev) => [...prev, ...added]);
    flashStatus(`Added ${added.length} crowd sections`);
  }, [commitBlocks, flashStatus]);

  const handleClearCrowd = useCallback(() => {
    const hasCrowd = blocksRef.current.some((b) => isCrowdBlockType(b.type));
    if (!hasCrowd) return;
    commitBlocks((prev) => {
      const next = prev.filter((b) => !isCrowdBlockType(b.type));
      return next.length === prev.length ? null : next;
    });
    flashStatus('Cleared crowd');
  }, [commitBlocks, flashStatus]);

  const handleToggleEraser = useCallback(() => {
    setEraserMode((v) => {
      const next = !v;
      if (next) setSelectMode(false);
      return next;
    });
  }, []);

  const handleToggleSelectMode = useCallback(() => {
    setSelectMode((v) => {
      const next = !v;
      if (next) setEraserMode(false);
      return next;
    });
  }, []);

  const handleClearAll = useCallback(() => {
    commitBlocks((prev) => (prev.length === 0 ? null : []));
    setEraserMode(false);
    setSelectMode(false);
    setSelectedBlockIds([]);
    flashStatus('Cleared venue');
  }, [commitBlocks, flashStatus]);

  const activeProjectName = useMemo(() => {
    if (!activeProjectId) return '';
    return savedProjects.find((p) => p.id === activeProjectId)?.name ?? '';
  }, [activeProjectId, savedProjects]);

  const buildCurrentProjectSnapshot = useCallback(
    (name: string, idOverride?: string): SavedStageProject => ({
      version: 1,
      id: idOverride ?? createProjectId(),
      name: name.trim() || 'Stage Build',
      updatedAt: Date.now(),
      blocks: blocksRef.current,
      stageConfig: stageConfigRef.current,
      ledConfig: ledConfigRef.current,
      trussConfig: trussConfigRef.current,
      modelCalibrations: liveConsoleRef.current.modelCalibrations ?? {},
      laserGroups: liveConsoleRef.current.laserGroups ?? {},
      logoLasText: liveConsoleRef.current.logoLasText || 'BEYOND3D',
      savedCues: liveConsoleRef.current.savedCues ?? [],
      activeControlMode: liveConsoleRef.current.activeControlMode ?? null,
      floorPreset: liveConsoleRef.current.floorPreset ?? 'arena_marley',
      skyMood: liveConsoleRef.current.skyMood ?? 'night',
      venueSurrounding: liveConsoleRef.current.venueSurrounding ?? 'none',
    }),
    []
  );

  const applyProjectToWorkspace = useCallback(
    (proj: SavedStageProject, opts?: { skipPeerBroadcast?: boolean }) => {
      commitBlocks(() => proj.blocks);
      setStageConfig(proj.stageConfig);
      setLedConfig(proj.ledConfig);
      setTrussConfig(proj.trussConfig);
      setEraserMode(false);
      setSelectMode(false);
      setSelectedBlockIds([]);
      setSelectedFxBlockId(null);

      try {
        localStorage.setItem(CUES_STORAGE_KEY, JSON.stringify(proj.savedCues));
        if (proj.floorPreset) localStorage.setItem('beyond3d_floor_preset', proj.floorPreset);
        if (proj.skyMood) localStorage.setItem('beyond3d_sky_mood', proj.skyMood);
        if (proj.venueSurrounding) {
          localStorage.setItem('beyond3d_venue_surrounding', proj.venueSurrounding);
        }
      } catch {
        // ignore quota
      }

      const nextConsole: ConsoleState = {
        ...liveConsoleRef.current,
        modelCalibrations: proj.modelCalibrations ?? {},
        laserGroups: proj.laserGroups ?? {},
        logoLasText: proj.logoLasText || 'BEYOND3D',
        savedCues: proj.savedCues,
        activeCueId: null,
        activeControlMode: proj.activeControlMode ?? null,
        floorPreset: proj.floorPreset ?? liveConsoleRef.current.floorPreset ?? 'arena_marley',
        skyMood: proj.skyMood ?? liveConsoleRef.current.skyMood ?? 'night',
        venueSurrounding:
          proj.venueSurrounding ?? liveConsoleRef.current.venueSurrounding ?? 'none',
      };
      liveConsoleRef.current = nextConsole;
      setConsoleState(nextConsole);
      setActiveProjectId(proj.id);
      setStoredActiveProjectId(proj.id);

      if (!opts?.skipPeerBroadcast && dualStatusRef.current === 'connected') {
        peerManagerRef.current?.send({
          type: 'STAGE_PROJECT_SYNC',
          project: proj,
          sourceRole: dualRoleRef.current,
          autoApply: true,
        });
        peerManagerRef.current?.send({
          type: 'SYNC_STATE',
          blocks: proj.blocks,
          consoleState: nextConsole,
          ledConfig: proj.ledConfig,
        });
      }
    },
    [commitBlocks]
  );

  const shareCopyTimerRef = useRef<number | null>(null);
  const handleShareStageLink = useCallback(() => {
    try {
      const hash = encodeStageShareHash({
        name: activeProjectName || 'BEYOND3D Stage',
        djName: liveConsoleRef.current.logoLasText || 'BEYOND3D',
        floorPreset: liveConsoleRef.current.floorPreset ?? 'arena_marley',
        skyMood: liveConsoleRef.current.skyMood ?? 'night',
        venueSurrounding: liveConsoleRef.current.venueSurrounding ?? 'none',
        theme: appTheme,
        blocks: blocksRef.current,
      });
      const url = `${window.location.origin}${window.location.pathname}${hash}`;
      window.history.replaceState(null, '', hash);
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(url).catch(() => {
          // ignore clipboard permission rejections in sandboxed iframes
        });
      }
      setShareCopied(true);
      flashStatus(`Share link copied (${blocksRef.current.length} blocks)`);
      if (shareCopyTimerRef.current !== null) window.clearTimeout(shareCopyTimerRef.current);
      shareCopyTimerRef.current = window.setTimeout(() => setShareCopied(false), 2600);
    } catch {
      flashStatus('Unable to generate share link');
    }
  }, [activeProjectName, appTheme, flashStatus]);

  // Auto-load a shared #stage=... link on startup if present in the URL hash
  const sharedHashLoadedRef = useRef(false);
  useEffect(() => {
    if (sharedHashLoadedRef.current || typeof window === 'undefined') return;
    sharedHashLoadedRef.current = true;
    if (!window.location.hash.startsWith('#stage=')) return;
    const decoded = decodeStageShareHash(window.location.hash);
    if (!decoded || decoded.blocks.length === 0) return;

    commitBlocks(() => decoded.blocks);
    const validSurroundings = new Set([
      'none',
      'stadium',
      'mountains',
      'city_skyline',
      'island_sea',
      'mega_tent',
    ]);
    const patch: Partial<ConsoleState> = {};
    if (decoded.djName) patch.logoLasText = decoded.djName;
    if (decoded.floorPreset) patch.floorPreset = decoded.floorPreset;
    if (decoded.skyMood) patch.skyMood = decoded.skyMood;
    if (decoded.venueSurrounding && validSurroundings.has(decoded.venueSurrounding)) {
      patch.venueSurrounding = decoded.venueSurrounding as ConsoleState['venueSurrounding'];
    }
    if (decoded.theme) {
      setAppTheme(normalizeAppTheme(decoded.theme));
    }
    if (Object.keys(patch).length > 0) {
      const next = { ...liveConsoleRef.current, ...patch };
      liveConsoleRef.current = next;
      setConsoleState(next);
    }
    setHomeDashboardOpen(false);
    setShowIntro(false);
    flashStatus(`Loaded shared stage: ${decoded.name} (${decoded.blocks.length} blocks)`);
  }, [commitBlocks, flashStatus]);

  const handleOpenSaveProject = useCallback(() => {
    setSavedProjects(loadSavedProjects());
    setProjectModalTab('save');
    setProjectModalOpen(true);
  }, []);

  const handleOpenLoadProject = useCallback(() => {
    setSavedProjects(loadSavedProjects());
    setProjectModalTab('load');
    setProjectModalOpen(true);
  }, []);

  const handleSaveProject = useCallback(
    (name: string, overwriteActive: boolean) => {
      const targetId =
        overwriteActive && activeProjectId ? activeProjectId : createProjectId();
      const snapshot = buildCurrentProjectSnapshot(name, targetId);
      const updated = upsertSavedProject(snapshot);
      setSavedProjects(updated);
      setActiveProjectId(snapshot.id);
      setProjectModalOpen(false);

      if (dualStatusRef.current === 'connected') {
        peerManagerRef.current?.send({
          type: 'STAGE_PROJECT_SYNC',
          project: snapshot,
          sourceRole: dualRoleRef.current,
          autoApply: true,
        });
        peerManagerRef.current?.send({
          type: 'SYNC_STATE',
          blocks: snapshot.blocks,
          consoleState: liveConsoleRef.current,
          ledConfig: snapshot.ledConfig,
        });
        flashStatus(
          `Saved "${snapshot.name}" & synced to ${
            dualRoleRef.current === 'display' ? 'Remote' : 'Display'
          } (${snapshot.blocks.length} items)`,
          3400
        );
      } else {
        flashStatus(`Saved "${snapshot.name}" (${snapshot.blocks.length} items)`);
      }
    },
    [activeProjectId, buildCurrentProjectSnapshot, flashStatus]
  );

  const handleLoadProject = useCallback(
    (project: SavedStageProject) => {
      applyProjectToWorkspace(project);
      setProjectModalOpen(false);
      setStageSetsModalOpen(false);
      flashStatus(`Loaded "${project.name}" (${project.blocks.length} items)`);
    },
    [applyProjectToWorkspace, flashStatus]
  );

  const handleSyncStageToRemote = useCallback(
    (nameDraft: string, projectOverride?: SavedStageProject) => {
      if (dualStatusRef.current !== 'connected') {
        setProjectModalOpen(false);
        setDualModalOpen(true);
        flashStatus('Pair your Remote Controller via 4-digit Room Code to sync', 3200);
        return;
      }

      if (projectOverride) {
        const isCurrentActive = projectOverride.id === activeProjectIdRef.current;
        peerManagerRef.current?.send({
          type: 'STAGE_PROJECT_SYNC',
          project: projectOverride,
          sourceRole: dualRoleRef.current,
          autoApply: isCurrentActive,
        });
        if (isCurrentActive) {
          peerManagerRef.current?.send({
            type: 'SYNC_STATE',
            blocks: projectOverride.blocks,
            consoleState: liveConsoleRef.current,
            ledConfig: projectOverride.ledConfig,
          });
        }
        flashStatus(`Syncing "${projectOverride.name}" to Remote...`, 3000);
        return;
      }

      const activeSaved = activeProjectIdRef.current
        ? savedProjectsRef.current.find((p) => p.id === activeProjectIdRef.current)
        : undefined;

      const snapshot: SavedStageProject =
        blocksRef.current.length > 0
          ? buildCurrentProjectSnapshot(
              nameDraft.trim() || activeSaved?.name || 'Custom Stage',
              activeSaved?.id ?? activeProjectIdRef.current ?? createProjectId()
            )
          : activeSaved ?? savedProjectsRef.current[0] ?? buildCurrentProjectSnapshot(nameDraft || 'Custom Stage');

      const updated = upsertSavedProject(snapshot);
      setSavedProjects(updated);
      setActiveProjectId(snapshot.id);

      peerManagerRef.current?.send({
        type: 'STAGE_PROJECT_SYNC',
        project: snapshot,
        sourceRole: dualRoleRef.current,
        autoApply: true,
      });
      peerManagerRef.current?.send({
        type: 'SYNC_STATE',
        blocks: snapshot.blocks,
        consoleState: liveConsoleRef.current,
        ledConfig: snapshot.ledConfig,
      });

      setProjectModalOpen(false);
      flashStatus(`Syncing "${snapshot.name}" to Remote...`, 3000);
    },
    [buildCurrentProjectSnapshot, flashStatus]
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      const updated = deleteSavedProject(projectId);
      setSavedProjects(updated);
      if (activeProjectId === projectId) {
        setActiveProjectId(null);
      }
      flashStatus('Deleted saved project');
    },
    [activeProjectId, flashStatus]
  );

  const handleExportCurrentJson = useCallback(
    (name: string) => {
      const snapshot = buildCurrentProjectSnapshot(
        name || activeProjectName || 'BEYOND3D Stage',
        activeProjectId ?? createProjectId()
      );
      exportProjectJsonFile(snapshot);
      flashStatus(`Exported ${snapshot.name}.beyond3d.json`);
    },
    [activeProjectId, activeProjectName, buildCurrentProjectSnapshot, flashStatus]
  );

  const handleExportProjectJson = useCallback(
    (project: SavedStageProject) => {
      exportProjectJsonFile(project);
      flashStatus(`Exported ${project.name}.beyond3d.json`);
    },
    [flashStatus]
  );

  const handleImportProjectJson = useCallback(
    async (file: File) => {
      const text = await file.text();
      const imported = parseImportedProjectJson(text, file.name);
      const updated = upsertSavedProject(imported);
      setSavedProjects(updated);
      applyProjectToWorkspace(imported);
      setProjectModalOpen(false);
      flashStatus(`Imported "${imported.name}" (${imported.blocks.length} items)`);
    },
    [applyProjectToWorkspace, flashStatus]
  );

  const handleStartDisplayHost = useCallback(() => {
    setDualModalOpen(false);
    setStageAudioUnmuted(false);
    setMode('console');
    window.scrollTo(0, 0);
    enterLiveScreenMode();
    peerManagerRef.current?.startDisplayHost();
  }, []);

  const handleConnectController = useCallback((code: string) => {
    peerManagerRef.current?.connectToDisplay(code);
  }, []);

  const handleDisconnectDual = useCallback(() => {
    peerManagerRef.current?.disconnect();
    remoteAudioRef.current = null;
    remoteAudioStreamRef.current = null;
    audioEngine.detachRemoteStream();
    if (remoteAudioElRef.current) {
      remoteAudioElRef.current.srcObject = null;
    }
    setStageAudioUnmuted(false);
    setDualModalOpen(false);
    exitLiveScreenMode();
  }, [audioEngine]);

  const handleResyncStage = useCallback(() => {
    if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
      if (blocksRef.current.length > 0) {
        peerManagerRef.current?.send({
          type: 'SYNC_STATE',
          blocks: blocksRef.current,
          consoleState: consoleStateRef.current,
          ledConfig: ledConfigRef.current,
        });
        flashStatus('Stage synced to Display');
      } else {
        peerManagerRef.current?.send({ type: 'REQUEST_STATE' });
        flashStatus('Requested stage from Display');
      }
    }
  }, [flashStatus]);

  const handleDownloadSingleHtml = useCallback(() => {
    const link = document.createElement('a');
    link.href = '/concert-stage-visualizer.html';
    link.download = 'concert-stage-visualizer.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const handleDownloadSourceZip = useCallback(async () => {
    if (isPackagingZip) return;
    setIsPackagingZip(true);
    try {
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
      const { fileCount } = await exportProjectSourceZip();
      flashStatus(`Downloaded beyond3d-stage-app.zip (${fileCount} files)`);
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'ZIP export failed');
    } finally {
      window.setTimeout(() => setIsPackagingZip(false), 600);
    }
  }, [isPackagingZip, flashStatus]);

  const calibratableFxBlocks = useMemo(
    () => blocks.filter((b) => isCalibratableType(b.type)),
    [blocks]
  );

  const effectiveFxModel: BlockType = useMemo(() => {
    const pinned = calibratableFxBlocks.find((b) => b.id === selectedFxBlockId);
    if (pinned) return pinned.type;
    if (calibratableFxBlocks.some((b) => b.type === selectedFxModelType)) {
      return selectedFxModelType;
    }
    return calibratableFxBlocks[0]?.type ?? selectedFxModelType;
  }, [calibratableFxBlocks, selectedFxBlockId, selectedFxModelType]);

  const activeFxChannel: DmxGroupId | null = useMemo(() => {
    if (mode !== 'fx_setup') return null;
    const pinned = calibratableFxBlocks.find((b) => b.id === selectedFxBlockId);
    if (pinned) {
      return resolveEffectiveCalibration(pinned, consoleState).dmxGroup;
    }
    if (!calibratableFxBlocks.some((b) => b.type === effectiveFxModel)) {
      return null;
    }
    return resolveEffectiveCalibration(
      { id: '__fx_probe__', type: effectiveFxModel, gx: 0, gy: 0, gz: 0, rotY: 0 },
      consoleState
    ).dmxGroup;
  }, [mode, calibratableFxBlocks, selectedFxBlockId, effectiveFxModel, consoleState]);

  const isDisplayMode = dualRole === 'display';
  const isControllerLinked = dualRole === 'controller' && dualStatus === 'connected';
  const showFullConsole = shouldShowStandaloneLiveMode({
    mode,
    dualRole,
    isControllerLinked,
  });

  return (
    <div
      className={
        isDisplayMode || showFullConsole
          ? 'fixed inset-0 w-screen h-dvh bg-black text-slate-100 overflow-hidden'
          : 'w-screen h-dvh flex flex-col bg-black text-slate-100 overflow-hidden'
      }
    >
      <audio ref={remoteAudioElRef} autoPlay playsInline className="hidden" />
      {!isDisplayMode && !showFullConsole && (
        <TopBar
          mode={mode}
          masterPower={consoleState.masterPower}
          onTogglePower={handleTogglePower}
          onChangeMode={handleChangeMode}
          dualRole={dualRole}
          dualStatus={dualStatus}
          dualRoomCode={dualRoomCode}
          onOpenDualScreen={() => setDualModalOpen(true)}
          onOpenSaveProject={handleOpenSaveProject}
          onOpenLoadProject={handleOpenLoadProject}
          onDownloadSingleHtml={handleDownloadSingleHtml}
          isPackagingZip={isPackagingZip}
          onDownloadSourceZip={handleDownloadSourceZip}
          audioStatus={audioStatus}
          onUploadMusic={handleUploadMusic}
          onToggleAudioPlayPause={handleToggleAudioPlayPause}
          onStopAudio={handleStopAudio}
          djBrandText={consoleState.logoLasText}
          onChangeDjBrand={(text) => handleChangeConsole({ logoLasText: text })}
          ambientMusicEnabled={appAudioSettings.ambientMusicEnabled}
          ambientVolume={appAudioSettings.ambientVolume}
          onToggleAmbientMusic={handleToggleAmbientMusic}
          onChangeAmbientVolume={handleChangeAmbientVolume}
          onOpenHome={() => setHomeDashboardOpen(true)}
          onOpenSettings={() => {
            setSettingsInitialTab('general');
            setSettingsDrawerOpen(true);
          }}
        />
      )}

      {showFullConsole ? (
        /* TRUE FULLSCREEN LIVE MODE (100vw x 100dvh, Editor Toolbars Hidden) */
        <main className="fixed inset-0 h-dvh w-screen overflow-hidden bg-[#090b0e]">
          <LiveConsoleDeck
            consoleState={consoleState}
            onChangeConsole={handleChangeConsole}
            onLiveChangeConsole={handleLiveConsoleChange}
            onTogglePower={handleTogglePower}
            activeCamPreset={activeCamPreset}
            onSelectCameraPreset={handleSelectCameraPreset}
            onLoadCue={handleLoadCue}
            onSaveCue={handleSaveCue}
            placedControlHubs={placedControlHubs}
            ledConfig={ledConfig}
            ledMediaState={ledMediaState}
            vjStreamStatus={vjStreamStatus}
            vjStreamCode={vjStreamCode}
            vjStreamError={vjStreamError}
            onChangeLedConfig={handleChangeLedConfig}
            onUploadLedMedia={handleUploadLedMedia}
            onClearLedMedia={handleClearLedMedia}
            onConnectVjStream={handleConnectVjStream}
            onDisconnectVjStream={handleDisconnectVjStream}
            audioStatus={audioStatus}
            playbackCurrentTime={playbackProgress.currentTime}
            playbackDuration={playbackProgress.duration}
            soundOutput={soundOutput}
            onUploadMusic={handleUploadMusic}
            onToggleAudioPlayPause={handleToggleAudioPlayPause}
            onSeekAudio={handleSeekAudio}
            onChangeSoundOutput={handleChangeSoundOutput}
            onToggleAutoDj={handleToggleAutoDj}
            mobilePreviewOpen={mobilePreviewOpen}
            onToggleMobilePreview={() => setMobilePreviewOpen((v) => !v)}
            mobilePreviewNode={
              isMobileViewport && mobilePreviewOpen ? (
                <StageCanvas
                  compactPreview
                  displayPureMode={false}
                  mode="console"
                  blocks={blocks}
                  selectedBlockType={selectedBlockType}
                  stageConfig={stageConfig}
                  ledConfig={ledConfig}
                  trussConfig={trussConfig}
                  workLightEnabled={false}
                  smartSnapEnabled={smartSnapEnabled}
                  buildRotY={buildRotY}
                  buildPitchFlip={buildPitchFlip}
                  eraserMode={false}
                  selectMode={false}
                  selectedBlockIds={[]}
                  selectedFxBlockId={null}
                  activeFxChannel={null}
                  consoleState={consoleState}
                  liveConsoleRef={liveConsoleRef}
                  cameraPresetRequest={cameraPresetRequest}
                  audioEngine={audioEngine}
                  ledMediaManager={ledMediaManager}
                  remoteAudioRef={remoteAudioRef}
                  remoteBeatTriggerRef={remoteBeatTriggerRef}
                  onPlaceBlock={handlePlaceBlock}
                  onDeleteBlock={handleDeleteBlock}
                  onToggleSelectBlock={handleToggleSelectBlock}
                  onAudioMetricsFrame={noopAudioFrame}
                  onAutoDjDrop={handleAutoDjDrop}
                  onAutoDjBpmChange={handleAutoDjBpmChange}
                />
              ) : null
            }
            onOpenSaveProject={handleOpenSaveProject}
            onOpenLoadProject={handleOpenLoadProject}
            onOpenStageSets={() => {
              setSavedProjects(loadSavedProjects());
              setStageSetsModalOpen(true);
            }}
            dualRole={dualRole}
            dualStatus={dualStatus}
            dualRoomCode={dualRoomCode}
            isControllerLinked={isControllerLinked}
            onOpenDualScreen={() => setDualModalOpen(true)}
            onResyncStage={handleResyncStage}
            onDisconnectDual={handleDisconnectDual}
            onChangeMode={handleChangeMode}
            onOpenHome={() => {
              handleChangeMode('builder');
              setHomeDashboardOpen(true);
            }}
            onOpenCamPathSetup={() => setCamPathModalOpen(true)}
          />

          {statusMessage && (
            <div
              style={{ bottom: 'max(10px, env(safe-area-inset-bottom, 0px))' }}
              className="fixed left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-md bg-black/90 border border-cyan-400/45 text-xs text-cyan-200 pointer-events-none whitespace-nowrap max-w-[92vw] truncate shadow-lg"
            >
              {statusMessage}
            </div>
          )}
        </main>
      ) : (
        /* 3D BUILDER / FX RIG SETUP / PURE STAGE DISPLAY */
        <main
          data-clean-cinema={isDisplayMode ? (cleanCinemaMode ? 'true' : 'false') : undefined}
          className={
            isDisplayMode
              ? 'fixed inset-0 w-screen h-dvh overflow-hidden bg-black'
              : 'relative flex-1 min-h-0 overflow-hidden bg-black'
          }
        >
          <StageCanvas
            paused={showIntro && !introFading}
            displayPureMode={isDisplayMode}
            mode={isDisplayMode ? 'console' : mode}
            blocks={blocks}
            selectedBlockType={selectedBlockType}
            stageConfig={stageConfig}
            ledConfig={ledConfig}
            trussConfig={trussConfig}
            workLightEnabled={isDisplayMode ? false : workLightEnabled}
            smartSnapEnabled={smartSnapEnabled}
            buildRotY={buildRotY}
            buildPitchFlip={buildPitchFlip}
            eraserMode={eraserMode}
            selectMode={selectMode}
            selectedBlockIds={selectedBlockIds}
            selectedFxBlockId={selectedFxBlockId}
            activeFxChannel={isDisplayMode ? null : activeFxChannel}
            consoleState={consoleState}
            liveConsoleRef={liveConsoleRef}
            cameraPresetRequest={cameraPresetRequest}
            audioEngine={audioEngine}
            ledMediaManager={ledMediaManager}
            remoteAudioRef={remoteAudioRef}
            remoteBeatTriggerRef={remoteBeatTriggerRef}
            onPlaceBlock={handlePlaceBlock}
            onDeleteBlock={handleDeleteBlock}
            onToggleSelectBlock={handleToggleSelectBlock}
            onSelectFxBlock={setSelectedFxBlockId}
            onCanvasDoubleTap={() => {
              if (isDisplayMode) {
                setCleanCinemaMode((prev) => !prev);
              }
            }}
            onAudioMetricsFrame={noopAudioFrame}
            onAutoDjDrop={handleAutoDjDrop}
            onAutoDjBpmChange={handleAutoDjBpmChange}
          />

          {isDisplayMode ? (
            /* PURE STAGE DISPLAY OVERLAY (Double-tap canvas toggles 100% UI-free Clean Cinema Mode) */
            !cleanCinemaMode && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    handleDisconnectDual();
                    setHomeDashboardOpen(true);
                  }}
                  title={t.homeBtn}
                  aria-label={t.homeBtn}
                  className={`fixed safe-area-top-left z-30 flex items-center gap-1 px-2.5 h-7 rounded-lg bg-black/70 hover:bg-black/90 border border-cyan-400/50 text-[11px] font-display font-bold text-cyan-100 hover:text-white shadow-lg transition-opacity duration-300 cursor-pointer whitespace-nowrap pointer-events-auto ${
                    badgeFaded ? 'opacity-40 hover:opacity-100' : 'opacity-95'
                  }`}
                >
                  <Home className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span className="uppercase">{t.homeBtn}</span>
                </button>
                <div className="fixed safe-area-top-right z-30 flex items-center gap-1.5 pointer-events-auto">
                <div
                  className={`px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-cyan-400/40 text-[11px] font-mono-tabular text-cyan-200 shadow-lg transition-opacity duration-700 ${
                    badgeFaded ? 'opacity-0 pointer-events-none' : 'opacity-100'
                  }`}
                >
                  ROOM <span className="font-bold text-white tracking-widest">{dualRoomCode || '----'}</span>
                  <span className="ml-1.5 text-[10px] text-slate-300">
                    {dualStatus === 'connected'
                      ? '· Linked'
                      : dualStatus === 'initializing'
                      ? '· Starting'
                      : dualStatus === 'error'
                      ? '· Reconnecting'
                      : '· Listening'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleToggleCinemaOrbit}
                  aria-pressed={consoleState.cinemaOrbit}
                  title="Cinema Camera Orbit"
                  className={`px-2 py-1 rounded-lg backdrop-blur-sm border text-[10px] font-semibold transition-all duration-300 cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                    consoleState.cinemaOrbit
                      ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.22)]'
                      : 'bg-black/45 hover:bg-black/80 border-white/15 text-slate-300 hover:text-white'
                  } ${badgeFaded ? 'opacity-30 hover:opacity-100' : 'opacity-85 hover:opacity-100'}`}
                >
                  <span aria-hidden="true">🎬</span>
                  <span>Cinema Camera Orbit</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenSaveProject}
                  title="Save or Sync Stage to Remote"
                  className={`px-2 py-1 rounded-lg backdrop-blur-sm border bg-black/50 hover:bg-emerald-500/25 border-emerald-400/40 text-[10px] font-semibold text-emerald-200 hover:text-white transition-opacity duration-300 cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                    badgeFaded ? 'opacity-30 hover:opacity-100' : 'opacity-90'
                  }`}
                >
                  <span aria-hidden="true">💾</span>
                  <span>Save / Sync</span>
                </button>

                <button
                  type="button"
                  onClick={handleDisconnectDual}
                  title="Exit Stage Display Mode"
                  className={`px-2 py-1 rounded-lg bg-black/50 hover:bg-black/85 border border-white/15 text-[10px] font-semibold text-slate-300 hover:text-white transition-opacity duration-300 cursor-pointer ${
                    badgeFaded ? 'opacity-35 hover:opacity-100' : 'opacity-90'
                  }`}
                >
                  Exit
                </button>
              </div>

              {statusMessage && (
                <div className="fixed top-12 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-md bg-black/85 border border-cyan-400/40 text-xs text-cyan-200 pointer-events-none">
                  {statusMessage}
                </div>
              )}

                {!stageAudioUnmuted && (
                  <button
                    type="button"
                    onClick={handleUnmuteStageAudio}
                    className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs sm:text-sm font-bold tracking-wide shadow-[0_8px_28px_rgba(251,191,36,0.45)] border border-amber-200 cursor-pointer whitespace-nowrap"
                  >
                    🔊 Unmute Stage Audio
                  </button>
                )}
              </>
            )
          ) : (
            <>
              {mode !== 'builder' && mode !== 'fx_setup' && (
                <CameraBar
                  activePreset={activeCamPreset}
                  onSelectPreset={handleSelectCameraPreset}
                  showCinemaOrbit={true}
                  cinemaOrbit={consoleState.cinemaOrbit}
                  onToggleCinemaOrbit={handleToggleCinemaOrbit}
                  onOpenCamPathSetup={() => setCamPathModalOpen(true)}
                />
              )}

              {mode === 'builder' && (
                <BuilderOverlay
                  selectedBlockType={selectedBlockType}
                  stageConfig={stageConfig}
                  ledConfig={ledConfig}
                  trussConfig={trussConfig}
                  workLightEnabled={workLightEnabled}
                  smartSnapEnabled={smartSnapEnabled}
                  masterPower={consoleState.masterPower}
                  ledMediaState={ledMediaState}
                  buildRotY={buildRotY}
                  buildPitchFlip={buildPitchFlip}
                  eraserMode={eraserMode}
                  selectMode={selectMode}
                  selectedCount={selectedBlockIds.length}
                  blockCount={blocks.length}
                  crowdCount={crowdCount}
                  canUndo={undoStack.length > 0}
                  canRedo={redoStack.length > 0}
                  statusMessage={statusMessage}
                  onSelectBlockType={handleSelectBlockType}
                  onChangeStageConfig={handleChangeStageConfig}
                  onChangeLedConfig={handleChangeLedConfig}
                  onChangeTrussConfig={handleChangeTrussConfig}
                  onToggleWorkLight={handleToggleWorkLight}
                  onToggleSmartSnap={handleToggleSmartSnap}
                  onUploadLedMedia={handleUploadLedMedia}
                  onClearLedMedia={handleClearLedMedia}
                  onRotate45={handleRotate45}
                  onCyclePitchFlip={handleCyclePitchFlip}
                  onFillArenaCrowd={handleFillArenaCrowd}
                  onClearCrowd={handleClearCrowd}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onToggleEraser={handleToggleEraser}
                  onToggleSelectMode={handleToggleSelectMode}
                  onSelectAll={handleSelectAll}
                  onDeselectAll={handleDeselectAll}
                  onNudgeGroup={handleNudgeGroup}
                  onRotateGroup90={handleRotateGroup90}
                  onDuplicateGroup={handleDuplicateGroup}
                  onDeleteSelected={handleDeleteSelected}
                  onClearAll={handleClearAll}
                  onSaveStage={handleOpenSaveProject}
                  onLoadStage={handleOpenLoadProject}
                  onOpenStageSets={() => setStageSetsModalOpen(true)}
                  floorPreset={consoleState.floorPreset ?? 'arena_marley'}
                  skyMood={consoleState.skyMood ?? 'night'}
                  laserOcclusion={consoleState.laserOcclusion !== false}
                  hudHidden={hudHidden}
                  onToggleHudHidden={() => setHudHidden((prev) => !prev)}
                  onFireFireworks={() =>
                    handleChangeConsole({
                      fireworksSeq: (consoleState.fireworksSeq ?? 0) + 1,
                    })
                  }
                  onChangeFloorPreset={(nextFloor) => {
                    try {
                      localStorage.setItem('beyond3d_floor_preset', nextFloor);
                    } catch {
                      // ignore quota
                    }
                    handleChangeConsole({ floorPreset: nextFloor });
                  }}
                  onChangeSkyMood={(nextSky) => {
                    try {
                      localStorage.setItem('beyond3d_sky_mood', nextSky);
                    } catch {
                      // ignore quota
                    }
                    handleChangeConsole({ skyMood: nextSky });
                  }}
                  onToggleLaserOcclusion={() =>
                    handleChangeConsole({ laserOcclusion: consoleState.laserOcclusion === false })
                  }
                  venueSurrounding={consoleState.venueSurrounding ?? 'none'}
                  timeOfDay={consoleState.timeOfDay ?? 1}
                  autoSunsetCycle={Boolean(consoleState.autoSunsetCycle)}
                  wristbandMode={consoleState.wristbandMode ?? 'off'}
                  goboPattern={consoleState.goboPattern ?? 'none'}
                  waterfallPyroActive={Boolean(consoleState.waterfallPyroActive)}
                  arenaBalloonsActive={Boolean(consoleState.arenaBalloonsActive)}
                  kineticWaveActive={Boolean(consoleState.kineticWaveActive)}
                  projectionMapping={Boolean(consoleState.projectionMapping)}
                  multiCamAuto={Boolean(consoleState.multiCamAuto)}
                  fpvDroneCam={Boolean(consoleState.fpvDroneCam)}
                  spatialAudioEnabled={Boolean(consoleState.spatialAudioEnabled)}
                  shareCopied={shareCopied}
                  onPatchAtmosphere={(patch) => {
                    if (patch.venueSurrounding) {
                      try {
                        localStorage.setItem('beyond3d_venue_surrounding', patch.venueSurrounding);
                      } catch {
                        // ignore quota
                      }
                    }
                    handleChangeConsole(patch);
                  }}
                  onTriggerStreamers={() =>
                    handleChangeConsole({
                      streamersSeq: (consoleState.streamersSeq ?? 0) + 1,
                    })
                  }
                  onShareStageLink={handleShareStageLink}
                  cameraBarNode={
                    <CameraBar
                      embedded
                      activePreset={activeCamPreset}
                      onSelectPreset={handleSelectCameraPreset}
                      showCinemaOrbit={true}
                      cinemaOrbit={consoleState.cinemaOrbit}
                      onToggleCinemaOrbit={handleToggleCinemaOrbit}
                      onOpenCamPathSetup={() => setCamPathModalOpen(true)}
                    />
                  }
                />
              )}

              {mode === 'fx_setup' && (
                <FxRigSetupOverlay
                  blocks={blocks}
                  selectedFxBlockId={selectedFxBlockId}
                  selectedFxModelType={effectiveFxModel}
                  consoleState={consoleState}
                  activeCamPreset={activeCamPreset}
                  onSelectCameraPreset={handleSelectCameraPreset}
                  onToggleCinemaOrbit={handleToggleCinemaOrbit}
                  ledConfig={ledConfig}
                  ledMediaState={ledMediaState}
                  vjStreamStatus={vjStreamStatus}
                  vjStreamCode={vjStreamCode}
                  vjStreamError={vjStreamError}
                  onSelectFxBlock={setSelectedFxBlockId}
                  onSelectFxModelType={(type) => {
                    setSelectedFxBlockId(null);
                    setSelectedFxModelType(type);
                  }}
                  onUpdateBlockCalibration={handleUpdateBlockCalibration}
                  onBatchUpdateBlockCalibrations={handleBatchUpdateBlockCalibrations}
                  onUpdateModelCalibration={handleUpdateModelCalibration}
                  onChangeConsole={handleChangeConsole}
                  onChangeLedConfig={handleChangeLedConfig}
                  onUploadLedMedia={handleUploadLedMedia}
                  onClearLedMedia={handleClearLedMedia}
                  onConnectVjStream={handleConnectVjStream}
                  onDisconnectVjStream={handleDisconnectVjStream}
                  onSaveCue={handleSaveCue}
                  onLoadCue={handleLoadCue}
                  onClearCue={handleClearCue}
                />
              )}

              {mode !== 'builder' && statusMessage && (
                <div
                  className={`fixed left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-md bg-black/85 border border-fuchsia-400/45 text-xs text-fuchsia-200 pointer-events-none whitespace-nowrap max-w-[92vw] truncate shadow-lg ${
                    mode === 'console' ? 'bottom-3' : 'top-24 sm:top-20'
                  }`}
                >
                  {statusMessage}
                </div>
              )}
            </>
          )}
        </main>
      )}

      <DualScreenModal
        open={dualModalOpen}
        role={dualRole}
        status={dualStatus}
        roomCode={dualRoomCode}
        error={dualError}
        onClose={() => setDualModalOpen(false)}
        onStartDisplay={handleStartDisplayHost}
        onConnectController={handleConnectController}
        onDisconnect={handleDisconnectDual}
      />

      <ProjectManagerModal
        open={projectModalOpen}
        initialTab={projectModalTab}
        projects={savedProjects}
        activeProjectId={activeProjectId}
        activeProjectName={activeProjectName}
        currentBlockCount={blocks.length}
        dualRole={dualRole}
        dualStatus={dualStatus}
        dualRoomCode={dualRoomCode}
        onClose={() => setProjectModalOpen(false)}
        onSaveProject={handleSaveProject}
        onLoadProject={handleLoadProject}
        onDeleteProject={handleDeleteProject}
        onExportCurrentJson={handleExportCurrentJson}
        onExportProjectJson={handleExportProjectJson}
        onImportProjectJson={handleImportProjectJson}
        onSyncStageToRemote={handleSyncStageToRemote}
        onOpenStageSets={() => {
          setProjectModalOpen(false);
          setSavedProjects(loadSavedProjects());
          setStageSetsModalOpen(true);
        }}
      />

      <StageSetsModal
        open={stageSetsModalOpen}
        currentBlockCount={blocks.length}
        customSets={customStageSets}
        savedProjects={savedProjects}
        activeProjectId={activeProjectId}
        onClose={() => setStageSetsModalOpen(false)}
        onSelectTemplate={handleSelectStageTemplate}
        onSelectCustomSet={handleSelectCustomStageSet}
        onImportCustomSet={handleImportCustomStageSet}
        onDeleteCustomSet={handleDeleteCustomStageSet}
        onExportTemplate={handleExportStageTemplate}
        onExportCustomSet={handleExportCustomStageSet}
        onExportSavedProject={handleExportSavedProjectAsStageSet}
        onSelectSavedProject={handleLoadProject}
      />

      <CinemaPathPanel
        isOpen={camPathModalOpen}
        cinemaPath={consoleState.cinemaPath}
        cinemaOrbit={consoleState.cinemaOrbit}
        onChangePath={handleChangeCinemaPath}
        onLaunchFlight={handleLaunchCinemaFlight}
        onStopFlight={handleStopCinemaFlight}
        onClose={() => setCamPathModalOpen(false)}
      />

      <HomeDashboardModal
        open={homeDashboardOpen && !showIntro && !isDisplayMode && !showFullConsole}
        appTheme={appTheme}
        onChangeAppTheme={handleChangeAppTheme}
        blockCount={blocks.length}
        shareCopied={shareCopied}
        onShareStageLink={handleShareStageLink}
        onClose={() => setHomeDashboardOpen(false)}
        onEnterBuilder={() => {
          setHomeDashboardOpen(false);
          handleChangeMode('builder');
        }}
        onEnterFxSetup={() => {
          setHomeDashboardOpen(false);
          handleChangeMode('fx_setup');
        }}
        onOpenStageSets={() => {
          setHomeDashboardOpen(false);
          setSavedProjects(loadSavedProjects());
          setStageSetsModalOpen(true);
        }}
        onEnterLiveConsole={() => {
          setHomeDashboardOpen(false);
          handleChangeMode('console');
        }}
        onOpenUserGuide={() => {
          setSettingsInitialTab('guide');
          setSettingsDrawerOpen(true);
        }}
        onOpenSettings={() => {
          setSettingsInitialTab('general');
          setSettingsDrawerOpen(true);
        }}
      />

      <AppSettingsDrawer
        open={settingsDrawerOpen}
        initialTab={settingsInitialTab}
        appTheme={appTheme}
        onChangeAppTheme={handleChangeAppTheme}
        startupSoundEnabled={appAudioSettings.startupSoundEnabled}
        ambientMusicEnabled={appAudioSettings.ambientMusicEnabled}
        ambientVolume={appAudioSettings.ambientVolume}
        autoDjDropMacrosEnabled={consoleState.autoDjDropMacrosEnabled !== false}
        onClose={() => setSettingsDrawerOpen(false)}
        onToggleStartupSound={(next) =>
          setAppAudioSettings((prev) => ({ ...prev, startupSoundEnabled: next }))
        }
        onPreviewWelcomeSound={() => {
          void triggerWelcomeIntro(true);
          flashStatus(t.welcomeChimeReady);
        }}
        onToggleAmbientMusic={(next) => {
          if (next) void ambientAudio.start(appAudioSettings.ambientVolume);
          else ambientAudio.stop(350);
          setAppAudioSettings((prev) => ({ ...prev, ambientMusicEnabled: next }));
        }}
        onChangeAmbientVolume={handleChangeAmbientVolume}
        onToggleAutoDjDrops={(next) =>
          handleChangeConsole({ autoDjDropMacrosEnabled: next })
        }
        onOpenStageSets={() => {
          setHomeDashboardOpen(false);
          setSavedProjects(loadSavedProjects());
          setStageSetsModalOpen(true);
        }}
        onGoToLiveConsole={() => {
          setHomeDashboardOpen(false);
          handleChangeMode('console');
        }}
        floorPreset={consoleState.floorPreset ?? 'arena_marley'}
        skyMood={consoleState.skyMood ?? 'night'}
        laserOcclusion={consoleState.laserOcclusion !== false}
        onChangeFloorPreset={(nextFloor) => {
          try {
            localStorage.setItem('beyond3d_floor_preset', nextFloor);
          } catch {
            // ignore
          }
          handleChangeConsole({ floorPreset: nextFloor });
        }}
        onChangeSkyMood={(nextSky) => {
          try {
            localStorage.setItem('beyond3d_sky_mood', nextSky);
          } catch {
            // ignore
          }
          handleChangeConsole({ skyMood: nextSky });
        }}
        onToggleLaserOcclusion={(next) => handleChangeConsole({ laserOcclusion: next })}
      />

      {showIntro && (
        <IntroSplashScreen
          onUserInteract={() => {
            void triggerWelcomeIntro(false);
          }}
          onFadeStart={() => {
            setIntroFading(true);
            void triggerWelcomeIntro(false);
          }}
          onComplete={() => setShowIntro(false)}
        />
      )}
    </div>
  );
}
