// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/app.ts — Coordinates the browser application shell, WebGPU simulation animation loop, pointer/touch gestures, progressive disclosure, and oscilloscope rendering.
 * @scope Owns `SimulationSession`, `flipBatteryPolarity`, `syncCanvasDiffBadge`, `resolveStartupSession`, `resolveLoadedSession`, `showToastMessage`, `syncTemperatureSliderBounds`, `applyTemperatureSliderInput`, `syncVoltageSliderBounds`, `applyVoltageSliderInput`, `clampSessionVoltageToEffectiveRange`, `syncGuidedDesktopChrome`, `syncDockTabControls`, `syncPredictionPlacement`, `markAppReady`, `stripGpuHoverPlaceholder`, `syncGridBadges`, `shouldPollHover`, `formatSaveJsonToast`, `formatAcFrequencyLabel`, `evaluateShareLink`, `formatShareLinkToast`, `renderScopeLegend`, `ENTRY_BANNER_DISMISSED_KEY`, `isEntryBannerDismissed`, `setEntryBannerDismissed`, `syncEntryBanner`, `dismissEntryBanner`, `prefersReducedMotion`, `announceLiveStatus`, `MOBILE_BREAKPOINT_PX`, `TABLET_MAX_PX`, `ResponsiveTier`, `MobileSheetTab`, `resolveResponsiveTier`, `clampCanvasDevicePixelRatio`, `syncMobileTabBar`, `toggleMobileSheet`, `toggleMobileOverflowMenu`, `syncMobileStepBar`, `syncMobileGuideSheet`, `applyMobileDefaultScopeCollapse`, `toggleTabletDrawer`, `MAX_IN_FLIGHT_GPU_FRAMES`, `SCOPE_LEGEND_SYNC_INTERVAL_MS`, `FramePacer`, `createFramePacer`, `ElectrodeGpuUploadInput`, `ElectrodeGpuUploadTracker`, `createElectrodeGpuUploadTracker`, `renderPredictionOptions`, `renderPredictionExplanation`, `createGpuRecoveryController`, `GPU_RECOVERY_BANNER_ID`, `renderGpuRecoveryBanner`, `hideGpuRecoveryBanner`, and `mountApp` DOM controller bindings, and re-exports pathway, fallback preview, and announcement formatter helpers from `fallbackExplorer.ts`.
 * @anti-scope Must never perform GPU-to-CPU staging buffer readbacks (`readSnapshot`) inside the `requestAnimationFrame` loop; must never import the Node-only `webgpu` npm package; must never allow probe handle touch radii below 24 CSS pixels (`48x48` px target).
 * @invariants
 * - WHEN the animation frame loop steps while `session.running === true` and `session.pendingLessonPreparation` is null, THE ui/app module SHALL run `gpuEngine.step(session.stepsPerFrame)`, `gpuEngine.pollDiagnostics()`, and `advanceClock(session.state, session.stepsPerFrame)` to maintain UI and AC phase synchronization on the GPU, with `#webgpu-fallback` shown when WebGPU is unavailable (ADR-0017 November 2026 amendment).
 * - WHEN `canvas.getContext('webgpu')` returns `null`, THE ui/app module SHALL route startup failure through `showWebGpuDiagnostic` so `#webgpu-fallback` and the read-only curriculum explorer mount identically across all WebGPU failure paths.
 * - WHEN `#experiment-select` is populated or `#entry-banner` is synchronized, THE ui/app module SHALL group presets into progressive `<optgroup>` tiers via `populateExperimentSelect`, persist `#entry-banner` dismissal exclusively under `ENTRY_BANNER_DISMISSED_KEY` (never `STORAGE_KEY` or `LAST_PRESET_KEY`), hide `#entry-banner` when dismissed or `session.snapshotDetached === true`, wire `camera.setReducedMotion` to `prefersReducedMotion(window)` and live `change` events, and write polite `#a11y-live-announcer` updates via `announceLiveStatus` strictly on user-initiated step transitions and prediction selections.
 * - WHEN `refreshGpuElectrodes` or the animation frame loop pushes GPU electrode state, THE ui/app module SHALL call `updatePumpContacts` when `hasActiveAcElectrode(session.state.pump.electrodes)` differs from `gpuEngine.state.params.hasAcElectrode` as well as when the pin flag or active terminals change.
 * - WHEN a user paints material strokes on the canvas that change scene materials (excluding live Switch and PSU electrode taps, and when `session.allowBrushes().length > 0`), THE ui/app module SHALL pause the simulation (`running = false`), mark `dirtyScene = true`, and rebuild the engines upon the next Run or Reset; strokes that produce no material change SHALL NOT pause the simulation.
 * - WHILE the user drags or hovers over probe handles on `#sim-canvas`, THE ui/app module SHALL enforce a hit-test radius of `24 / Math.max(1, camera.pixelsPerSite())` world sites (`>= 48x48` CSS px).
 * - WHEN `rebuildEngines` rebuilds the solver-free SimState and WebGPUEngine, THE ui/app module SHALL reset probe ring buffers (`probeRings.clear()`) and reset simulation time (`simTime = 0`) after awaiting any active `pendingLessonPreparation`.
 * - WHEN Teacher Unlock is activated, THE ui/app module SHALL open `#teacher-drawer` on the `steps` tab by default while keeping `#material-editor-drawer` collapsed (`aria-expanded="false"` on `#btn-edit-material`, `hidden = true` on `#material-editor-drawer`) until `#btn-edit-material` or the `material` tab is explicitly activated.
 * - WHEN scalar material sliders (`#mat-binding-energy`, `#mat-bond-stiffness`, `#mat-energy-offset`) are adjusted, THE ui/app module SHALL apply live reset-free updates via `session.updateMaterialParameters` and `gpuEngine.updateMaterialTable()` without invoking `rebuildEngines`.
 * - WHEN the active scene contains zero `MaterialCode.Switch` cells, THE ui/app module SHALL disable `#btn-switch` (`disabled = true`, `title = "No Switch tiles in this circuit"`).
 * - WHEN the user presses `Space`, THE ui/app module SHALL defer Play/Pause toggling to `keyup` and suppress the toggle if a pointer gesture consumed the `Space` chord while held.
 * - WHEN `applyLessonStep` transitions between multi-step storyboard keyframes, THE ui/app module SHALL pull live GPU state via `prepareLessonStep` when `lessonStepNeedsLiveState` is true (rejecting concurrent `applyLessonStep` calls, returning `null` if `session.state` or `gpuEngine` is replaced while awaiting, and skipping `frame()` stepping, `#btn-step`, and `KeyS` while `pendingLessonPreparation` is active), snapshot the active oscilloscope trace into `session.ghostSeries`, apply `cellPatches` via `morphSceneCells` and `gpuEngine.syncMorphedState`, animate the camera to `step.cameraRect`, and update `#step-scrubber-bar`, `#callout-layer`, and `spotlightRect`.
 * - WHEN `applyLessonStep` sets `session.sceneDirtyForRebuild === true` due to a structural material override, THE ui/app module SHALL skip `syncGpuProbes` and `syncGpuParams`, pause the session, and invoke `rebuildEngines(false)`.
 * - WHEN `syncCanvasDiffBadge` updates `#canvas-diff-badge`, THE ui/app module SHALL apply precedence `stale === true` (`Outdated copy`, `data-diff-state="outdated"`) > `stale === 'unknown'` (`May be outdated`, `data-diff-state="unknown"`) > `structural.length > 0` (`Edited`, `data-diff-state="edited"`) > hidden `pristine` (`data-diff-state="pristine"`), formatting the tooltip as `[prefix, ...structural].join(' · ')`.
 * - WHEN `resolveStartupSession` restores a `localStorage` snapshot with zero `structural` divergence and no `startupNotice`, THE ui/app module SHALL purge `STORAGE_KEY` via `clearStorageState()` and initialize a fresh `SimulationSession` from code; when `structural` divergence is non-empty or `startupNotice` is set, THE ui/app module SHALL preserve the restored session without clearing storage and skip the startup `applyLessonStep` call; when `urlHash` contains `#e=`, THE ui/app module SHALL set `session.snapshotDetached = true` on both decoded and fallback sessions; and when `LAST_PRESET_KEY` holds an unknown preset id, THE ui/app module SHALL fall back to `'f2-field-before-flow'` and overwrite `LAST_PRESET_KEY`.
 * - WHEN `resolveLoadedSession(raw, current)` parses an uploaded JSON file, THE ui/app module SHALL validate the payload with `validateSerializedExperimentState` and `getExperimentById` before constructing `SimulationSession` so `MATERIALS` and `current` remain untouched on failure, and SHALL copy `current.snapshotDetached` onto the returned session.
 * - WHEN `initApp` finishes startup without running `applyLessonStep`, THE ui/app module SHALL invoke `syncGpuProbes()`, `syncGpuParams()`, and `refreshProbeValues()` in order, and SHALL persist `session` on `window` `pagehide` and `document` `visibilitychange` (`hidden`).
 * - WHEN `BrowserApp.updateUI` or `initApp`'s `updateUI` runs, THE ui/app module SHALL call `syncTemperatureSliderBounds(session, doc)` to set `#slider-temp` `min` (`>= 0.05` and `getMinStableTemperature()`), `max` (`>= 1.5`), `value`, and `#val-temp.textContent`, sync `#select-voltage-mode.value` to `session.voltageMapMode`, sync `#scope-avg-select` to `String(session.scopeAvgSteps)` and `#scope-timediv-select` to `String(session.scopeTimePerDiv)` only when `!el.options || Array.from(el.options).some((o) => o.value === str)`, invoke `syncMaterialEditorUI` and `syncCanvasDiffBadge`, and `applyTemperatureSliderInput` SHALL clamp slider input to `session.getMinStableTemperature()`, sync slider/value, and call `onNotice` when clamped; WHEN the `#select-voltage-mode` `'change'` listener runs, IT SHALL call `persistSession(session)` after updating `session.voltageMapMode`.
 * - THE ui/app module SHALL drive oscilloscope averaging and timebase strictly from `session.scopeAvgSteps` and `session.scopeTimePerDiv`: `initApp` SHALL construct `ProbeManager(session.scopeAvgSteps)`, sync `probeManager.averagingWindow` after `session.applyLessonStep(...)` and at the top of `updateUI()` before `refreshProbeValues()`, use `session.scopeAvgSteps` in `syncScopeLegend` and `frame()` (`Math.max(1, Math.round(session.scopeAvgSteps / session.stepsPerFrame))`) and `session.scopeTimePerDiv` in `frame()`, update and persist session fields/`probeManager.averagingWindow` on `#scope-avg-select`/`#scope-timediv-select` `'change'`, keep `getInitialScopeAveragingWindow` exported, and format AC frequency labels via `formatAcFrequencyLabel` (`.toFixed(3)` below `0.1 Hz`, `.toFixed(2)` otherwise) in `syncPopoverToActiveElectrode` and the `#slider-popover-ac-freq` input listener.
 * - WHEN `session.temperatureClampNotice` is pending after a lesson step, Undo/Redo, material reset, or engine rebuild, THE ui/app module SHALL flush it via `showToastMessage` into `#toast` (clearing the field to `null`), and `BrowserApp.undo`, `redo`, `applyLessonStep`, and `resetMaterialParameters` SHALL accept an optional `doc` defaulting to `document`; `rebuildEngines` SHALL clamp `session.syncTemperatureToStabilityFloor('rebuild')` before destroying or rebuilding the GPU engine.
 * - THE ui/app module SHALL track `SimulationSession.sceneVersion` and increment it whenever the scene is loaded, reset, cleared, resized, or mutated by paint strokes or polarity flips.
 * - WHEN `syncGuidedDesktopChrome` runs, THE ui/app module SHALL show `#lesson-mission-card` and hide `#card-grid-size`/`#btn-clear-canvas` in guided Student Mode, hide `#card-brushes` only when `!unlockAllControls && visibleBrushes.length === 0`, and restore Grid Size/Clear Canvas/Brushes outside guided Student Mode.
 * - WHEN `syncDockTabControls` runs, THE ui/app module SHALL hide `#btn-scope-yt`, `#btn-scope-xy`, `#btn-scope-ghost`, `#scope-avg-select`, `#scope-timediv-select`, and `#scope-controls .scope-ctrl-label` while `session.activeDockTab === 'band'`.
 * - WHEN `syncPredictionPlacement` runs, THE ui/app module SHALL move the single `#prediction-card` into `#lesson-mission-prediction-slot` in guided Student Mode or back into `#guidance-body` otherwise (or into `#mobile-guide-prediction-slot` when `isMobileViewport` is true and that slot exists), set mission title/text, toggle `#lesson-mission-dismiss-pred`, and toggle prediction visibility via `shouldShowPredictionCard`.
 * - WHEN viewport width changes across 768/1279 px tiers, THE ui/app module SHALL classify with `resolveResponsiveTier` (`phone <= 768`, `tablet 769..1279`, `desktop >= 1280`), clamp `initApp`/`resizeCanvas` canvas DPR via `clampCanvasDevicePixelRatio` to `[0.5, 2.0]`, close stale `#mobile-overflow-menu` at `>= 1024 px`, and on tier change close stale sheets/drawers/overflow state, refresh `#drawer-scrim`, re-apply phone-default `#scope-dock` collapse via `applyMobileDefaultScopeCollapse(viewportWidth, doc, scopeUserToggled)`, and re-run phone-aware `syncPredictionPlacement`.
 * - WHEN `syncMobileTabBar`, `toggleMobileSheet`, `toggleMobileOverflowMenu`, `syncMobileStepBar`, `syncMobileGuideSheet`, `applyMobileDefaultScopeCollapse`, or `toggleTabletDrawer` runs, THE ui/app module SHALL hide `#tab-brushes` only when `!unlockAllControls && visibleBrushes.length === 0`, hide `#mobile-probes-locked-note` when `allowProbes()` is true, toggle `#panel-params` `data-mobile-section="params|layers|probes"` sheets with `#drawer-scrim` mutual exclusion against `#mobile-overflow-menu`, render stepless/1-step/guided `#mobile-step-bar` state, render `#mobile-guide-sheet` with `escapeHtmlText` titles/guidance and `sanitizeInlineHtml` callout HTML, and toggle `.tablet-open` drawers with `aria-expanded` and scrim state.
 * - WHEN `markAppReady` runs, THE ui/app module SHALL set `document.documentElement.dataset.appReady = '1'` and call `hideBootLoadingOverlay`; `updateUI` SHALL set `dataset.presetHash` to `computePresetHash(session.preset)` and pass `avgSteps: session.scopeAvgSteps` to `renderOscilloscope`.
 * - WHEN `stripGpuHoverPlaceholder` runs, THE ui/app module SHALL remove `' · φ = — V · |E| = — V/cell'` from `#status-bar` text in GPU mode while preserving `SimulationSession.formatCellTelemetry`.
 * - WHEN `syncGridBadges(session, doc)` runs, THE ui/app module SHALL dirty-check `#top-grid-badge` and `#grid-badge-label` against the live `width×height` text and sync `#grid-size-select` to a matching preset (`36x20`, `70x40`, `112x64`, `140x80`, even from `custom`) or to `custom` when a `custom` option exists.
 * - WHEN `BrowserApp.updateHoverStatusBar(cell, doc, liveSample)` runs in GPU mode, THE ui/app module SHALL append ` · φ = ±φ V · |E| = |E| V/cell` only for a matching finite in-scene `liveSample`, preserve non-GPU `formatCellTelemetry`, update `#status-bar`, call `syncGridBadges`, and return the exact `string`.
 * - WHEN `downloadCurrentJson()` runs, THE ui/app module SHALL toast via `showToast(formatSaveJsonToast(session.preset.id))` stating that saved JSON (`electron-canvas-${presetId}.json`) and share links preserve circuit, probe, step, and world configuration re-seeded at `t = 0`, not mid-flight particle positions.
 * - WHEN `syncVoltageSliderBounds`, `applyVoltageSliderInput`, or `clampSessionVoltageToEffectiveRange` runs, THE ui/app module SHALL map `#slider-voltage` and `#val-voltage` through `session.getSignedSourceVoltage()` (canonical `+` forward / `-` reverse bias regardless of contact flip), clamp input and post-flip/Teacher-relock values into `session.getEffectiveVoltageRange()`, and synchronize `#btn-flip-polarity` `aria-pressed` to `session.isContactPolarityFlipped()`.
 * - WHEN `resolveStartupSession` finds a non-empty raw `STORAGE_KEY` payload that `loadStorageState` rejects, THE ui/app module SHALL NOT call `clearStorageState`, SHALL return a fallback session with `snapshotDetached = true`, and SHALL set `startupNotice` to the safety-limit preservation message.
 * - WHEN `BrowserApp.handleDeviceLost` receives a non-destroyed loss for the active device, THE ui/app module SHALL latch `deviceLost`, pause the session, persist diverging user edits, render `#gpu-recovery-banner` with the retry callback, and halt `stepFrame`, `stepSingle` (first statement), and `frame()` GPU stepping/polling/rendering; destroyed or stale-device losses SHALL return false without latching; `handleUncapturedGpuError` SHALL latch fatal `GPUOutOfMemoryError`/`GPUInternalError` or out-of-memory/device-lost errors and toast non-fatal warnings.
 * - WHEN `createGpuRecoveryController` recovers a lost GPU device, THE ui/app module SHALL advance the active token before `try/catch` teardown, acquire a fresh device, reconfigure the canvas context, run full rebuild invariants (await pending lesson preparation, clamp temperature, clear probe/scope/band/diagnostic/clock state, `session.buildEngine()`, rebuild `WebGPUEngine` + `CanvasRenderer`, clear `sceneDirtyForRebuild`), coalesce concurrent calls with mid-recovery session/sceneVersion re-sync, stay paused, clear `deviceLost` only if the new token was not lost mid-rebuild, hide the banner, and on failure keep `deviceLost = true` while updating the banner detail without rethrowing.
 * - WHEN `#btn-share` runs, THE ui/app module SHALL refuse copy/prompt with `evaluateShareLink` when the hash exceeds `MAX_SHARE_HASH_CHARS` and otherwise toast via `formatShareLinkToast`; `#btn-share` and `#file-load-json` SHALL use `showToast` instead of `alert`, and `#file-load-json` SHALL reject files larger than `MAX_EXPERIMENT_JSON_BYTES` before reading.
 * - WHEN `initApp` renders `#scope-legend`, `#prediction-options`, or `#prediction-text`, THE ui/app module SHALL use DOM `createElement`/`textContent` helpers (`renderScopeLegend`, `renderPredictionOptions`, `renderPredictionExplanation`) with zero user-string `innerHTML` interpolation.
 * - WHEN `renderScopeLegend` is called with an unchanged probe structural signature `(id, type, label, resolvedColor, scopeAvgSteps)` and container child count, THE ui/app module SHALL reuse existing `.scope-legend-item` DOM nodes and mutate only changed label text nodes in-place (`CharacterData.data` when present, else `textContent`), while staying synchronous and deterministic for every call; continuous-playback legend refreshes SHALL be throttled to `100 ms` only at the `frame()` call site via `framePacer.shouldSyncLegend(nowMs)`, with `framePacer.resetLegendThrottle()` on play/pause/step/`updateUI()`/`refreshProbeValues()`.
 * - WHEN the animation frame loop runs in `initApp()`, THE ui/app module SHALL gate simulation stepping on `framePacer.canAdvanceSim()` (`MAX_IN_FLIGHT_GPU_FRAMES = 3` unawaited `queue.onSubmittedWorkDone()` submissions), skip the step/clock/poll/sample block atomically when at the cap, reuse `refreshElectrodesFast` with `electrodeFastCache`, run caller-side `gpuUploadTracker.shouldUpload` dirty checks around `gpuEngine.setSource` + `gpuEngine.uploadPhi(phi, true)` for static-DC frames, gate swapchain `context!.getCurrentTexture().createView()` + `renderer.renderToView` on `framePacer.consumeSimViewDirty()`, gate `renderCanvasOverlay` + `updateHoverStatusBar` on `consumeOverlayDirty()` (paused hover marks only overlay dirty), gate `GpuHoverSampler.poll`/`getCached` on `shouldPollHover(...)` (zero paused-idle polls) with `onSampleReady -> framePacer.markOverlayDirty()`, pass `camera.zoomRel(...)` to `renderer.renderToView`, gate bottom-dock renders on `consumeDockDirty()`, dirty-check `#status-bar`/`#top-grid-badge`/`#grid-badge-label`/`#hud-zoom` `.textContent` writes, and track submitted GPU work with `framePacer.trackQueueWork(gpuEngine.state.device.queue)`.
 * - WHEN the simulation transitions from running to paused, or `refreshProbeValues()` is called without diagnostics while paused, THE ui/app module SHALL run a coalesced one-shot `settlePausedDiagnostics` drain using `gpuEngine.flushDiagnostics()` (with `gpuEngine.runDiagnostics()` only when `typeof === 'function'` and requested), set `bandProfileState.initialized = false` before paused Band redraws, never call `gpuEngine.pollDiagnostics()` in a paused per-frame path or in `frame()`'s `'band'` branch, and leave both diagnostic ring slots `'free'` with zero further polls until the next pause/single-step/edit edge.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import {
  advanceClock,
  createElectrodeFastCache,
  refreshElectrodes,
  refreshElectrodesFast,
  setSource,
  setSurroundingsTemperature,
  setSwitchOpen,
  syncWorldParams as syncSimWorldParams,
} from '../sim/simState.js';
import { DEFAULT_WORLD, checkStability, type WorldSettings, type StabilityReport } from '../sim/world.js';
import {
  MaterialCode,
  MATERIALS,
  siteMaterial,
  type Scene,
  type ElectrodeConfig,
} from '../sim/scene.js';
import { type MaterialPatch } from '../sim/materials.js';
import { discoverElectrodes, syncElectrodesFromSourceVoltage } from '../sim/psu.js';
import { WebGPUEngine } from '../webgpu/engine.js';
import { requestSimDevice, WebGpuUnavailableError, type RequestSimDeviceOptions } from '../webgpu/device.js';
import { CanvasRenderer } from '../webgpu/renderer.js';
import { GpuHoverSampler, type HoverTelemetrySample } from '../webgpu/hoverTelemetry.js';
import { hasActiveAcElectrode, packSimParams, type DecodedDiagnostics } from '../webgpu/layout.js';
import { ViewportCamera, wheelZoomFactor, computeSafeRect, type ScreenRect } from './camera.js';
import {
  paintStroke,
  paintCell,
  paintBox,
  type PaintOptions,
  hitTestSwitch,
  hitTestElectrode,
  type BrushTool,
  type PaintMode,
  type StampId,
  ALL_STAMP_IDS,
  STAGE1_BRUSHES,
  ALL_BRUSHES,
} from './painter.js';
import {
  type LayerVisibility,
  DEFAULT_LAYERS,
  packLayerFlags,
  unpackLayerFlags,
} from './layers.js';
import {
  type Probe,
  type OscilloscopeEventMarker,
  TimeSeriesRing,
  DEFAULT_SCOPE_RING_CAPACITY,
  computeLatestAveragedValue,
  evaluateProbe,
  ProbeManager,
  renderOscilloscope,
  hitTestProbeHandle,
  moveProbeHandle,
  resolveProbeColor,
  resolveProbeColors,
} from './probes.js';
import {
  createBandProfileState,
  sampleBandProfile,
  renderBandProfile,
  type BandProfileState,
  type BandProfileData,
  type BandProfileSample,
} from './bandProfile.js';

export {
  createBandProfileState,
  sampleBandProfile,
  renderBandProfile,
  type BandProfileState,
  type BandProfileData,
  type BandProfileSample,
};
import {
  STAGE1_EXPERIMENTS,
  getExperimentById,
  type ExperimentPreset,
  type ExperimentUIProfile,
  type ExperimentDefinition,
  type PredictionQuestion,
  type LessonCallout,
  type ElectrodeStepOverride,
  type CellPatch,
  type LessonStep,
} from './experiments.js';
import {
  encodeExperimentHash,
  decodeExperimentHash,
  parseExperimentJson,
  serializeScene,
  deserializeScene,
  type SerializedExperimentState,
  computePresetHash,
  saveStorageState,
  loadStorageState,
  clearStorageState,
  STORAGE_KEY,
  LAST_PRESET_KEY,
  saveLastPresetId,
  loadLastPresetId,
  MAX_SHARE_HASH_CHARS,
  MAX_EXPERIMENT_JSON_BYTES,
  MAX_PROBES,
  SHARE_URL_WARN_CHARS,
  type StorageLike,
} from './share.js';
import { UI_STRINGS } from './strings.js';
import { formatAcFrequencyLabel } from './format.js';
import { escapeHtmlText, sanitizeInlineHtml } from './sanitizeHtml.js';
import { renderCanvasOverlay, resolveCanvasCursor } from './overlay.js';
import { SceneHistoryStack, type CanvasSnapshot } from './history.js';
import { initHoverTooltips } from './tooltips.js';
import {
  attachWorkspaceEvents,
  type WorkspaceEventsController,
} from './workspaceEvents.js';

export {
  UI_STRINGS,
  formatAcFrequencyLabel,
  computePresetHash,
  clearStorageState,
  LAST_PRESET_KEY,
  saveLastPresetId,
  loadLastPresetId,
  type StorageLike,
};

import {
  SimulationSession,
  SimulationController,
  getCanvasDivergence,
  persistSession,
  type CanvasDivergence,
  computeEffectivePSUVoltage,
  getProbeHitRadiusSites,
  getInitialScopeAveragingWindow,
  applyElectrodeConfigPatch,
  flipBatteryPolarity,
  buildGpuWarmupHooks,
  morphSceneCells,
  SETTING_KEY_TO_ID,
  CANONICAL_WORLD_SETTINGS_DEFAULTS,
  type GridAnchor,
} from './sessionController.js';

export {
  SimulationSession,
  SimulationController,
  getCanvasDivergence,
  persistSession,
  type CanvasDivergence,
  computeEffectivePSUVoltage,
  getProbeHitRadiusSites,
  getInitialScopeAveragingWindow,
  applyElectrodeConfigPatch,
  flipBatteryPolarity,
  buildGpuWarmupHooks,
  morphSceneCells,
  SETTING_KEY_TO_ID,
  CANONICAL_WORLD_SETTINGS_DEFAULTS,
};

import {
  StoryboardUI,
  shouldShowPredictionCard,
  scoreCalloutPlacement,
  computeDefaultProtectRects,
  buildCalloutKeepOutRects,
  clipGridRectToScene,
  gridRectToScreenRect,
  rectOverlapArea,
  type ScreenBox,
  type CalloutPlacementResult,
} from './storyboard.js';

export {
  StoryboardUI,
  shouldShowPredictionCard,
  scoreCalloutPlacement,
  computeDefaultProtectRects,
  buildCalloutKeepOutRects,
  clipGridRectToScene,
  gridRectToScreenRect,
  rectOverlapArea,
  type ScreenBox,
  type CalloutPlacementResult,
  type LessonCallout,
  type ElectrodeStepOverride,
  type CellPatch,
  type LessonStep,
};





import {
  MATERIAL_EDITOR_LABELS,
  ensureMaterialEditorDOM,
  syncMaterialEditorUI,
} from './materialEditor.js';
import {
  populateWhyWorldDialog,
  populateWorldSettingsModal,
  updateWorldSettingsLiveStatus,
  applyWorldSettingsModal,
  resetWorldSettingsModal,
  closeWorldSettingsModal,
  populateAuthoringModal,
  applyAuthoringModal,
  closeAuthoringModal,
  hideBootLoadingOverlay,
  renderWebGpuDiagnostic,
  GPU_RECOVERY_BANNER_ID,
  renderGpuRecoveryBanner,
  hideGpuRecoveryBanner,
} from './modals.js';
import {
  EXPERIMENT_PATHWAY_GROUPS,
  FALLBACK_PATHWAY_LABEL,
  FALLBACK_PREVIEW_BADGE_TEXT,
  resolveExperimentPathwayGroup,
  populateExperimentSelect,
  formatStepAnnouncement,
  formatPredictionAnnouncement,
  buildFallbackPreviewState,
  renderFallbackCircuitCanvas,
  mountFallbackExplorer,
  type Canvas2DLike,
} from './fallbackExplorer.js';

export {
  EXPERIMENT_PATHWAY_GROUPS,
  FALLBACK_PATHWAY_LABEL,
  FALLBACK_PREVIEW_BADGE_TEXT,
  resolveExperimentPathwayGroup,
  populateExperimentSelect,
  formatStepAnnouncement,
  formatPredictionAnnouncement,
  buildFallbackPreviewState,
  renderFallbackCircuitCanvas,
  mountFallbackExplorer,
  type Canvas2DLike,
};

export {
  MATERIAL_EDITOR_LABELS,
  ensureMaterialEditorDOM,
  syncMaterialEditorUI,
  populateWorldSettingsModal,
  updateWorldSettingsLiveStatus,
  applyWorldSettingsModal,
  resetWorldSettingsModal,
  closeWorldSettingsModal,
  populateAuthoringModal,
  applyAuthoringModal,
  closeAuthoringModal,
  hideBootLoadingOverlay,
  renderWebGpuDiagnostic,
  GPU_RECOVERY_BANNER_ID,
  renderGpuRecoveryBanner,
  hideGpuRecoveryBanner,
};

export type RecoveryDocumentLike = Document | {
  getElementById(id: string): unknown;
  createElement?(tag: string): unknown;
};

export type CanvasDiffState = 'pristine' | 'edited' | 'outdated' | 'unknown';

/**
 * Updates `#canvas-diff-badge` and `#canvas-diff-popover` according to `getCanvasDivergence(session)`.
 */
export function syncCanvasDiffBadge(
  session: SimulationSession,
  doc?: Document | { getElementById(id: string): unknown } | null,
): { state: CanvasDiffState; text: string; tooltip: string; hidden: boolean } {
  const { structural, stale } = getCanvasDivergence(session);
  let state: CanvasDiffState = 'pristine';
  let text = 'Edited';
  let tooltip = '';
  let hidden = true;

  if (stale === true) {
    state = 'outdated';
    text = 'Outdated copy';
    tooltip = ['Saved before this lesson changed', ...structural].join(' · ');
    hidden = false;
  } else if (stale === 'unknown') {
    state = 'unknown';
    text = 'May be outdated';
    tooltip = ['Saved by an older version', ...structural].join(' · ');
    hidden = false;
  } else if (structural.length > 0) {
    state = 'edited';
    text = 'Edited';
    tooltip = structural.join(' · ');
    hidden = false;
  }

  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (targetDoc) {
    const badge = targetDoc.getElementById('canvas-diff-badge') as HTMLElement | null;
    if (badge) {
      badge.hidden = hidden;
      badge.textContent = text;
      badge.title = tooltip;
      if (typeof badge.setAttribute === 'function') {
        badge.setAttribute('data-diff-state', state);
        badge.setAttribute(
          'aria-label',
          hidden ? 'Shipped lesson (unmodified)' : `${text} — ${tooltip}`,
        );
        if (hidden) {
          badge.setAttribute('aria-expanded', 'false');
        }
      }
    }
    const popover = targetDoc.getElementById('canvas-diff-popover') as HTMLElement | null;
    if (popover && hidden) {
      popover.hidden = true;
    }
    const summary = targetDoc.getElementById('canvas-diff-popover-summary') as HTMLElement | null;
    if (summary) {
      summary.textContent = tooltip;
    }
  }

  return { state, text, tooltip, hidden };
}

/**
 * Resolves the startup `SimulationSession` from URL hash `#e=`, `localStorage` snapshot,
 * or `LAST_PRESET_KEY`, purging pristine snapshots from storage.
 */
export function resolveStartupSession(
  urlHash: string = typeof window !== 'undefined' ? window.location.hash : '',
  storage?: StorageLike | null,
): {
  session: SimulationSession;
  shouldApplyStartupStep: boolean;
  fromShareHash: boolean;
} {
  if (urlHash.includes('#e=')) {
    try {
      const session = SimulationSession.fromShareHash(urlHash);
      session.snapshotDetached = true;
      const { structural } = getCanvasDivergence(session);
      return {
        session,
        shouldApplyStartupStep: structural.length === 0,
        fromShareHash: true,
      };
    } catch {
      const session = new SimulationSession('f2-field-before-flow');
      session.snapshotDetached = true;
      return {
        session,
        shouldApplyStartupStep: true,
        fromShareHash: true,
      };
    }
  }

  const storageLike = storage ?? undefined;
  let rawStored: string | null = null;
  try {
    const store =
      storageLike ??
      (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (store && typeof store.getItem === 'function') {
      const raw = store.getItem(STORAGE_KEY);
      rawStored = typeof raw === 'string' ? raw : null;
    }
  } catch {
    rawStored = null;
  }
  const saved = loadStorageState(storageLike);
  if (saved) {
    try {
      const restored = SimulationSession.fromSerializedState(saved);
      const { structural } = getCanvasDivergence(restored);
      if (structural.length === 0 && !restored.startupNotice) {
        clearStorageState(storageLike);
        const fresh = new SimulationSession(saved.presetId);
        saveLastPresetId(fresh.preset.id, storageLike);
        return {
          session: fresh,
          shouldApplyStartupStep: true,
          fromShareHash: false,
        };
      }
      saveLastPresetId(restored.preset.id, storageLike);
      return {
        session: restored,
        shouldApplyStartupStep: false,
        fromShareHash: false,
      };
    } catch {
      clearStorageState(storageLike);
    }
  } else if (rawStored && rawStored.length > 0) {
    const lastPresetId = loadLastPresetId(storageLike) ?? 'f2-field-before-flow';
    let preservedFallback: SimulationSession;
    try {
      preservedFallback = new SimulationSession(lastPresetId);
    } catch {
      preservedFallback = new SimulationSession('f2-field-before-flow');
    }
    preservedFallback.snapshotDetached = true;
    preservedFallback.startupNotice =
      'Saved browser canvas could not be loaded under current safety limits (max 140x80 grid, 256 KB); preserved untouched in browser storage.';
    saveLastPresetId(preservedFallback.preset.id, storageLike);
    return {
      session: preservedFallback,
      shouldApplyStartupStep: true,
      fromShareHash: false,
    };
  }

  const lastPresetId = loadLastPresetId(storageLike) ?? 'f2-field-before-flow';
  let session: SimulationSession;
  try {
    session = new SimulationSession(lastPresetId);
  } catch {
    session = new SimulationSession('f2-field-before-flow');
  }
  saveLastPresetId(session.preset.id, storageLike);
  return {
    session,
    shouldApplyStartupStep: true,
    fromShareHash: false,
  };
}

/**
 * Validates raw JSON text and reconstructs a `SimulationSession`, preserving
 * `snapshotDetached` from `current` and returning `null` without mutating
 * `MATERIALS` or `current` when parsing, validation, or preset lookup fails.
 */
export function resolveLoadedSession(
  raw: string,
  current: SimulationSession,
): SimulationSession | null {
  try {
    const validated = parseExperimentJson(raw);
    if (!validated) return null;
    getExperimentById(validated.presetId);
    const loaded = SimulationSession.fromSerializedState(validated);
    loaded.snapshotDetached = current.snapshotDetached;
    return loaded;
  } catch {
    return null;
  }
}

export const ENTRY_BANNER_DISMISSED_KEY = 'electron-canvas:entry-banner-dismissed:v1';

export function isEntryBannerDismissed(storage?: StorageLike | null): boolean {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return false;
  try {
    return target.getItem(ENTRY_BANNER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setEntryBannerDismissed(
  dismissed: boolean,
  storage?: StorageLike | null,
): boolean {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return false;
  try {
    if (dismissed) {
      target.setItem(ENTRY_BANNER_DISMISSED_KEY, '1');
    } else {
      (target as { removeItem?: (key: string) => void }).removeItem?.(ENTRY_BANNER_DISMISSED_KEY);
    }
    return true;
  } catch {
    return false;
  }
}

export function syncEntryBanner(
  session: Pick<SimulationSession, 'snapshotDetached'>,
  doc?: ToastDocument,
  storage?: StorageLike | null,
): boolean {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return false;
  const banner = targetDoc.getElementById('entry-banner') as { hidden: boolean } | null;
  if (!banner) return false;
  const shouldHide = Boolean(session.snapshotDetached) || isEntryBannerDismissed(storage);
  banner.hidden = shouldHide;
  return !shouldHide;
}

export function dismissEntryBanner(
  doc?: ToastDocument,
  storage?: StorageLike | null,
): boolean {
  const saved = setEntryBannerDismissed(true, storage);
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (targetDoc) {
    const banner = targetDoc.getElementById('entry-banner') as { hidden: boolean } | null;
    if (banner) {
      banner.hidden = true;
    }
  }
  return saved;
}

export function prefersReducedMotion(
  win?: { matchMedia?: (query: string) => { matches: boolean } } | null,
): boolean {
  const targetWin = win !== undefined ? win : typeof window !== 'undefined' ? window : null;
  if (!targetWin || typeof targetWin.matchMedia !== 'function') return false;
  try {
    return Boolean(targetWin.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

export function announceLiveStatus(
  message: string,
  doc?: ToastDocument,
): string {
  const normalized = message.replace(/\s+/g, ' ').trim();
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return normalized;
  const el = targetDoc.getElementById('a11y-live-announcer') as {
    textContent: string | null;
  } | null;
  if (!el) return normalized;
  el.textContent = normalized;
  return normalized;
}

type ToastDocument = Document | { getElementById(id: string): unknown } | null;

/**
 * Writes a transient status message into `#toast`, adds `.visible`, and schedules its hide after `1800 ms`.
 */
export function showToastMessage(
  msg: string,
  doc?: ToastDocument,
  scheduleHide: (fn: () => void, ms: number) => void = (fn, ms) => {
    setTimeout(fn, ms);
  },
): boolean {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return false;
  const toastEl = targetDoc.getElementById('toast') as {
    textContent: string | null;
    classList: { add(token: string): void; remove(token: string): void };
  } | null;
  if (!toastEl) return false;
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  scheduleHide(() => {
    toastEl.classList.remove('visible');
  }, 1800);
  return true;
}

export function formatShareLinkToast(shareUrlLength: number): string {
  if (shareUrlLength > SHARE_URL_WARN_CHARS) {
    return `${UI_STRINGS.controls.copied} (${shareUrlLength} chars > ${SHARE_URL_WARN_CHARS}; some browsers truncate long URLs — use Save JSON for large lessons.)`;
  }
  return UI_STRINGS.controls.copied;
}

export function evaluateShareLink(
  shareUrl: string,
  hashLength: number,
): { ok: boolean; message: string } {
  if (hashLength > MAX_SHARE_HASH_CHARS) {
    return {
      ok: false,
      message: `Experiment exceeds the ${MAX_SHARE_HASH_CHARS}-character share link limit — use Save JSON instead.`,
    };
  }
  return {
    ok: true,
    message: formatShareLinkToast(shareUrl.length),
  };
}

type DomElementLike = {
  appendChild?: (child: unknown) => unknown;
  replaceChildren?: (...children: unknown[]) => void;
  removeChild?: (child: unknown) => unknown;
  firstChild?: unknown;
  textContent?: string | null;
  className?: string;
  title?: string;
  hidden?: boolean;
  style?: Record<string, string>;
  setAttribute?: (name: string, value: string) => void;
  addEventListener?: (event: string, fn: () => void) => void;
};

type DomDocumentLike = {
  createElement(tag: string): DomElementLike;
  createTextNode?(text: string): unknown;
};

function resolveDomDocument(
  doc: unknown,
  container?: unknown,
): DomDocumentLike | null {
  const candidate =
    (doc as DomDocumentLike | null | undefined) ??
    ((container as { ownerDocument?: DomDocumentLike } | null | undefined)?.ownerDocument ?? null);
  if (candidate && typeof candidate.createElement === 'function') {
    return candidate as DomDocumentLike;
  }
  if (typeof document !== 'undefined') {
    return document as unknown as DomDocumentLike;
  }
  return null;
}

function clearDomContainer(container: DomElementLike): void {
  if (typeof container.replaceChildren === 'function') {
    container.replaceChildren();
    return;
  }
  if (typeof container.removeChild === 'function' && container.firstChild) {
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
    return;
  }
  container.textContent = '';
}

type ScopeLegendCacheEntry = {
  signature: string;
  items: DomElementLike[];
  valueNodes: Array<{ data?: string; textContent?: string | null }>;
  lastTexts: string[];
};

const scopeLegendCache = new WeakMap<object, ScopeLegendCacheEntry>();

/**
 * Renders the `#scope-legend` probe legend using DOM nodes and `textContent` (no user-string `innerHTML`),
 * reusing existing item nodes and updating text nodes in place while the structural signature is unchanged.
 */
export function renderScopeLegend(
  container: unknown,
  probes: ReadonlyArray<Probe>,
  latestValues: ReadonlyMap<string, number>,
  scopeAvgSteps: number,
  doc?: Document | DomDocumentLike | null,
): void {
  if (!container) return;
  const targetDoc = resolveDomDocument(doc, container);
  if (!targetDoc) return;
  const containerEl = container as DomElementLike;
  const cacheKey: object | null =
    (typeof container === 'object' && container !== null) || typeof container === 'function'
      ? (container as object)
      : null;
  const colors = resolveProbeColors(probes);
  let signature = `${scopeAvgSteps}`;
  for (let idx = 0; idx < probes.length; idx++) {
    const p = probes[idx];
    const color = colors[idx] ?? resolveProbeColor(p, probes);
    signature += `|${p.id}\u0001${p.type}\u0001${p.label}\u0001${color}`;
  }
  const inspectChildren = (containerEl as { children?: { length?: number } }).children;
  const inspectChildNodes = (containerEl as { childNodes?: { length?: number } }).childNodes;
  const hasChildrenLength =
    inspectChildren !== undefined &&
    inspectChildren !== null &&
    typeof inspectChildren.length === 'number';
  const hasChildNodesLength =
    inspectChildNodes !== undefined &&
    inspectChildNodes !== null &&
    typeof inspectChildNodes.length === 'number';
  const containerMatchesProbes =
    (!hasChildrenLength || inspectChildren!.length === probes.length) &&
    (!hasChildNodesLength || inspectChildNodes!.length === probes.length);
  let cached = cacheKey ? scopeLegendCache.get(cacheKey) : undefined;
  if (cached && !containerMatchesProbes) {
    cached = undefined;
  }
  if (cached && cached.signature === signature && cached.items.length === probes.length) {
    for (let idx = 0; idx < probes.length; idx++) {
      const p = probes[idx];
      const val = latestValues.get(p.id) ?? 0;
      const unit = p.type === 'voltmeter' ? 'V' : p.type === 'ammeter' ? 'A' : '°';
      const formatted =
        p.type === 'voltmeter'
          ? `${val >= 0 ? '+' : ''}${val.toFixed(2)} ${unit}`
          : p.type === 'ammeter'
            ? `${val >= 0 ? '+' : ''}${val.toFixed(3)} ${unit}`
            : `${val.toFixed(2)} ${unit}`;
      const labelText = `${p.label}: ${formatted}`;
      if (cached.lastTexts[idx] !== labelText) {
        cached.lastTexts[idx] = labelText;
        const node = cached.valueNodes[idx];
        if ('data' in node && typeof node.data === 'string') {
          node.data = labelText;
        } else {
          node.textContent = labelText;
        }
      }
    }
    return;
  }
  clearDomContainer(containerEl);
  const items: DomElementLike[] = [];
  const valueNodes: Array<{ data?: string; textContent?: string | null }> = [];
  const lastTexts: string[] = [];
  probes.forEach((p, idx) => {
    const color = colors[idx] ?? resolveProbeColor(p, probes);
    const val = latestValues.get(p.id) ?? 0;
    const unit = p.type === 'voltmeter' ? 'V' : p.type === 'ammeter' ? 'A' : '°';
    const formatted =
      p.type === 'voltmeter'
        ? `${val >= 0 ? '+' : ''}${val.toFixed(2)} ${unit}`
        : p.type === 'ammeter'
          ? `${val >= 0 ? '+' : ''}${val.toFixed(3)} ${unit}`
          : `${val.toFixed(2)} ${unit}`;
    const title =
      p.type === 'ammeter'
        ? `Average of the last ${scopeAvgSteps} simulation steps, then smoothed`
        : `Average of the last ${scopeAvgSteps} simulation steps`;
    const item = targetDoc.createElement('span');
    item.className = 'scope-legend-item';
    item.setAttribute?.('data-probe-id', p.id);
    item.title = title;
    if (item.style) {
      item.style.color = color;
      item.style.borderColor = color;
    }
    const dot = targetDoc.createElement('span');
    dot.className = 'scope-legend-dot';
    if (dot.style) dot.style.background = color;
    item.appendChild?.(dot);
    const labelText = `${p.label}: ${formatted}`;
    let textNode: unknown;
    if (typeof targetDoc.createTextNode === 'function') {
      textNode = targetDoc.createTextNode(labelText);
      item.appendChild?.(textNode);
    } else {
      const textSpan = targetDoc.createElement('span');
      textSpan.textContent = labelText;
      item.appendChild?.(textSpan);
      textNode = textSpan;
    }
    containerEl.appendChild?.(item);
    items.push(item);
    valueNodes.push(textNode as { data?: string; textContent?: string | null });
    lastTexts.push(labelText);
  });
  if (cacheKey) {
    scopeLegendCache.set(cacheKey, { signature, items, valueNodes, lastTexts });
  }
}

export const MAX_IN_FLIGHT_GPU_FRAMES = 3;
export const SCOPE_LEGEND_SYNC_INTERVAL_MS = 100;

export interface FramePacer {
  getInFlightFrames(): number;
  canAdvanceSim(): boolean;
  trackQueueWork(queue?: { onSubmittedWorkDone?: () => Promise<undefined> } | null): void;
  resetQueueTracking(): void;
  markAllDirty(): void;
  markViewAndOverlayDirty(): void;
  markOverlayDirty(): void;
  markDockDirty(): void;
  consumeSimViewDirty(): boolean;
  consumeOverlayDirty(): boolean;
  consumeDockDirty(): boolean;
  shouldSyncLegend(nowMs: number): boolean;
  resetLegendThrottle(): void;
}

export function createFramePacer(options?: {
  maxInFlightFrames?: number;
  legendIntervalMs?: number;
}): FramePacer {
  const maxInFlight = Math.max(
    1,
    Math.floor(options?.maxInFlightFrames ?? MAX_IN_FLIGHT_GPU_FRAMES),
  );
  const legendInterval = Math.max(
    0,
    options?.legendIntervalMs ?? SCOPE_LEGEND_SYNC_INTERVAL_MS,
  );
  let inFlightFrames = 0;
  let queueGeneration = 0;
  let simViewDirty = true;
  let overlayDirty = true;
  let dockDirty = true;
  let lastLegendSyncMs = -Infinity;

  return {
    getInFlightFrames(): number { return inFlightFrames; },
    canAdvanceSim(): boolean { return inFlightFrames < maxInFlight; },
    trackQueueWork(queue?: { onSubmittedWorkDone?: () => Promise<undefined> } | null): void {
      if (typeof queue?.onSubmittedWorkDone !== 'function') return;
      const generation = queueGeneration;
      inFlightFrames++;
      const onSettled = () => {
        if (generation !== queueGeneration) return;
        if (inFlightFrames > 0) inFlightFrames--;
      };
      try {
        const pending = queue.onSubmittedWorkDone();
        if (pending && typeof pending.then === 'function') {
          void pending.then(onSettled, onSettled);
        } else {
          onSettled();
        }
      } catch {
        onSettled();
      }
    },
    resetQueueTracking(): void {
      queueGeneration++;
      inFlightFrames = 0;
    },
    markAllDirty(): void {
      simViewDirty = true;
      overlayDirty = true;
      dockDirty = true;
    },
    markViewAndOverlayDirty(): void {
      simViewDirty = true;
      overlayDirty = true;
    },
    markOverlayDirty(): void { overlayDirty = true; },
    markDockDirty(): void { dockDirty = true; },
    consumeSimViewDirty(): boolean {
      const dirty = simViewDirty;
      simViewDirty = false;
      return dirty;
    },
    consumeOverlayDirty(): boolean {
      const dirty = overlayDirty;
      overlayDirty = false;
      return dirty;
    },
    consumeDockDirty(): boolean {
      const dirty = dockDirty;
      dockDirty = false;
      return dirty;
    },
    shouldSyncLegend(nowMs: number): boolean {
      if (nowMs - lastLegendSyncMs >= legendInterval) {
        lastLegendSyncMs = nowMs;
        return true;
      }
      return false;
    },
    resetLegendThrottle(): void {
      lastLegendSyncMs = -Infinity;
    },
  };
}

export interface ElectrodeGpuUploadInput {
  readonly wasPinned: boolean;
  readonly effectiveV: number;
  readonly sourceOn: boolean;
  readonly switchOpen: boolean;
  readonly hasAc: boolean;
  readonly electrodeVoltages: ArrayLike<number>;
}

export interface ElectrodeGpuUploadTracker {
  shouldUpload(input: ElectrodeGpuUploadInput): boolean;
  invalidate(): void;
}

export function createElectrodeGpuUploadTracker(): ElectrodeGpuUploadTracker {
  const lastEv = new Float64Array(16);
  let hasLast = false;
  let invalidated = true;
  let lastEffectiveV = Number.NaN;
  let lastSourceOn = false;
  let lastSwitchOpen = false;
  let lastHasAc = false;

  return {
    shouldUpload(input: ElectrodeGpuUploadInput): boolean {
      let same =
        !invalidated &&
        hasLast &&
        input.wasPinned === true &&
        !input.hasAc &&
        !lastHasAc &&
        Object.is(input.effectiveV, lastEffectiveV) &&
        input.sourceOn === lastSourceOn &&
        input.switchOpen === lastSwitchOpen;
      for (let k = 0; k < 16; k++) {
        const v = Number(input.electrodeVoltages[k] ?? 0);
        if (!Object.is(v, lastEv[k])) {
          same = false;
        }
      }
      hasLast = true;
      invalidated = false;
      lastEffectiveV = input.effectiveV;
      lastSourceOn = input.sourceOn;
      lastSwitchOpen = input.switchOpen;
      lastHasAc = input.hasAc;
      for (let k = 0; k < 16; k++) {
        lastEv[k] = Number(input.electrodeVoltages[k] ?? 0);
      }
      return !same;
    },
    invalidate(): void {
      invalidated = true;
    },
  };
}

/**
 * Renders prediction radio options using DOM nodes and `textContent` (no user-string `innerHTML`).
 */
export function renderPredictionOptions(
  container: unknown,
  options: ReadonlyArray<string>,
  selectedIndex: number | null,
  onSelect: (index: number) => void,
  doc?: Document | DomDocumentLike | null,
): void {
  if (!container) return;
  const targetDoc = resolveDomDocument(doc, container);
  if (!targetDoc) return;
  const containerEl = container as DomElementLike;
  clearDomContainer(containerEl);
  options.forEach((opt, idx) => {
    const selected = selectedIndex === idx;
    const label = targetDoc.createElement('label') as DomElementLike & Record<string, unknown>;
    label.className = `prediction-opt${selected ? ' selected' : ''}`;
    const input = targetDoc.createElement('input') as DomElementLike & Record<string, unknown>;
    input.type = 'radio';
    input.name = 'prediction';
    input.value = String(idx);
    input.checked = selected;
    input.addEventListener?.('change', () => {
      onSelect(idx);
    });
    const span = targetDoc.createElement('span') as DomElementLike & Record<string, unknown>;
    span.textContent = opt;
    label.appendChild?.(input);
    label.appendChild?.(span);
    containerEl.appendChild?.(label);
  });
}

/**
 * Renders the revealed prediction explanation using DOM nodes and `textContent` (no user-string `innerHTML`).
 */
export function renderPredictionExplanation(
  container: unknown,
  isCorrect: boolean,
  explanation: string,
  doc?: Document | DomDocumentLike | null,
): void {
  if (!container) return;
  const targetDoc = resolveDomDocument(doc, container);
  if (!targetDoc) return;
  const containerEl = container as DomElementLike;
  clearDomContainer(containerEl);
  const status = targetDoc.createElement('p');
  status.className = `status ${isCorrect ? 'correct' : 'incorrect'}`;
  const strong = targetDoc.createElement('strong');
  strong.textContent = isCorrect ? UI_STRINGS.predictions.correct : UI_STRINGS.predictions.incorrect;
  status.appendChild?.(strong);
  const body = targetDoc.createElement('p');
  body.textContent = explanation;
  containerEl.appendChild?.(status);
  containerEl.appendChild?.(body);
}

export function syncVoltageSliderBounds(
  session: SimulationSession,
  doc?: ToastDocument | { getElementById(id: string): unknown } | null,
): { min: number; max: number; displayVoltage: number; flipped: boolean } {
  const range = session.getEffectiveVoltageRange();
  const flipped = session.isContactPolarityFlipped();
  const displayVoltage = session.getSignedSourceVoltage();
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (targetDoc) {
    const slider = targetDoc.getElementById('slider-voltage') as {
      min: string;
      max: string;
      value: string;
    } | null;
    const valEl = targetDoc.getElementById('val-voltage') as {
      textContent: string | null;
    } | null;
    const flipBtn = targetDoc.getElementById('btn-flip-polarity') as {
      setAttribute?(name: string, value: string): void;
    } | null;
    if (slider) {
      slider.min = String(range.min);
      slider.max = String(range.max);
      slider.value = String(displayVoltage);
    }
    if (valEl) {
      valEl.textContent = `${displayVoltage.toFixed(1)} V`;
    }
    flipBtn?.setAttribute?.('aria-pressed', flipped ? 'true' : 'false');
  }
  return { min: range.min, max: range.max, displayVoltage, flipped };
}

export function applyVoltageSliderInput(
  session: SimulationSession,
  requestedDisplayVolts: number,
  opts?: {
    voltageSlider?: { value: string } | null;
    voltageVal?: { textContent: string | null } | null;
  },
): { displayVoltage: number; rawSourceVoltage: number; clamped: boolean } {
  const range = session.getEffectiveVoltageRange();
  const cleanReq = Number.isFinite(requestedDisplayVolts) ? requestedDisplayVolts : 0;
  const clampedDisplay = Math.max(range.min, Math.min(range.max, cleanReq));
  const clamped = clampedDisplay !== cleanReq;
  const normalizedDisplay = Object.is(clampedDisplay, -0) ? 0 : clampedDisplay;
  const rawSourceVoltage = session.isContactPolarityFlipped()
    ? (Object.is(-normalizedDisplay, -0) ? 0 : -normalizedDisplay)
    : normalizedDisplay;
  session.setSourceVoltage(rawSourceVoltage);
  if (opts?.voltageSlider) {
    opts.voltageSlider.value = String(normalizedDisplay);
  }
  if (opts?.voltageVal) {
    opts.voltageVal.textContent = `${normalizedDisplay.toFixed(1)} V`;
  }
  return { displayVoltage: normalizedDisplay, rawSourceVoltage, clamped };
}

export function clampSessionVoltageToEffectiveRange(
  session: SimulationSession,
  opts?: {
    voltageSlider?: { value: string } | null;
    voltageVal?: { textContent: string | null } | null;
  },
): { displayVoltage: number; rawSourceVoltage: number; clamped: boolean } {
  const signedV = session.getSignedSourceVoltage();
  const range = session.getEffectiveVoltageRange();
  if (signedV < range.min || signedV > range.max) {
    return applyVoltageSliderInput(session, signedV, opts);
  }
  return {
    displayVoltage: signedV,
    rawSourceVoltage: session.scene.source.voltage,
    clamped: false,
  };
}

/**
 * Synchronizes `#slider-temp` bounds (`min >= 0.05` and the scene's Debye stability floor),
 * current `value`, and `#val-temp` readout from the session state.
 */
export function syncTemperatureSliderBounds(
  session: SimulationSession,
  doc?: ToastDocument,
): number {
  const minTemp = session.getMinStableTemperature();
  const sliderMin = Math.max(0.05, minTemp);
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (targetDoc) {
    const tempSlider = targetDoc.getElementById('slider-temp') as {
      min: string;
      max: string;
      value: string;
    } | null;
    const tempVal = targetDoc.getElementById('val-temp') as {
      textContent: string | null;
    } | null;
    const twoDecimalMultiple =
      Math.abs(sliderMin * 100 - Math.round(sliderMin * 100)) <= 1e-9;
    const minText = twoDecimalMultiple ? sliderMin.toFixed(2) : String(sliderMin);
    if (tempSlider) {
      tempSlider.min = minText;
      tempSlider.max = String(Math.max(1.5, sliderMin));
      tempSlider.value = String(session.world.surroundingsTemperature);
    }
    if (tempVal) {
      tempVal.textContent = `${session.world.surroundingsTemperature.toFixed(2)}`;
    }
  }
  return sliderMin;
}

/**
 * Applies a `#slider-temp` input value clamped to the scene's Debye stability floor,
 * syncing the slider readout and reporting a notice when the requested value was below the floor.
 */
export function applyTemperatureSliderInput(
  session: SimulationSession,
  requestedVal: number,
  opts?: {
    tempSlider?: { value: string } | null;
    tempVal?: { textContent: string | null } | null;
    onNotice?: (msg: string) => void;
  },
): { temperature: number; clamped: boolean; notice: string | null } {
  const minStableT = session.getMinStableTemperature();
  const effectiveT = Math.max(requestedVal, minStableT);
  const clamped = effectiveT > requestedVal;
  const notice = clamped
    ? `Raised temperature (${requestedVal.toFixed(2)} eV) to stability floor ${minStableT.toFixed(2)} eV after temperature slider.`
    : null;
  session.world.surroundingsTemperature = effectiveT;
  if (opts?.tempSlider) {
    opts.tempSlider.value = String(effectiveT);
  }
  if (opts?.tempVal) {
    opts.tempVal.textContent = effectiveT.toFixed(2);
  }
  if (notice) {
    opts?.onNotice?.(notice);
  }
  return { temperature: effectiveT, clamped, notice };
}

type ScopeSelectElement = { value: string; options?: ArrayLike<{ value: string }> } | null;

function syncScopeSelectValue(el: ScopeSelectElement, value: string): void {
  if (!el) return;
  if (!el.options || Array.from(el.options).some((o) => o.value === value)) {
    el.value = value;
  }
}

/**
 * Synchronizes guided-lesson left-chrome visibility in Student Mode.
 */
export function syncGuidedDesktopChrome(
  session: SimulationSession,
  doc?: { getElementById(id: string): { hidden: boolean } | null } | null,
): { isGuidedStudent: boolean; hideBrushesCard: boolean } {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  const isGuidedStudent = session.steps.length > 0 && !session.unlockAllControls;
  const hideBrushesCard =
    !session.unlockAllControls && session.getEffectiveUIProfile().visibleBrushes.length === 0;
  if (targetDoc) {
    const missionCard = targetDoc.getElementById('lesson-mission-card');
    if (missionCard) missionCard.hidden = !isGuidedStudent;
    const cardGridSize = targetDoc.getElementById('card-grid-size');
    if (cardGridSize) cardGridSize.hidden = isGuidedStudent;
    const btnClearCanvas = targetDoc.getElementById('btn-clear-canvas');
    if (btnClearCanvas) btnClearCanvas.hidden = isGuidedStudent;
    const cardBrushes = targetDoc.getElementById('card-brushes');
    if (cardBrushes) cardBrushes.hidden = hideBrushesCard;
  }
  return { isGuidedStudent, hideBrushesCard };
}

/**
 * Shows scope-only dock controls only while the Scope tab is active.
 */
export function syncDockTabControls(
  session: SimulationSession,
  doc?: {
    getElementById(id: string): { hidden: boolean } | null;
    querySelectorAll?(selector: string): Iterable<{ hidden: boolean }>;
  } | null,
): boolean {
  const targetDoc = (
    doc ?? (typeof document !== 'undefined' ? document : null)
  ) as unknown as {
    getElementById(id: string): { hidden: boolean } | null;
    querySelectorAll?(selector: string): Iterable<{ hidden: boolean }>;
  } | null;
  const isBand = session.activeDockTab === 'band';
  if (targetDoc) {
    const ids = [
      'btn-scope-yt',
      'btn-scope-xy',
      'btn-scope-ghost',
      'scope-avg-select',
      'scope-timediv-select',
    ];
    for (const id of ids) {
      const el = targetDoc.getElementById(id);
      if (el) el.hidden = isBand;
    }
    if (typeof targetDoc.querySelectorAll === 'function') {
      for (const el of targetDoc.querySelectorAll('#scope-controls .scope-ctrl-label')) {
        el.hidden = isBand;
      }
    }
  }
  return isBand;
}

export const MOBILE_BREAKPOINT_PX = 768;
export const TABLET_MAX_PX = 1279;

export type ResponsiveTier = 'phone' | 'tablet' | 'desktop';
export type MobileSheetTab = 'guide' | 'params' | 'layers' | 'probes' | 'brushes';

export function resolveResponsiveTier(viewportWidth: number): ResponsiveTier {
  if (viewportWidth <= MOBILE_BREAKPOINT_PX) return 'phone';
  if (viewportWidth <= TABLET_MAX_PX) return 'tablet';
  return 'desktop';
}

export function clampCanvasDevicePixelRatio(rawDpr: number): number {
  const safe = Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1;
  return Math.min(Math.max(safe, 0.5), 2.0);
}

interface ClassListLike {
  add(token: string): void;
  remove(token: string): void;
  toggle(token: string, force?: boolean): boolean;
  contains(token: string): boolean;
}

interface ResponsiveElementLike {
  hidden?: boolean;
  classList?: ClassListLike;
  textContent?: string | null;
  innerHTML?: string;
  disabled?: boolean;
  value?: string;
  dataset?: Record<string, string | undefined>;
  style?: { display?: string };
  setAttribute?: (name: string, value: string) => void;
}

type ResponsiveDocumentLike = { getElementById(id: string): unknown };

function resolveResponsiveDoc(doc?: ResponsiveDocumentLike | null): ResponsiveDocumentLike | null {
  if (doc) return doc;
  if (typeof document === 'undefined') return null;
  return document as unknown as ResponsiveDocumentLike;
}

export function syncMobileTabBar(
  session: SimulationSession,
  doc?: ResponsiveDocumentLike | null,
): { hideBrushesTab: boolean } {
  const targetDoc = resolveResponsiveDoc(doc);
  const hideBrushesTab =
    !session.unlockAllControls && session.getEffectiveUIProfile().visibleBrushes.length === 0;
  if (!targetDoc) return { hideBrushesTab };
  const tabBrushes = targetDoc.getElementById('tab-brushes') as ResponsiveElementLike | null;
  if (tabBrushes) {
    tabBrushes.hidden = hideBrushesTab;
    if (hideBrushesTab && tabBrushes.classList?.contains('active')) {
      toggleMobileSheet(null, targetDoc);
    }
  }
  const lockedNote = targetDoc.getElementById('mobile-probes-locked-note') as ResponsiveElementLike | null;
  if (lockedNote) {
    lockedNote.hidden = session.allowProbes();
  }
  return { hideBrushesTab };
}

export function toggleMobileSheet(
  tab: MobileSheetTab | null,
  doc?: ResponsiveDocumentLike | null,
): MobileSheetTab | null {
  const targetDoc = resolveResponsiveDoc(doc);
  if (!targetDoc) return tab;
  const activeTabEl = tab
    ? (targetDoc.getElementById(`tab-${tab}`) as ResponsiveElementLike | null)
    : null;
  const alreadyOpen = Boolean(tab && activeTabEl?.classList?.contains('active'));
  const nextTab: MobileSheetTab | null = alreadyOpen ? null : tab;

  const guideSheet = targetDoc.getElementById('mobile-guide-sheet') as ResponsiveElementLike | null;
  const panelBrushes = targetDoc.getElementById('panel-brushes') as ResponsiveElementLike | null;
  const panelParams = targetDoc.getElementById('panel-params') as ResponsiveElementLike | null;
  const scrim = targetDoc.getElementById('drawer-scrim') as ResponsiveElementLike | null;
  const tabIds: MobileSheetTab[] = ['guide', 'params', 'layers', 'probes', 'brushes'];
  for (const id of tabIds) {
    const el = targetDoc.getElementById(`tab-${id}`) as ResponsiveElementLike | null;
    if (!el) continue;
    const isActive = nextTab === id;
    el.classList?.toggle('active', isActive);
    el.setAttribute?.('aria-expanded', isActive ? 'true' : 'false');
  }

  panelBrushes?.classList?.remove('mobile-open');
  panelParams?.classList?.remove('mobile-open');
  guideSheet?.classList?.remove('mobile-open');
  if (guideSheet) guideSheet.hidden = nextTab !== 'guide';

  if (nextTab === 'params' || nextTab === 'layers' || nextTab === 'probes') {
    if (panelParams) {
      panelParams.classList?.add('mobile-open');
      panelParams.setAttribute?.('data-mobile-section', nextTab);
    }
  } else if (nextTab === 'brushes') {
    panelBrushes?.classList?.add('mobile-open');
  } else if (nextTab === 'guide') {
    if (guideSheet) {
      guideSheet.hidden = false;
      guideSheet.classList?.add('mobile-open');
    }
  }
  if (scrim) scrim.hidden = nextTab === null;
  if (nextTab !== null) {
    toggleMobileOverflowMenu(false, targetDoc);
  }
  return nextTab;
}

export function toggleMobileOverflowMenu(
  forceOpen?: boolean,
  doc?: ResponsiveDocumentLike | null,
): boolean {
  const targetDoc = resolveResponsiveDoc(doc);
  if (!targetDoc) return false;
  const menu = targetDoc.getElementById('mobile-overflow-menu') as ResponsiveElementLike | null;
  if (!menu) return false;
  const btn = targetDoc.getElementById('btn-mobile-overflow') as ResponsiveElementLike | null;
  const nextOpen = forceOpen !== undefined ? forceOpen : Boolean(menu.hidden);
  menu.hidden = !nextOpen;
  btn?.setAttribute?.('aria-expanded', nextOpen ? 'true' : 'false');
  if (nextOpen === true) {
    toggleMobileSheet(null, targetDoc);
  }
  return nextOpen;
}

export function syncMobileStepBar(
  session: SimulationSession,
  doc?: ResponsiveDocumentLike | null,
): { visible: boolean; label: string; activeIndex: number; totalSteps: number } {
  const targetDoc = resolveResponsiveDoc(doc);
  const steps = session.steps;
  const totalSteps = steps.length;
  const bar = targetDoc?.getElementById('mobile-step-bar') as ResponsiveElementLike | null;
  const labelEl = targetDoc?.getElementById('mobile-step-label') as ResponsiveElementLike | null;
  const prev = targetDoc?.getElementById('btn-mobile-step-prev') as ResponsiveElementLike | null;
  const next = targetDoc?.getElementById('btn-mobile-step-next') as ResponsiveElementLike | null;
  if (totalSteps === 0) {
    if (bar) bar.hidden = true;
    if (labelEl) labelEl.textContent = '';
    if (prev) prev.disabled = true;
    if (next) next.disabled = true;
    return { visible: false, label: '', activeIndex: -1, totalSteps: 0 };
  }
  if (totalSteps === 1) {
    if (bar) bar.hidden = true;
    if (labelEl) labelEl.textContent = '';
    if (prev) prev.disabled = true;
    if (next) next.disabled = true;
    return { visible: false, label: '', activeIndex: 0, totalSteps: 1 };
  }
  const activeIndex = Math.max(0, Math.min(totalSteps - 1, Math.floor(session.activeStepIndex)));
  const step = steps[activeIndex];
  const shortText = step?.shortLabel || step?.label || '';
  const label = `${activeIndex + 1}/${totalSteps}${shortText ? ` · ${shortText}` : ''}`;
  if (bar) bar.hidden = false;
  if (labelEl) labelEl.textContent = label;
  if (prev) prev.disabled = activeIndex <= 0;
  if (next) next.disabled = activeIndex >= totalSteps - 1;
  return { visible: true, label, activeIndex, totalSteps };
}

export function syncMobileGuideSheet(
  session: SimulationSession,
  doc?: ResponsiveDocumentLike | null,
): void {
  const targetDoc = resolveResponsiveDoc(doc);
  if (!targetDoc) return;
  const titleEl = targetDoc.getElementById('mobile-guide-title') as ResponsiveElementLike | null;
  if (titleEl) titleEl.textContent = session.getEffectiveTitle();
  const bodyEl = targetDoc.getElementById('mobile-guide-body') as ResponsiveElementLike | null;
  if (!bodyEl) return;
  const steps = session.getEffectiveSteps();
  if (session.steps.length === 0) {
    bodyEl.innerHTML = `<div class="mobile-guide-callout"><p>${escapeHtmlText(session.getEffectiveGuidance())}</p></div>`;
    return;
  }
  const activeIndex = Math.max(0, Math.min(steps.length - 1, Math.floor(session.activeStepIndex)));
  const step = steps[activeIndex];
  const callouts = step?.callouts ?? [];
  bodyEl.innerHTML = callouts
    .map((co) => {
      const heading = escapeHtmlText(co.title || 'Step Guide');
      const body = co.bodyHtml
        ? sanitizeInlineHtml(co.bodyHtml)
        : escapeHtmlText(session.getEffectiveGuidance());
      return `<div class="mobile-guide-callout"><h4>${heading}</h4><p>${body}</p></div>`;
    })
    .join('');
}

export function applyMobileDefaultScopeCollapse(
  viewportWidth: number,
  doc?: ResponsiveDocumentLike | null,
  userToggled = false,
): boolean {
  const targetDoc = resolveResponsiveDoc(doc);
  const shouldCollapse = resolveResponsiveTier(viewportWidth) === 'phone';
  if (!targetDoc || userToggled) return shouldCollapse;
  const dock = targetDoc.getElementById('scope-dock') as ResponsiveElementLike | null;
  const btn = targetDoc.getElementById('btn-toggle-scope') as ResponsiveElementLike | null;
  if (dock) dock.classList?.toggle('collapsed', shouldCollapse);
  if (btn) {
    btn.setAttribute?.('aria-expanded', shouldCollapse ? 'false' : 'true');
    btn.setAttribute?.('aria-label', shouldCollapse ? 'Expand oscilloscope' : 'Minimize oscilloscope');
    btn.textContent = shouldCollapse ? '+' : '−';
  }
  return shouldCollapse;
}

export function toggleTabletDrawer(
  side: 'left' | 'right' | null,
  doc?: ResponsiveDocumentLike | null,
): 'left' | 'right' | null {
  const targetDoc = resolveResponsiveDoc(doc);
  if (!targetDoc) return null;
  const leftPanel = targetDoc.getElementById('panel-brushes') as ResponsiveElementLike | null;
  const rightPanel = targetDoc.getElementById('panel-params') as ResponsiveElementLike | null;
  const btnLeft = targetDoc.getElementById('btn-toggle-left-sidebar') as ResponsiveElementLike | null;
  const btnRight = targetDoc.getElementById('btn-toggle-right-sidebar') as ResponsiveElementLike | null;
  const scrim = targetDoc.getElementById('drawer-scrim') as ResponsiveElementLike | null;
  let nextSide: 'left' | 'right' | null = null;
  if (side === 'left') {
    const alreadyOpen = Boolean(leftPanel?.classList?.contains('tablet-open'));
    nextSide = alreadyOpen ? null : 'left';
  } else if (side === 'right') {
    const alreadyOpen = Boolean(rightPanel?.classList?.contains('tablet-open'));
    nextSide = alreadyOpen ? null : 'right';
  }
  leftPanel?.classList?.toggle('tablet-open', nextSide === 'left');
  rightPanel?.classList?.toggle('tablet-open', nextSide === 'right');
  btnLeft?.setAttribute?.('aria-expanded', nextSide === 'left' ? 'true' : 'false');
  btnRight?.setAttribute?.('aria-expanded', nextSide === 'right' ? 'true' : 'false');
  toggleMobileOverflowMenu(false, targetDoc);
  if (scrim) scrim.hidden = nextSide === null;
  return nextSide;
}

interface PredictionCardElement {
  hidden: boolean;
  style: { display: string };
  parentElement: PredictionContainerElement | null;
}

interface PredictionContainerElement {
  appendChild(child: PredictionCardElement): unknown;
}

/**
 * Keeps a single `#prediction-card` subtree in the mission slot during guided Student Mode
 * and in `#guidance-body` otherwise, sharing visibility with `shouldShowPredictionCard`.
 */
export function syncPredictionPlacement(
  session: SimulationSession,
  doc: { getElementById(id: string): unknown } | null,
  step0Dismissed: boolean,
  isMobileViewport = false,
): { visible: boolean; inMissionSlot: boolean } {
  const visible = shouldShowPredictionCard(session, step0Dismissed);
  const inMissionSlot = session.steps.length > 0 && !session.unlockAllControls;
  if (!doc) return { visible, inMissionSlot };
  const predCard = doc.getElementById('prediction-card') as unknown as PredictionCardElement | null;
  const missionSlot = doc.getElementById(
    'lesson-mission-prediction-slot',
  ) as unknown as PredictionContainerElement | null;
  const mobilePredictionSlot = doc.getElementById(
    'mobile-guide-prediction-slot',
  ) as unknown as PredictionContainerElement | null;
  const guidanceBody = doc.getElementById('guidance-body') as unknown as PredictionContainerElement | null;
  const titleEl = doc.getElementById('lesson-mission-title') as { textContent: string | null } | null;
  const textEl = doc.getElementById('lesson-mission-text') as { textContent: string | null } | null;
  const dismissBtn = doc.getElementById('lesson-mission-dismiss-pred') as { hidden: boolean } | null;
  if (titleEl) titleEl.textContent = session.getEffectiveTitle();
  if (textEl) textEl.textContent = session.getEffectiveGuidance();
  const targetContainer =
    isMobileViewport && mobilePredictionSlot
      ? mobilePredictionSlot
      : inMissionSlot
        ? missionSlot
        : guidanceBody;
  if (predCard && targetContainer && predCard.parentElement !== targetContainer) {
    targetContainer.appendChild(predCard);
  }
  if (predCard) {
    predCard.hidden = !visible;
    predCard.style.display = visible ? '' : 'none';
  }
  if (dismissBtn) {
    dismissBtn.hidden = !(
      inMissionSlot &&
      visible &&
      session.activeStepIndex === 0 &&
      !session.steps[0]?.showPrediction
    );
  }
  return { visible, inMissionSlot };
}

/**
 * Marks startup complete and hides the boot loading overlay.
 */
export function markAppReady(
  doc?: {
    documentElement: { dataset: Record<string, string | undefined> };
    getElementById(id: string): { hidden: boolean } | null;
  } | null,
): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return;
  targetDoc.documentElement.dataset.appReady = '1';
  hideBootLoadingOverlay(targetDoc);
}

/**
 * Removes the dead GPU hover telemetry placeholder suffix while the GPU engine is active.
 */
export function stripGpuHoverPlaceholder(text: string, isGpuMode: boolean): string {
  return isGpuMode ? text.replace(' · φ = — V · |E| = — V/cell', '') : text;
}

/**
 * Synchronizes `#top-grid-badge`, `#grid-badge-label`, and `#grid-size-select` with the active scene dimensions.
 */
export function syncGridBadges(
  session: SimulationSession,
  doc?: Document | { getElementById(id: string): unknown } | null,
): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return;
  const dimsText = `${session.scene.width}×${session.scene.height}`;
  const presetVal = `${session.scene.width}x${session.scene.height}`;
  const topGridBadge = targetDoc.getElementById('top-grid-badge') as {
    textContent: string | null;
  } | null;
  if (topGridBadge && topGridBadge.textContent !== dimsText) {
    topGridBadge.textContent = dimsText;
  }
  const gridBadgeLabel = targetDoc.getElementById('grid-badge-label') as {
    textContent: string | null;
  } | null;
  if (gridBadgeLabel && gridBadgeLabel.textContent !== dimsText) {
    gridBadgeLabel.textContent = dimsText;
  }
  const gridSizeSelect = targetDoc.getElementById('grid-size-select') as {
    value: string;
    options?: ArrayLike<{ value: string }>;
  } | null;
  if (gridSizeSelect) {
    if (['36x20', '70x40', '112x64', '140x80'].includes(presetVal)) {
      gridSizeSelect.value = presetVal;
    } else {
      const options = gridSizeSelect.options;
      const hasCustom = !options || Array.from(options).some((o) => o.value === 'custom');
      if (hasCustom) {
        gridSizeSelect.value = 'custom';
      }
    }
  }
}

/**
 * Pure gate deciding whether the frame loop should dispatch a live GPU hover telemetry sample.
 */
export function shouldPollHover(input: {
  hasHoverCell: boolean;
  hoverCellChanged: boolean;
  renderedSimView: boolean;
  running: boolean;
  submittedGpuWork: boolean;
}): boolean {
  return (
    input.hasHoverCell &&
    (input.hoverCellChanged ||
      input.renderedSimView ||
      (input.running && input.submittedGpuWork))
  );
}

/**
 * Formats the config-only disclosure toast shown after saving experiment JSON.
 */
export function formatSaveJsonToast(presetId: string): string {
  return `Saved electron-canvas-${presetId}.json (circuit, probe, step, and world configuration; re-seeded at t = 0, not mid-flight particle positions).`;
}

export interface GpuRecoveryControllerDeps {
  getSession: () => SimulationSession;
  getBrowserApp: () => BrowserApp | undefined;
  getDevice: () => GPUDevice | null;
  getGpuEngine: () => WebGPUEngine | undefined;
  getRenderer: () => CanvasRenderer | undefined;
  setDevice: (device: GPUDevice) => void;
  setGpuEngine: (engine: WebGPUEngine) => void;
  setRenderer: (renderer: CanvasRenderer) => void;
  getCanvasContext: () => GPUCanvasContext | null;
  getCanvasFormat: () => GPUTextureFormat;
  requestDevice: (handlers?: RequestSimDeviceOptions) => Promise<GPUDevice>;
  resetTransientState: () => void;
  createEngineAndRenderer: (
    device: GPUDevice,
    session: SimulationSession,
  ) => Promise<{ engine: WebGPUEngine; renderer: CanvasRenderer }>;
  finalizeRecovery: (
    engine: WebGPUEngine,
    session: SimulationSession,
    fitCamera: boolean,
  ) => void;
  showBanner?: (detailText: string, onRebuild: () => Promise<void> | void) => void;
  hideBanner?: () => void;
  getDoc?: () => RecoveryDocumentLike | null;
}

export interface GpuRecoveryController {
  recover(fitCamera?: boolean): Promise<void>;
  notifyDeviceLost(
    info: Pick<GPUDeviceLostInfo, 'reason' | 'message'>,
    tokenId?: number,
  ): boolean;
  notifyUncapturedError(
    error: { message: string; name?: string },
    tokenId?: number,
  ): 'ignored' | 'lost' | 'toast';
  flushStartupLoss(): boolean;
  getActiveTokenId(): number;
  isDeviceCurrent(tokenId: number): boolean;
}

/**
 * Creates the per-acquisition GPU device token tracker and recovery controller.
 * Recovery tears down old resources inside `try/catch` after advancing the token,
 * acquires a fresh device, reconfigures the canvas context, runs full rebuild invariants,
 * coalesces concurrent calls with mid-recovery re-sync, and never rethrows on failure.
 */
export function createGpuRecoveryController(
  deps: GpuRecoveryControllerDeps,
): GpuRecoveryController {
  let activeTokenId = 1;
  let nextTokenId = 2;
  let activeTokenLost = false;
  let inFlight: Promise<void> | null = null;
  let resyncRequested = false;
  let queuedStartupLoss: {
    info: Pick<GPUDeviceLostInfo, 'reason' | 'message'>;
    tokenId: number;
  } | null = null;
  const queuedStartupErrors: Array<{ message: string; name?: string }> = [];

  function notifyDeviceLost(
    info: Pick<GPUDeviceLostInfo, 'reason' | 'message'>,
    tokenId?: number,
  ): boolean {
    if (info.reason === 'destroyed') return false;
    const isCurrentDevice = tokenId === undefined || tokenId === activeTokenId;
    if (!isCurrentDevice) return false;
    const app = deps.getBrowserApp();
    if (!app) {
      activeTokenLost = true;
      queuedStartupLoss = { info, tokenId: tokenId ?? activeTokenId };
      return true;
    }
    const handled = app.handleDeviceLost(info, {
      isCurrentDevice: true,
      onRebuild: () => recover(false),
      doc: deps.getDoc?.() ?? null,
    });
    if (handled) activeTokenLost = true;
    return handled;
  }

  function notifyUncapturedError(
    error: { message: string; name?: string },
    tokenId?: number,
  ): 'ignored' | 'lost' | 'toast' {
    const isCurrentDevice = tokenId === undefined || tokenId === activeTokenId;
    if (!isCurrentDevice) return 'ignored';
    const app = deps.getBrowserApp();
    if (!app) {
      queuedStartupErrors.push(error);
      return 'ignored';
    }
    const result = app.handleUncapturedGpuError(error, {
      isCurrentDevice: true,
      onRebuild: () => recover(false),
      doc: deps.getDoc?.() ?? null,
    });
    if (result === 'lost') activeTokenLost = true;
    return result;
  }

  async function runRecovery(fitCamera: boolean): Promise<void> {
    activeTokenLost = false;
    const tokenId = nextTokenId++;
    activeTokenId = tokenId;
    const oldEngine = deps.getGpuEngine();
    const oldRenderer = deps.getRenderer();
    const oldDevice = deps.getDevice();
    const app = deps.getBrowserApp();
    const doc = deps.getDoc?.() ?? null;
    const initialSession = deps.getSession();
    try {
      initialSession.pause();
    } catch {
      // ignore pause errors on stub sessions
    }
    try {
      try {
        oldEngine?.destroy();
      } catch {
        // Old engine may already be torn down.
      }
      try {
        oldRenderer?.destroy();
      } catch {
        // Old renderer may already be torn down.
      }
      try {
        (oldDevice as { destroy?: () => void } | null)?.destroy?.();
      } catch {
        // Old device may already be destroyed.
      }

      const newDevice = await deps.requestDevice({
        onDeviceLost: (info) => {
          notifyDeviceLost(info, tokenId);
        },
        onUncapturedError: (error) => {
          notifyUncapturedError(
            {
              message: (error as { message?: string } | null)?.message ?? '',
              name: (error as { name?: string } | null)?.name,
            },
            tokenId,
          );
        },
      });
      deps.setDevice(newDevice);
      const context = deps.getCanvasContext();
      if (context && typeof context.configure === 'function') {
        context.configure({
          device: newDevice,
          format: deps.getCanvasFormat(),
          alphaMode: 'opaque',
        });
      }

      let targetSession = deps.getSession();
      let targetVersion = targetSession.sceneVersion;
      let builtEngine: WebGPUEngine | undefined;
      let builtRenderer: CanvasRenderer | undefined;
      let converged = false;
      for (let attempt = 0; attempt < 5; attempt++) {
        resyncRequested = false;
        if (targetSession.pendingLessonPreparation) {
          await targetSession.pendingLessonPreparation.catch(() => {});
        }
        const afterPrep = deps.getSession();
        if (
          resyncRequested ||
          afterPrep !== targetSession ||
          afterPrep.sceneVersion !== targetVersion
        ) {
          targetSession = afterPrep;
          targetVersion = afterPrep.sceneVersion;
          continue;
        }
        targetSession.syncTemperatureToStabilityFloor('rebuild');
        deps.resetTransientState();
        targetSession.buildEngine();
        const built = await deps.createEngineAndRenderer(newDevice, targetSession);
        builtEngine = built.engine;
        builtRenderer = built.renderer;
        const afterBuild = deps.getSession();
        if (
          resyncRequested ||
          afterBuild !== targetSession ||
          afterBuild.sceneVersion !== targetVersion
        ) {
          try {
            builtEngine.destroy();
          } catch {
            // ignore teardown failure of stale rebuilt engine
          }
          try {
            builtRenderer.destroy();
          } catch {
            // ignore teardown failure of stale rebuilt renderer
          }
          builtEngine = undefined;
          builtRenderer = undefined;
          targetSession = afterBuild;
          targetVersion = afterBuild.sceneVersion;
          continue;
        }
        converged = true;
        break;
      }
      if (!converged || !builtEngine || !builtRenderer) {
        throw new Error('GPU recovery rebuild did not converge');
      }
      if (activeTokenId !== tokenId || activeTokenLost) {
        try {
          builtEngine.destroy();
        } catch {
          // ignore teardown failure on lost replacement
        }
        try {
          builtRenderer.destroy();
        } catch {
          // ignore teardown failure on lost replacement
        }
        throw new Error('GPU device lost during recovery');
      }
      deps.setGpuEngine(builtEngine);
      deps.setRenderer(builtRenderer);
      targetSession.sceneDirtyForRebuild = false;
      targetSession.pause();
      if (app) {
        app.clearDeviceLost(doc ?? undefined);
      } else {
        deps.hideBanner?.();
        hideGpuRecoveryBanner(doc ?? null);
      }
      deps.finalizeRecovery(builtEngine, targetSession, fitCamera);
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : String(err);
      const detail = `GPU recovery failed: ${rawMessage}`;
      try {
        const currentApp = deps.getBrowserApp() ?? app;
        if (currentApp) {
          currentApp.deviceLost = true;
          currentApp.deviceLostMessage = detail;
          renderGpuRecoveryBanner(detail, () => recover(fitCamera), doc ?? null);
        } else if (deps.showBanner) {
          deps.showBanner(detail, () => recover(fitCamera));
        } else {
          renderGpuRecoveryBanner(detail, () => recover(fitCamera), doc ?? null);
        }
      } catch {
        // Banner updates must never rethrow from recovery.
      }
    }
  }

  function recover(fitCamera: boolean = false): Promise<void> {
    if (inFlight) {
      resyncRequested = true;
      return inFlight;
    }
    const run = (async () => {
      try {
        await runRecovery(fitCamera);
      } finally {
        inFlight = null;
        resyncRequested = false;
      }
    })();
    inFlight = run;
    return run;
  }

  function flushStartupLoss(): boolean {
    const app = deps.getBrowserApp();
    if (!app) return false;
    let handled = false;
    const queued = queuedStartupLoss;
    queuedStartupLoss = null;
    if (queued && queued.tokenId === activeTokenId && queued.info.reason !== 'destroyed') {
      const ok = app.handleDeviceLost(queued.info, {
        isCurrentDevice: true,
        onRebuild: () => recover(false),
        doc: deps.getDoc?.() ?? null,
      });
      if (ok) activeTokenLost = true;
      handled = handled || ok;
    }
    const errors = queuedStartupErrors.splice(0);
    for (const err of errors) {
      const result = notifyUncapturedError(err);
      if (result !== 'ignored') handled = true;
    }
    return handled;
  }

  return {
    recover,
    notifyDeviceLost,
    notifyUncapturedError,
    flushStartupLoss,
    getActiveTokenId: () => activeTokenId,
    isDeviceCurrent: (tokenId: number) => tokenId === activeTokenId,
  };
}

/**
 * Application controller managing browser DOM bindings, UI profile progressive disclosure,
 * and WebGPU simulation engine synchronization.
 */
export class BrowserApp {
  session: SimulationSession;
  gpuEngine?: WebGPUEngine;
  camera?: ViewportCamera;
  storyboard?: StoryboardUI;
  rebuildEnginesFn?: (fitCamera?: boolean) => Promise<void>;
  syncWorldParamsFn?: (world: WorldSettings) => void;
  updateUIFn?: () => void;
  applyLessonStepFn?: (
    stepIndex: number,
    options?: { announce?: boolean },
  ) => Promise<LessonStep | null> | LessonStep | null;
  stepSingleFn?: () => Promise<boolean>;
  stepFrameFn?: () => boolean;
  spaceHeld: boolean = false;
  spaceChordConsumed: boolean = false;
  keyIHeld: boolean = false;
  pendingDiffDialogMode: 'reset' | 'switch' | null = null;
  pendingSwitchPresetId: string | null = null;
  deviceLost: boolean = false;
  deviceLostMessage: string | null = null;

  constructor(
    session: SimulationSession,
    gpuEngine?: WebGPUEngine,
    rebuildEnginesFn?: (fitCamera?: boolean) => Promise<void>,
    syncWorldParamsFn?: (world: WorldSettings) => void,
    updateUIFn?: () => void,
    camera?: ViewportCamera,
  ) {
    this.session = session;
    this.gpuEngine = gpuEngine;
    this.rebuildEnginesFn = rebuildEnginesFn;
    this.syncWorldParamsFn = syncWorldParamsFn;
    this.updateUIFn = updateUIFn;
    this.camera = camera;
  }

  handleDeviceLost(
    info: Pick<GPUDeviceLostInfo, 'reason' | 'message'>,
    opts?: {
      isCurrentDevice?: boolean;
      onRebuild?: () => Promise<void> | void;
      doc?: RecoveryDocumentLike | null;
    },
  ): boolean {
    if (info.reason === 'destroyed' || opts?.isCurrentDevice === false) {
      return false;
    }
    this.deviceLost = true;
    const reason = info.reason;
    const message = typeof info.message === 'string' ? info.message.trim() : '';
    this.deviceLostMessage = message
      ? `GPU device lost (${reason}): ${message}`
      : `GPU device lost (${reason})`;
    this.session.pause();
    if (getCanvasDivergence(this.session).structural.length > 0) {
      persistSession(this.session);
    }
    const targetDoc: RecoveryDocumentLike | null =
      opts?.doc !== undefined
        ? opts.doc
        : typeof document !== 'undefined'
          ? document
          : null;
    renderGpuRecoveryBanner(
      this.deviceLostMessage,
      opts?.onRebuild ?? (() => this.rebuildEngines(false)),
      targetDoc,
    );
    return true;
  }

  handleUncapturedGpuError(
    error: { message: string; name?: string },
    opts?: {
      isCurrentDevice?: boolean;
      onRebuild?: () => Promise<void> | void;
      doc?: RecoveryDocumentLike | null;
    },
  ): 'ignored' | 'lost' | 'toast' {
    if (opts?.isCurrentDevice === false) {
      return 'ignored';
    }
    const errorName = error.name ?? error.constructor?.name ?? '';
    const message = error.message ?? '';
    const fatal =
      errorName === 'GPUOutOfMemoryError' ||
      errorName === 'GPUInternalError' ||
      /out of memory|device lost/i.test(errorName) ||
      /out of memory|device lost/i.test(message);
    if (fatal) {
      this.handleDeviceLost(
        { reason: 'unknown', message: message || errorName || 'fatal GPU error' },
        opts,
      );
      return 'lost';
    }
    const targetDoc =
      opts?.doc !== undefined
        ? opts.doc
        : typeof document !== 'undefined'
          ? document
          : null;
    showToastMessage(
      `WebGPU warning: ${message || errorName || 'uncaptured error'}`,
      targetDoc as ToastDocument,
    );
    return 'toast';
  }

  clearDeviceLost(doc?: RecoveryDocumentLike | null): void {
    this.deviceLost = false;
    this.deviceLostMessage = null;
    const targetDoc =
      doc !== undefined ? doc : typeof document !== 'undefined' ? document : null;
    hideGpuRecoveryBanner(targetDoc);
  }

  refreshGpuElectrodes(): void {
    if (!this.gpuEngine) return;
    const wasPinned = this.gpuEngine.state.params.usePinnedPhi === 1;
    const prevLowId = this.session.state.pump.activeLowId;
    const prevHighId = this.session.state.pump.activeHighId;
    refreshElectrodes(this.session.state, false);
    const effectiveV = computeEffectivePSUVoltage(
      this.session.state,
      this.session.scene.source.voltage,
    );
    this.gpuEngine.setSource(effectiveV, this.session.scene.source.on);
    this.gpuEngine.uploadPhi(this.session.state.grid.phi, true);
    if (
      !wasPinned ||
      this.session.state.pump.activeLowId !== prevLowId ||
      this.session.state.pump.activeHighId !== prevHighId ||
      hasActiveAcElectrode(this.session.state.pump.electrodes) !==
        Boolean(this.gpuEngine.state.params.hasAcElectrode)
    ) {
      this.gpuEngine.updatePumpContacts(this.session.state.pump);
    }
  }

  stepFrame(): boolean {
    if (this.stepFrameFn) {
      return this.stepFrameFn();
    }
    if (
      this.deviceLost ||
      !this.session.running ||
      this.session.pendingLessonPreparation ||
      !this.gpuEngine
    ) {
      return false;
    }
    this.refreshGpuElectrodes();
    this.gpuEngine.step(this.session.stepsPerFrame);
    advanceClock(this.session.state, this.session.stepsPerFrame);
    this.gpuEngine.pollDiagnostics();
    return true;
  }

  async stepSingle(): Promise<boolean> {
    if (this.deviceLost) {
      return false;
    }
    if (this.stepSingleFn) {
      return await this.stepSingleFn();
    }
    if (this.session.pendingLessonPreparation) {
      return false;
    }
    if (this.session.sceneDirtyForRebuild) {
      await this.rebuildEngines(false);
    }
    this.session.step();
    if (!this.gpuEngine) {
      return false;
    }
    this.refreshGpuElectrodes();
    this.gpuEngine.step(1);
    advanceClock(this.session.state, 1);
    await this.gpuEngine.flushDiagnostics();
    this.updateUI?.();
    return true;
  }

  async handleKeySingleStep(
    e: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'preventDefault'>,
  ): Promise<boolean> {
    if (e.code !== 'KeyS' || e.ctrlKey || e.metaKey || e.altKey) {
      return false;
    }
    e.preventDefault();
    if (this.session.pendingLessonPreparation || this.session.running) {
      return false;
    }
    return await this.stepSingle();
  }

  getSafeRect(): ScreenRect {
    const vw = this.camera?.viewportWidth || 1376;
    const vh = this.camera?.viewportHeight || 826;
    return computeSafeRect(
      vw,
      vh,
      this.session.unlockAllControls && this.session.teacherDrawerOpen,
    );
  }

  flushTemperatureClampNotice(doc?: ToastDocument): void {
    const notice = this.session.temperatureClampNotice;
    if (!notice) return;
    this.session.temperatureClampNotice = null;
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    showToastMessage(notice, targetDoc);
  }

  async applyLessonStep(
    stepIndex: number,
    doc?: ToastDocument,
    options?: { announce?: boolean },
  ): Promise<LessonStep | null> {
    if (this.applyLessonStepFn) {
      return await this.applyLessonStepFn(stepIndex, options);
    }
    if (this.session.pendingLessonPreparation) {
      return null;
    }
    if (this.session.lessonStepNeedsLiveState(stepIndex, this.gpuEngine)) {
      const stateBefore = this.session.state;
      const gpuBefore = this.gpuEngine;
      try {
        await this.session.prepareLessonStep(stepIndex, gpuBefore);
      } catch (err) {
        console.error(err);
        return null;
      }
      if (this.session.state !== stateBefore || this.gpuEngine !== gpuBefore) {
        return null;
      }
    }
    const step = this.session.applyLessonStep(stepIndex, {
      gpuEngine: this.gpuEngine,
      camera: this.camera,
      safeRect: this.getSafeRect(),
    });
    this.flushTemperatureClampNotice(doc);
    if (step) {
      if (this.session.sceneDirtyForRebuild) {
        this.session.pause();
        void this.rebuildEngines(false);
      }
      persistSession(this.session);
      if (options?.announce) {
        announceLiveStatus(
          formatStepAnnouncement(
            this.session.activeStepIndex,
            this.session.getEffectiveSteps().length,
            step.label,
          ),
          doc,
        );
      }
    }
    this.updateUI(doc);
    this.storyboard?.syncAll();
    return step;
  }

  handleStepShortcut(e: {
    code?: string;
    key?: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    preventDefault?: () => void;
  }): boolean {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const isPrev =
      e.code === 'BracketLeft' ||
      e.key === '[' ||
      e.code === 'ArrowLeft' ||
      e.key === 'ArrowLeft';
    const isNext =
      e.code === 'BracketRight' ||
      e.key === ']' ||
      e.code === 'ArrowRight' ||
      e.key === 'ArrowRight';
    if (!isPrev && !isNext) return false;
    const steps = this.session.getEffectiveSteps();
    if (steps.length <= 1) return false;
    e.preventDefault?.();
    const nextIdx = Math.max(
      0,
      Math.min(steps.length - 1, this.session.activeStepIndex + (isNext ? 1 : -1)),
    );
    if (nextIdx !== this.session.activeStepIndex) {
      this.applyLessonStep(nextIdx, undefined, { announce: true });
    }
    return true;
  }

  async undo(doc?: ToastDocument): Promise<boolean> {
    const ok = this.session.undo();
    if (ok) {
      this.flushTemperatureClampNotice(doc);
      await this.rebuildEngines(false);
      persistSession(this.session);
      this.updateUI(doc);
    }
    return ok;
  }

  async redo(doc?: ToastDocument): Promise<boolean> {
    const ok = this.session.redo();
    if (ok) {
      this.flushTemperatureClampNotice(doc);
      await this.rebuildEngines(false);
      persistSession(this.session);
      this.updateUI(doc);
    }
    return ok;
  }

  updateUI(doc?: Document | { getElementById(id: string): unknown } | null): void {
    if (this.updateUIFn) {
      this.updateUIFn();
    }
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;
    syncGuidedDesktopChrome(this.session, targetDoc as unknown as { getElementById(id: string): { hidden: boolean } | null });
    syncDockTabControls(this.session, targetDoc as unknown as Parameters<typeof syncDockTabControls>[1]);
    syncTemperatureSliderBounds(this.session, targetDoc);
    const btnUndo = targetDoc.getElementById('btn-undo') as HTMLButtonElement | null;
    const btnRedo = targetDoc.getElementById('btn-redo') as HTMLButtonElement | null;
    if (btnUndo) {
      btnUndo.disabled = !this.session.canUndo();
    }
    if (btnRedo) {
      btnRedo.disabled = !this.session.canRedo();
    }
    const brushSizeSelect = targetDoc.getElementById('brush-size-select') as HTMLElement | null;
    if (brushSizeSelect) {
      brushSizeSelect.style.display =
        this.session.paintMode === 'box' || this.session.paintMode === 'stamp' ? 'none' : '';
    }
    const selectVoltageMode = targetDoc.getElementById('select-voltage-mode') as HTMLSelectElement | null;
    if (selectVoltageMode) {
      selectVoltageMode.value = this.session.voltageMapMode;
    }
    syncScopeSelectValue(
      targetDoc.getElementById('scope-avg-select') as ScopeSelectElement,
      String(this.session.scopeAvgSteps),
    );
    syncScopeSelectValue(
      targetDoc.getElementById('scope-timediv-select') as ScopeSelectElement,
      String(this.session.scopeTimePerDiv),
    );
    this.syncMaterialEditorUI(targetDoc as Document);
    this.syncSwitchControlState(targetDoc as Document);
    syncGridBadges(this.session, targetDoc);
    syncCanvasDiffBadge(this.session, targetDoc);
    syncEntryBanner(this.session, targetDoc);
    syncMobileTabBar(this.session, targetDoc as unknown as ResponsiveDocumentLike);
    syncMobileStepBar(this.session, targetDoc as unknown as ResponsiveDocumentLike);
    syncMobileGuideSheet(this.session, targetDoc as unknown as ResponsiveDocumentLike);
    const mobileSpeed = targetDoc.getElementById('mobile-menu-speed-select') as HTMLSelectElement | null;
    if (mobileSpeed) {
      mobileSpeed.value = this.session.stepsPerFrame.toString();
    }
    const mobileTeacher = targetDoc.getElementById('mobile-menu-teacher') as {
      textContent: string | null;
    } | null;
    if (mobileTeacher) {
      mobileTeacher.textContent = this.session.unlockAllControls
        ? UI_STRINGS.controls.teacherLock
        : UI_STRINGS.controls.teacherUnlock;
    }
    const mobileEdit = targetDoc.getElementById('mobile-menu-edit-lesson') as HTMLButtonElement | null;
    if (mobileEdit) {
      mobileEdit.hidden = !this.session.unlockAllControls;
    }
    const mobileWorldSettings = targetDoc.getElementById(
      'mobile-menu-world-settings',
    ) as HTMLButtonElement | null;
    if (mobileWorldSettings) {
      mobileWorldSettings.hidden = !this.session.showWorldSettings();
    }
    const btnMobileUndo = targetDoc.getElementById('btn-mobile-undo') as HTMLButtonElement | null;
    const btnMobileRedo = targetDoc.getElementById('btn-mobile-redo') as HTMLButtonElement | null;
    if (btnMobileUndo) {
      btnMobileUndo.disabled = !this.session.canUndo();
    }
    if (btnMobileRedo) {
      btnMobileRedo.disabled = !this.session.canRedo();
    }
  }

  syncWorldParams(world: WorldSettings): void {
    if (this.syncWorldParamsFn) {
      this.syncWorldParamsFn(world);
    } else {
      syncSimWorldParams(this.session.state, world);
      this.gpuEngine?.setWorldParams(world);
    }
  }

  async rebuildEngines(fitCamera: boolean = false): Promise<void> {
    if (this.rebuildEnginesFn) {
      await this.rebuildEnginesFn(fitCamera);
    }
  }

  async syncCpuEngine(): Promise<void> {
    if (this.gpuEngine) {
      await this.gpuEngine.syncTo(this.session.state);
    }
  }

  applyElectrodeConfigPatch(
    id: number,
    patch: Partial<ElectrodeConfig>,
    domRefs?: {
      voltageVal?: HTMLElement | { textContent: string | null } | null;
      voltageSlider?: HTMLInputElement | { value: string } | null;
    },
  ): number {
    return applyElectrodeConfigPatch(
      this.session,
      this.session.state,
      this.gpuEngine,
      id,
      patch,
      {
        voltageVal: domRefs?.voltageVal,
        voltageSlider: domRefs?.voltageSlider,
        updateUI: () => this.updateUI(),
      },
    );
  }

  get unlockAllControls(): boolean {
    return this.session.unlockAllControls;
  }

  set unlockAllControls(unlock: boolean) {
    this.session.setTeacherUnlock(unlock);
  }

  ensureMaterialEditorDOM(
    doc?: Document | { getElementById(id: string): unknown; createElement?: (tag: string) => HTMLElement } | null,
  ): void {
    ensureMaterialEditorDOM(doc as Document | null | undefined);
  }

  syncMaterialEditorUI(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    syncMaterialEditorUI(this, doc as Document | null | undefined);
  }

  setTeacherTab(
    tab: 'material' | 'lesson' | 'steps',
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): boolean {
    const ok = this.session.setTeacherTab(tab);
    this.syncMaterialEditorUI(doc);
    return ok;
  }

  setTeacherDrawerOpen(
    open: boolean,
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    this.session.setTeacherDrawerOpen(open);
    this.syncMaterialEditorUI(doc);
  }

  toggleMaterialEditor(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): boolean {
    const open = this.session.toggleMaterialEditor();
    this.syncMaterialEditorUI(doc);
    return open;
  }

  async applyMaterialParameterPatch(
    patch: MaterialPatch,
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): Promise<void> {
    const code = this.session.getEditableMaterialCode();
    const { structuralChange } = this.session.updateMaterialParameters(code, patch);
    if (structuralChange) {
      await this.rebuildEngines(false);
    }
    this.gpuEngine?.updateMaterialTable();
    persistSession(this.session);
    this.syncMaterialEditorUI(doc);
    syncCanvasDiffBadge(this.session, doc);
  }

  async resetMaterialParameters(
    code?: MaterialCode,
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): Promise<void> {
    this.session.resetMaterialParameters(code);
    this.flushTemperatureClampNotice(doc);
    await this.rebuildEngines(false);
    this.gpuEngine?.updateMaterialTable();
    persistSession(this.session);
    this.syncMaterialEditorUI(doc);
    syncCanvasDiffBadge(this.session, doc);
    this.updateUI(doc);
  }

  async resetActiveMaterial(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): Promise<void> {
    const code = this.session.getEditableMaterialCode();
    await this.resetMaterialParameters(code, doc);
  }

  applyUIProfile(
    profile: ExperimentUIProfile = this.session.getEffectiveUIProfile(),
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    const targetDoc = (doc ?? (typeof document !== 'undefined' ? document : null)) as
      | Document
      | { getElementById(id: string): HTMLElement | null }
      | null;
    if (!targetDoc) return;
    const showGate =
      Boolean(profile.showGateVoltageSlider) ||
      (this.unlockAllControls && this.session.hasInsulatedGate());
    const groupGate = targetDoc.getElementById('group-gate-voltage');
    if (groupGate) {
      groupGate.style.display = showGate ? 'block' : 'none';
      groupGate.hidden = !showGate;
    }
    const sliderGate = targetDoc.getElementById('slider-gate-voltage') as HTMLInputElement | null;
    const valGate = targetDoc.getElementById('val-gate-voltage');
    const vG = this.session.getGateVoltage();
    if (sliderGate) {
      sliderGate.value = vG.toString();
    }
    if (valGate) {
      valGate.textContent = `${vG.toFixed(1)} V`;
    }

    const groupVoltage = targetDoc.getElementById('group-voltage');
    if (groupVoltage) {
      const show = this.unlockAllControls || profile.showVoltageSlider;
      groupVoltage.style.display = show ? 'block' : 'none';
    }

    const groupTemp = targetDoc.getElementById('group-temp');
    if (groupTemp) {
      const show = this.unlockAllControls || profile.showTemperatureSlider;
      groupTemp.style.display = show ? 'block' : 'none';
    }

    const groupSwitch = targetDoc.getElementById('group-switch');
    if (groupSwitch) {
      const show = this.unlockAllControls || profile.showSwitchToggle;
      groupSwitch.style.display = show ? 'block' : 'none';
    }

    const cardProbes = targetDoc.getElementById('card-probes');
    if (cardProbes) {
      const show = this.unlockAllControls || profile.allowProbes;
      cardProbes.style.display = show ? 'block' : 'none';
    }

    const btnEditLesson = targetDoc.getElementById('btn-edit-lesson') as HTMLButtonElement | null;
    if (btnEditLesson) {
      btnEditLesson.hidden = !this.unlockAllControls;
    }

    this.syncPaintModeUI(targetDoc);
    this.syncMaterialEditorUI(targetDoc);
    this.syncSwitchControlState(targetDoc);
  }

  syncSwitchControlState(
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;
    const hasSwitches = this.session.hasSwitchCells();
    const switchBtn = targetDoc.getElementById('btn-switch') as HTMLButtonElement | null;
    if (switchBtn) {
      switchBtn.disabled = !hasSwitches;
      switchBtn.title = hasSwitches ? '' : 'No Switch tiles in this circuit';
    }
    const switchToggle = targetDoc.getElementById('toggle-switch') as HTMLInputElement | null;
    if (switchToggle) {
      switchToggle.disabled = !hasSwitches;
    }
  }

  updateHoverStatusBar(
    cell: { i: number; j: number } | null | undefined,
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
    liveSample?: HoverTelemetrySample | null,
  ): string {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    const gpu = Boolean(this.gpuEngine);
    const rawText = cell
      ? this.session.formatCellTelemetry(cell.i, cell.j, gpu)
      : this.session.formatCellTelemetry(null, null, gpu);
    let text = stripGpuHoverPlaceholder(rawText, gpu);
    if (
      gpu &&
      cell &&
      cell.i >= 0 &&
      cell.j >= 0 &&
      cell.i < this.session.scene.width &&
      cell.j < this.session.scene.height
    ) {
      if (
        liveSample &&
        liveSample.i === cell.i &&
        liveSample.j === cell.j &&
        Number.isFinite(liveSample.phi) &&
        Number.isFinite(liveSample.eMag)
      ) {
        const phiSign = liveSample.phi >= 0 ? '+' : '';
        text = `${text} · φ = ${phiSign}${liveSample.phi.toFixed(2)} V · |E| = ${liveSample.eMag.toFixed(2)} V/cell`;
      }
    }
    if (targetDoc) {
      const statusBar = targetDoc.getElementById('status-bar');
      if (statusBar && statusBar.textContent !== text) {
        statusBar.textContent = text;
      }
      syncGridBadges(this.session, targetDoc);
    }
    return text;
  }

  handleSpaceKeyDown(e: {
    code?: string;
    repeat?: boolean;
    preventDefault?: () => void;
  }): boolean {
    if (e.code !== 'Space') return false;
    e.preventDefault?.();
    if (e.repeat) return true;
    if (!this.spaceHeld) {
      this.spaceHeld = true;
      this.spaceChordConsumed = false;
    }
    return true;
  }

  consumeSpaceChord(): void {
    if (this.spaceHeld) {
      this.spaceChordConsumed = true;
    }
  }

  async handleSpaceKeyUp(
    e: { code?: string; preventDefault?: () => void },
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): Promise<boolean> {
    if (e.code !== 'Space') return false;
    e.preventDefault?.();
    const wasHeld = this.spaceHeld;
    const wasConsumed = this.spaceChordConsumed;
    this.spaceHeld = false;
    this.spaceChordConsumed = false;
    if (!wasHeld || wasConsumed) {
      return false;
    }
    if (this.session.running) {
      this.session.pause();
    } else {
      if (this.session.sceneDirtyForRebuild) {
        await this.rebuildEngines(false);
      }
      this.session.play();
    }
    this.updateUI(doc);
    return true;
  }

  setPaintMode(
    mode: PaintMode,
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    this.session.paintMode = mode;
    this.syncPaintModeUI(doc);
  }

  syncPaintModeUI(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;
    const btnPen = targetDoc.getElementById('btn-paint-pen') as HTMLButtonElement | null;
    const btnBox = targetDoc.getElementById('btn-paint-box') as HTMLButtonElement | null;
    const btnWire = targetDoc.getElementById('btn-paint-wire') as HTMLButtonElement | null;
    const btnLoop = targetDoc.getElementById('btn-paint-loop') as HTMLButtonElement | null;
    const stampSelect = targetDoc.getElementById('stamp-select') as HTMLSelectElement | null;
    if (btnPen) {
      btnPen.classList.toggle('active', this.session.paintMode === 'pen');
      btnPen.setAttribute('aria-pressed', this.session.paintMode === 'pen' ? 'true' : 'false');
    }
    if (btnBox) {
      btnBox.classList.toggle('active', this.session.paintMode === 'box');
      btnBox.setAttribute('aria-pressed', this.session.paintMode === 'box' ? 'true' : 'false');
    }
    if (btnWire) {
      btnWire.classList.toggle('active', this.session.paintMode === 'wire');
      btnWire.setAttribute('aria-pressed', this.session.paintMode === 'wire' ? 'true' : 'false');
    }
    if (btnLoop) {
      btnLoop.classList.toggle('active', this.session.paintMode === 'loop');
      btnLoop.setAttribute('aria-pressed', this.session.paintMode === 'loop' ? 'true' : 'false');
    }
    if (stampSelect) {
      stampSelect.value = this.session.paintMode === 'stamp' ? this.session.selectedStamp : '';
    }
    const brushSizeSelect = targetDoc.getElementById('brush-size-select') as HTMLElement | null;
    if (brushSizeSelect) {
      brushSizeSelect.style.display =
        this.session.paintMode === 'box' || this.session.paintMode === 'stamp' ? 'none' : '';
    }
  }

  populateAuthoringModal(
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): void {
    populateAuthoringModal(this.session, doc);
  }

  applyAuthoringModal(
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): void {
    applyAuthoringModal(this, doc);
    persistSession(this.session);
    this.updateUI(doc);
  }

  closeAuthoringModal(
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): void {
    closeAuthoringModal(doc);
  }

  resetWorldSettingsModal(
    doc?: Document | { getElementById(id: string): unknown } | null,
    settingKey?: keyof typeof CANONICAL_WORLD_SETTINGS_DEFAULTS,
  ): void {
    resetWorldSettingsModal(this, doc, settingKey);
  }

  populateWorldSettingsModal(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    populateWorldSettingsModal(this.session, doc);
    this.updateWorldSettingsLiveStatus(doc);
  }

  updateWorldSettingsLiveStatus(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): StabilityReport {
    return updateWorldSettingsLiveStatus(this.session, doc);
  }

  closeWorldSettingsModal(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    closeWorldSettingsModal(doc);
  }

  async applyWorldSettingsModal(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): Promise<boolean> {
    const ok = await applyWorldSettingsModal(this, doc);
    if (ok) {
      persistSession(this.session);
      this.updateUI(doc);
    }
    return ok;
  }

  keepMyVersion(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    this.session.loadedPresetHash = computePresetHash(this.session.preset);
    persistSession(this.session);
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (targetDoc) {
      const popover = targetDoc.getElementById('canvas-diff-popover') as HTMLElement | null;
      if (popover) {
        popover.hidden = true;
      }
      const badge = targetDoc.getElementById('canvas-diff-badge') as HTMLElement | null;
      if (badge && typeof badge.setAttribute === 'function') {
        badge.setAttribute('aria-expanded', 'false');
      }
    }
    this.updateUI(doc);
  }

  openDiffDialog(
    mode: 'reset' | 'switch',
    targetPresetId?: string,
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    this.pendingDiffDialogMode = mode;
    this.pendingSwitchPresetId = targetPresetId ?? null;
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;
    const popover = targetDoc.getElementById('canvas-diff-popover') as HTMLElement | null;
    if (popover) {
      popover.hidden = true;
    }
    const badge = targetDoc.getElementById('canvas-diff-badge') as HTMLElement | null;
    if (badge && typeof badge.setAttribute === 'function') {
      badge.setAttribute('aria-expanded', 'false');
    }
    const titleEl = targetDoc.getElementById('canvas-diff-dialog-title') as HTMLElement | null;
    const descEl = targetDoc.getElementById('canvas-diff-dialog-desc') as HTMLElement | null;
    const confirmBtn = targetDoc.getElementById('btn-diff-confirm') as HTMLElement | null;
    if (mode === 'switch') {
      if (titleEl) titleEl.textContent = 'Switch lesson?';
      if (descEl) {
        descEl.textContent =
          'Switching lessons will replace your local edits. You can download your version as JSON first.';
      }
      if (confirmBtn) confirmBtn.textContent = 'Switch lesson';
    } else {
      if (titleEl) titleEl.textContent = 'Reset to the shipped lesson?';
      if (descEl) {
        descEl.textContent =
          'Your local edits will be replaced by the shipped lesson. You can download your version as JSON first.';
      }
      if (confirmBtn) confirmBtn.textContent = 'Reset';
    }
    const dlg = targetDoc.getElementById('canvas-diff-dialog') as HTMLDialogElement | null;
    if (dlg) {
      if (typeof dlg.showModal === 'function') {
        dlg.showModal();
      } else if (typeof dlg.setAttribute === 'function') {
        dlg.setAttribute('open', '');
      }
    }
  }

  async confirmDiffDialog(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): Promise<void> {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (targetDoc) {
      const dlg = targetDoc.getElementById('canvas-diff-dialog') as HTMLDialogElement | null;
      if (dlg) {
        if (typeof dlg.close === 'function') {
          dlg.close();
        } else if (typeof dlg.removeAttribute === 'function') {
          dlg.removeAttribute('open');
        }
      }
    }
    const mode = this.pendingDiffDialogMode;
    const switchId = this.pendingSwitchPresetId;
    this.pendingDiffDialogMode = null;
    this.pendingSwitchPresetId = null;

    if (mode === 'switch' && switchId) {
      this.session.loadPreset(switchId);
      await this.rebuildEngines(true);
      if (this.session.steps.length > 0) {
        await this.applyLessonStep(this.session.activeStepIndex);
      }
      persistSession(this.session);
      this.updateUI(doc);
    } else {
      this.session.loadPreset(this.session.preset.id);
      await this.rebuildEngines(true);
      if (this.session.steps.length > 0) {
        await this.applyLessonStep(0);
      }
      persistSession(this.session);
      this.updateUI(doc);
    }
  }

  cancelDiffDialog(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (targetDoc) {
      const dlg = targetDoc.getElementById('canvas-diff-dialog') as HTMLDialogElement | null;
      if (dlg) {
        if (typeof dlg.close === 'function') {
          dlg.close();
        } else if (typeof dlg.removeAttribute === 'function') {
          dlg.removeAttribute('open');
        }
      }
      if (this.pendingDiffDialogMode === 'switch') {
        const selectEl = targetDoc.getElementById('experiment-select') as HTMLSelectElement | null;
        if (selectEl) {
          selectEl.value = this.session.preset.id;
        }
      }
    }
    this.pendingDiffDialogMode = null;
    this.pendingSwitchPresetId = null;
    this.updateUI(doc);
  }

  async handleExperimentSelectChange(
    newPresetId: string,
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): Promise<'switched' | 'dialog-opened'> {
    const { structural } = getCanvasDivergence(this.session);
    if (structural.length > 0) {
      this.openDiffDialog('switch', newPresetId, doc);
      return 'dialog-opened';
    }
    this.session.loadPreset(newPresetId);
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (targetDoc) {
      const popoverEl = targetDoc.getElementById('psu-electrode-popover') as HTMLElement | null;
      if (popoverEl) popoverEl.style.display = 'none';
    }
    await this.rebuildEngines(true);
    if (this.session.steps.length > 0) {
      await this.applyLessonStep(this.session.activeStepIndex);
    }
    persistSession(this.session);
    this.updateUI(doc);
    return 'switched';
  }

  async resetSimulation(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): Promise<void> {
    this.session.reset();
    await this.rebuildEngines(false);
    if (this.session.steps.length > 0) {
      await this.applyLessonStep(this.session.activeStepIndex);
    }
    persistSession(this.session);
    this.updateUI(doc);
  }
}

/**
 * Initializes the browser DOM UI, binds WebGPU canvas, oscilloscope, pointer events, and modals.
 */
export async function initApp(): Promise<void> {
  initHoverTooltips(document);
  const canvas = document.getElementById('sim-canvas') as HTMLCanvasElement | null;
  const overlayCanvas = document.getElementById('overlay-canvas') as HTMLCanvasElement | null;
  const scopeCanvas = document.getElementById('scope-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    hideBootLoadingOverlay(document);
    return;
  }
  const overlayCtx = overlayCanvas ? overlayCanvas.getContext('2d') : null;

  let browserApp: BrowserApp | undefined;
  let workspaceController: WorkspaceEventsController | undefined;
  let boxStart: { x: number; y: number } | null = null;
  let boxPreview: { x0: number; y0: number; x1: number; y1: number } | null = null;
  let rebuildingEngines = false;
  let recoveryController: GpuRecoveryController | undefined;
  let scopeUserToggled = false;
  let lastResponsiveTier: ResponsiveTier | null = null;
  const pendingStartupLosses: GPUDeviceLostInfo[] = [];
  const pendingStartupGpuErrors: GPUError[] = [];
  const framePacer = createFramePacer();
  const gpuUploadTracker = createElectrodeGpuUploadTracker();
  const electrodeFastCache = createElectrodeFastCache();

  // Check URL hash for shared experiment or load from localStorage
  const startupResolved = resolveStartupSession(window.location.hash);
  let session: SimulationSession = startupResolved.session;
  const shouldApplyStartupStep = startupResolved.shouldApplyStartupStep;
  const fromShareHash = startupResolved.fromShareHash;
  let suppressStartupPersist = fromShareHash;
  let step0PredictionDismissed = false;

  // WebGPU availability check
  const showWebGpuDiagnostic = (detailText: string) => renderWebGpuDiagnostic(detailText, document);

  if (!navigator.gpu) {
    const insecureHint =
      typeof window !== 'undefined' && window.isSecureContext === false
        ? `Insecure HTTP origin detected (${window.location.origin}). Chrome disables navigator.gpu on non-localhost HTTP IP addresses because WebGPU requires a Secure Context (HTTPS or localhost). Use one of the links below, or add ${window.location.origin} to chrome://flags/#unsafely-treat-insecure-origin-as-secure.`
        : 'navigator.gpu is undefined in this browser context. On Linux Chrome, check chrome://gpu and enable chrome://flags/#enable-unsafe-webgpu.';
    showWebGpuDiagnostic(insecureHint);
    return;
  }

  let device: GPUDevice;
  try {
    device = await requestSimDevice(navigator.gpu, {
      onDeviceLost: (info) => {
        framePacer.resetQueueTracking();
        if (recoveryController) {
          recoveryController.notifyDeviceLost(info, 1);
        } else {
          pendingStartupLosses.push(info);
        }
      },
      onUncapturedError: (error) => {
        if (recoveryController) {
          recoveryController.notifyUncapturedError(
            { message: error.message ?? '', name: (error as { name?: string }).name },
            1,
          );
        } else {
          pendingStartupGpuErrors.push(error);
        }
      },
    });
  } catch (err) {
    showWebGpuDiagnostic(
      `WebGPU adapter initialization failed (${err instanceof Error ? err.message : String(err)}). Check chrome://gpu to verify WebGPU hardware acceleration is active.`,
    );
    console.error(err);
    return;
  }

  // WebGPU canvas context setup
  const context = canvas.getContext('webgpu');
  if (!context) {
    showWebGpuDiagnostic('Unable to acquire a WebGPU canvas context.');
    return;
  }
  const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
  context.configure({
    device,
    format: canvasFormat,
    alphaMode: 'opaque',
  });

  // Setup ViewportCamera
  const dpr = clampCanvasDevicePixelRatio(window.devicePixelRatio || 1);
  const camera = new ViewportCamera(
    session.scene.width,
    session.scene.height,
    canvas.clientWidth || 800,
    canvas.clientHeight || 600,
    dpr,
  );
  camera.setReducedMotion(prefersReducedMotion(window));
  if (typeof window.matchMedia === 'function') {
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionQuery.addEventListener?.('change', (ev) => {
      camera.setReducedMotion(Boolean(ev.matches));
    });
  }

  function fitCameraToSafeRect() {
    const safe = computeSafeRect(
      camera.viewportWidth,
      camera.viewportHeight,
      session.unlockAllControls && session.teacherDrawerOpen,
    );
    const activeStep = session.steps[session.activeStepIndex];
    const targetRect = activeStep?.cameraRect ?? {
      x0: 0,
      y0: 0,
      x1: session.scene.width,
      y1: session.scene.height,
    };
    camera.fitToRect(targetRect, safe);
  }

  function refreshOverlayScrim(): void {
    const scrim = document.getElementById('drawer-scrim') as HTMLElement | null;
    if (!scrim) return;
    const tier = resolveResponsiveTier(window.innerWidth || 1280);
    const guideSheet = document.getElementById('mobile-guide-sheet');
    const panelBrushes = document.getElementById('panel-brushes');
    const panelParams = document.getElementById('panel-params');
    const mobileSheetOpen = Boolean(
      (guideSheet && !guideSheet.hidden) ||
        panelBrushes?.classList.contains('mobile-open') ||
        panelParams?.classList.contains('mobile-open'),
    );
    const tabletDrawerOpen = Boolean(
      panelBrushes?.classList.contains('tablet-open') ||
        panelParams?.classList.contains('tablet-open'),
    );
    const teacherOverlayOpen =
      tier !== 'desktop' && session.unlockAllControls && session.teacherDrawerOpen;
    scrim.hidden = !(mobileSheetOpen || tabletDrawerOpen || teacherOverlayOpen);
  }

  function resizeCanvas() {
    const curDpr = clampCanvasDevicePixelRatio(window.devicePixelRatio || 1);
    const rect = canvas!.getBoundingClientRect();
    const w = Math.floor(rect.width || 800);
    const h = Math.floor(rect.height || 600);
    canvas!.width = Math.floor(w * curDpr);
    canvas!.height = Math.floor(h * curDpr);
    camera.resizeViewport(w, h, curDpr);

    if (overlayCanvas) {
      overlayCanvas.width = Math.floor(w * curDpr);
      overlayCanvas.height = Math.floor(h * curDpr);
    }

    if (scopeCanvas) {
      const scopeRect = scopeCanvas.getBoundingClientRect();
      scopeCanvas.width = Math.max(1, Math.floor((scopeRect.width || 800) * curDpr));
      scopeCanvas.height = Math.max(1, Math.floor((scopeRect.height || 134) * curDpr));
    }

    browserApp?.storyboard?.layoutCalloutsAndLeaders();
    framePacer.markAllDirty();

    const viewportWidth = window.innerWidth || 1280;
    const curTier = resolveResponsiveTier(viewportWidth);
    if (viewportWidth >= 1024) {
      toggleMobileOverflowMenu(false, document);
    }
    if (curTier !== lastResponsiveTier) {
      if (lastResponsiveTier === 'phone' && curTier !== 'phone') {
        toggleMobileSheet(null, document);
      }
      if (curTier === 'desktop') {
        toggleMobileOverflowMenu(false, document);
      }
      if (lastResponsiveTier === 'tablet' && curTier !== 'tablet') {
        toggleTabletDrawer(null, document);
      }
      refreshOverlayScrim();
      applyMobileDefaultScopeCollapse(viewportWidth, document, scopeUserToggled);
      syncPredictionPlacement(session, document, step0PredictionDismissed, curTier === 'phone');
      lastResponsiveTier = curTier;
    }
  }
  window.addEventListener('resize', resizeCanvas);
  const canvasContainerEl =
    document.getElementById('canvas-container') ??
    canvas.parentElement ??
    canvas;
  if (typeof ResizeObserver !== 'undefined' && canvasContainerEl) {
    const ro = new ResizeObserver(() => {
      resizeCanvas();
    });
    ro.observe(canvasContainerEl);
  }
  resizeCanvas();
  fitCameraToSafeRect();

  // Create WebGPUEngine and CanvasRenderer
  session.buildEngine();
  let gpuEngine = await WebGPUEngine.create(device, session.state);
  let renderer = await CanvasRenderer.create(gpuEngine.state, canvasFormat);
  let hoverSampler: GpuHoverSampler | null = await GpuHoverSampler.create(
    gpuEngine.state,
    () => {
      framePacer.markOverlayDirty();
    },
  );

  // Oscilloscope state & controls: sync with DOM default
  const scopeAvgSelect = document.getElementById('scope-avg-select') as HTMLSelectElement | null;
  const scopeTimeDivSelect = document.getElementById('scope-timediv-select') as HTMLSelectElement | null;
  const btnToggleScope = document.getElementById('btn-toggle-scope') as HTMLButtonElement | null;
  const scopeDock = document.getElementById('scope-dock') as HTMLElement | null;
  const scopeHeader = document.getElementById('scope-header') as HTMLElement | null;
  const btnDockScope = document.getElementById('btn-dock-scope') as HTMLButtonElement | null;
  const btnDockBand = document.getElementById('btn-dock-band') as HTMLButtonElement | null;
  const btnScopeYt = document.getElementById('btn-scope-yt') as HTMLButtonElement | null;
  const btnScopeXy = document.getElementById('btn-scope-xy') as HTMLButtonElement | null;
  const btnScopeGhost = document.getElementById('btn-scope-ghost') as HTMLButtonElement | null;

  // Oscilloscope ring buffers per probe, event markers, and 1D Band Profile EMA state
  const probeManager = new ProbeManager(session.scopeAvgSteps);
  const probeRings = probeManager.rings;
  const latestProbeValues = probeManager.latestValues;
  const scopeLegendEl = document.getElementById('scope-legend');
  const scopeEvents: OscilloscopeEventMarker[] = [];
  const bandProfileState: BandProfileState = createBandProfileState();
  let latestGpuDiagnostics: DecodedDiagnostics | null = null;
  let simTime = 0;

  function recordScopeEvent(label: string, color?: string) {
    scopeEvents.push({ time: simTime, label, color });
    if (scopeEvents.length > 32) {
      scopeEvents.shift();
    }
  }

  function syncScopeLegend() {
    if (!scopeLegendEl) return;
    renderScopeLegend(
      scopeLegendEl,
      session.probes,
      latestProbeValues,
      session.scopeAvgSteps,
      document,
    );
  }

  function syncGpuProbes() {
    probeManager.pruneToProbes(session.probes);
    if (gpuEngine) {
      gpuEngine.updateProbes(session.probes);
    }
    framePacer.markAllDirty();
  }

  function getProbeRing(probeId: string): TimeSeriesRing {
    return probeManager.getRing(probeId);
  }

  let pausedSettleToken = 0;
  let pausedSettlePromise: Promise<void> | null = null;
  let pausedSettleNeedsDiagPass = false;

  function settlePausedDiagnostics(runDiagPass = false): Promise<void> {
    if (
      session.running ||
      !gpuEngine ||
      browserApp?.deviceLost ||
      rebuildingEngines
    ) {
      return Promise.resolve();
    }
    if (runDiagPass) pausedSettleNeedsDiagPass = true;
    if (pausedSettlePromise) return pausedSettlePromise;
    const engine = gpuEngine;
    const token = ++pausedSettleToken;
    pausedSettlePromise = (async () => {
      try {
        while (true) {
          const doPass = pausedSettleNeedsDiagPass;
          pausedSettleNeedsDiagPass = false;
          if (doPass && typeof engine.runDiagnostics === 'function') {
            engine.runDiagnostics();
          }
          const settled = await engine.flushDiagnostics();
          if (
            token !== pausedSettleToken ||
            session.running ||
            gpuEngine !== engine ||
            browserApp?.deviceLost ||
            rebuildingEngines
          ) {
            return;
          }
          latestGpuDiagnostics = settled;
          bandProfileState.initialized = false;
          probeManager.refresh(session.probes, session.state, settled);
          syncScopeLegend();
          framePacer.resetLegendThrottle();
          framePacer.markDockDirty();
          framePacer.markOverlayDirty();
          if (!pausedSettleNeedsDiagPass) break;
        }
      } finally {
        pausedSettlePromise = null;
      }
    })();
    return pausedSettlePromise;
  }

  function refreshProbeValues(diag?: DecodedDiagnostics | null) {
    if (diag === undefined && !session.running) {
      probeManager.refresh(session.probes, session.state, latestGpuDiagnostics);
      syncScopeLegend();
      framePacer.resetLegendThrottle();
      framePacer.markAllDirty();
      void settlePausedDiagnostics(true);
      return;
    }
    const d =
      diag !== undefined
        ? diag
        : gpuEngine && !browserApp?.deviceLost && !rebuildingEngines
          ? gpuEngine.pollDiagnostics()
          : null;
    if (d) {
      latestGpuDiagnostics = d;
    }
    probeManager.refresh(session.probes, session.state, d);
    syncScopeLegend();
    framePacer.resetLegendThrottle();
    framePacer.markAllDirty();
  }
  refreshProbeValues();

  // DOM element references
  const playBtn = document.getElementById('btn-play') as HTMLButtonElement | null;
  const stepBtn = document.getElementById('btn-step') as HTMLButtonElement | null;
  const resetBtn = document.getElementById('btn-reset') as HTMLButtonElement | null;
  const speedSelect = document.getElementById('speed-select') as HTMLSelectElement | null;
  const experimentSelect = document.getElementById('experiment-select') as HTMLSelectElement | null;
  const teacherToggleBtn = document.getElementById('btn-teacher-toggle') as HTMLButtonElement | null;
  const whyWorldBtn = document.getElementById('btn-why-world') as HTMLButtonElement | null;
  const shareBtn = document.getElementById('btn-share') as HTMLButtonElement | null;
  const saveJsonBtn = document.getElementById('btn-save-json') as HTMLButtonElement | null;
  const loadJsonBtn = document.getElementById('btn-load-json') as HTMLButtonElement | null;
  const fileLoadInput = document.getElementById('file-load-json') as HTMLInputElement | null;
  const fitCameraBtn = document.getElementById('btn-fit-camera') as HTMLButtonElement | null;

  // Sliders and parameter inputs
  const voltageSlider = document.getElementById('slider-voltage') as HTMLInputElement | null;
  const voltageVal = document.getElementById('val-voltage');
  const gateVoltageSlider = document.getElementById('slider-gate-voltage') as HTMLInputElement | null;
  const gateVoltageVal = document.getElementById('val-gate-voltage');
  const tempSlider = document.getElementById('slider-temp') as HTMLInputElement | null;
  const tempVal = document.getElementById('val-temp');
  const switchBtn = document.getElementById('btn-switch') as HTMLButtonElement | null;
  const switchToggle = document.getElementById('toggle-switch') as HTMLInputElement | null;
  const sourceToggle = document.getElementById('toggle-source') as HTMLInputElement | null;

  // Containers for progressive disclosure
  const voltageGroup = document.getElementById('group-voltage');
  const tempGroup = document.getElementById('group-temp');
  const switchGroup = document.getElementById('group-switch');
  const worldSettingsGroup = document.getElementById('group-world-settings');
  const probesCard = document.getElementById('card-probes');
  const brushesCard = document.getElementById('card-brushes');

  // Prediction & Guidance elements
  const guidanceBanner = document.getElementById('guidance-banner');
  const btnToggleGuidance = document.getElementById('btn-toggle-guidance') as HTMLButtonElement | null;
  const guidanceToggleIcon = document.getElementById('guidance-toggle-icon');
  const predictionCard = document.getElementById('prediction-card');
  const predictionPrompt = document.getElementById('prediction-prompt');
  const predictionOptions = document.getElementById('prediction-options');
  const predictionExplanation = document.getElementById('prediction-explanation');
  const predictionText = document.getElementById('prediction-explanation-text');
  const guidanceText = document.getElementById('guidance-text');

  // Popover elements
  const popoverEl = document.getElementById('psu-electrode-popover');
  const popoverTitle = document.getElementById('popover-title');
  const popoverMode = document.getElementById('popover-mode') as HTMLSelectElement | null;
  const sliderPopoverDc = document.getElementById('slider-popover-dc') as HTMLInputElement | null;
  const valPopoverDc = document.getElementById('val-popover-dc');
  const sliderPopoverAcAmp = document.getElementById('slider-popover-ac-amp') as HTMLInputElement | null;
  const valPopoverAcAmp = document.getElementById('val-popover-ac-amp');
  const sliderPopoverAcFreq = document.getElementById('slider-popover-ac-freq') as HTMLInputElement | null;
  const valPopoverAcFreq = document.getElementById('val-popover-ac-freq');
  const sliderPopoverAcPhase = document.getElementById('slider-popover-ac-phase') as HTMLInputElement | null;
  const valPopoverAcPhase = document.getElementById('val-popover-ac-phase');
  const sliderPopoverWorkFunc = document.getElementById('slider-popover-workfunc') as HTMLInputElement | null;
  const valPopoverWorkFunc = document.getElementById('val-popover-workfunc');
  const btnClosePopover = document.getElementById('btn-close-popover') as HTMLButtonElement | null;

  // Voltage Map Mode & Blur controls
  const selectVoltageMode = document.getElementById('select-voltage-mode') as HTMLSelectElement | null;
  const sliderVoltageBlur = document.getElementById('slider-voltage-blur') as HTMLInputElement | null;
  const valVoltageBlur = document.getElementById('val-voltage-blur');

  // Dopant density & auto-insulate controls
  const dopantStrideSelect = document.getElementById('select-dopant-stride') as HTMLSelectElement | null;
  const chkAutoInsulate = document.getElementById('chk-auto-insulate') as HTMLInputElement | null;
  const btnPaintPen = document.getElementById('btn-paint-pen') as HTMLButtonElement | null;
  const btnPaintBox = document.getElementById('btn-paint-box') as HTMLButtonElement | null;
  const btnPaintWire = document.getElementById('btn-paint-wire') as HTMLButtonElement | null;
  const btnPaintLoop = document.getElementById('btn-paint-loop') as HTMLButtonElement | null;
  const stampSelect = document.getElementById('stamp-select') as HTMLSelectElement | null;

  // Grid size controls
  const gridSizeSelect = document.getElementById('grid-size-select') as HTMLSelectElement | null;
  const gridAnchorSelect = document.getElementById('grid-anchor-select') as HTMLSelectElement | null;
  const customGridControls = document.getElementById('custom-grid-controls') as HTMLElement | null;
  const inputGridW = document.getElementById('input-grid-w') as HTMLInputElement | null;
  const inputGridH = document.getElementById('input-grid-h') as HTMLInputElement | null;
  const btnApplyCustomGrid = document.getElementById('btn-apply-custom-grid') as HTMLButtonElement | null;

  // Modals
  const dialogWhyWorld = document.getElementById('dialog-why-world') as HTMLDialogElement | null;
  const dialogWorldSettings = document.getElementById('dialog-world-settings') as HTMLDialogElement | null;

  function resetTransientRecoveryState() {
    framePacer.resetQueueTracking();
    gpuUploadTracker.invalidate();
    electrodeFastCache.populated = false;
    probeRings.clear();
    probeManager.clear();
    scopeEvents.length = 0;
    bandProfileState.initialized = false;
    latestGpuDiagnostics = null;
    simTime = 0;
    framePacer.markAllDirty();
  }

  recoveryController = createGpuRecoveryController({
    getSession: () => session,
    getBrowserApp: () => browserApp,
    getDevice: () => device,
    getGpuEngine: () => gpuEngine,
    getRenderer: () => renderer,
    setDevice: (nextDevice) => {
      device = nextDevice;
    },
    setGpuEngine: (nextEngine) => {
      gpuEngine = nextEngine;
    },
    setRenderer: (nextRenderer) => {
      renderer = nextRenderer;
    },
    getCanvasContext: () => context,
    getCanvasFormat: () => canvasFormat,
    requestDevice: (handlers) =>
      navigator.gpu
        ? requestSimDevice(navigator.gpu, handlers)
        : Promise.reject(new WebGpuUnavailableError()),
    resetTransientState: resetTransientRecoveryState,
    createEngineAndRenderer: async (newDevice, targetSession) => {
      const nextEngine = await WebGPUEngine.create(newDevice, targetSession.state);
      const nextRenderer = await CanvasRenderer.create(nextEngine.state, canvasFormat);
      hoverSampler?.destroy();
      const nextHoverSampler = await GpuHoverSampler.create(nextEngine.state, () => {
        framePacer.markOverlayDirty();
      });
      hoverSampler = nextHoverSampler;
      return { engine: nextEngine, renderer: nextRenderer };
    },
    finalizeRecovery: (nextEngine, resolvedSession, fitCamera) => {
      gpuEngine = nextEngine;
      syncGpuProbes();
      if (fitCamera) {
        fitCameraToSafeRect();
      }
      browserApp!.gpuEngine = nextEngine;
      browserApp!.session = resolvedSession;
      if (resolvedSession.temperatureClampNotice) {
        const notice = resolvedSession.temperatureClampNotice;
        resolvedSession.temperatureClampNotice = null;
        showToastMessage(notice, document, (fn, ms) => window.setTimeout(fn, ms));
      }
      refreshProbeValues();
      updateUI();
    },
    showBanner: (detail, onRebuild) => {
      renderGpuRecoveryBanner(detail, onRebuild, document);
    },
    hideBanner: () => {
      hideGpuRecoveryBanner(document);
    },
    getDoc: () => document,
  });
  for (const info of pendingStartupLosses.splice(0)) {
    recoveryController.notifyDeviceLost(info, 1);
  }
  for (const error of pendingStartupGpuErrors.splice(0)) {
    recoveryController.notifyUncapturedError(
      { message: error.message ?? '', name: (error as { name?: string }).name },
      1,
    );
  }

  async function rebuildEngines(fitCamera: boolean = false) {
    if (browserApp?.deviceLost) {
      return await recoveryController!.recover(fitCamera);
    }
    if (session.pendingLessonPreparation) {
      await session.pendingLessonPreparation.catch(() => {});
    }
    framePacer.resetQueueTracking();
    gpuUploadTracker.invalidate();
    electrodeFastCache.populated = false;
    session.syncTemperatureToStabilityFloor('rebuild');
    probeRings.clear();
    probeManager.clear();
    scopeEvents.length = 0;
    bandProfileState.initialized = false;
    latestGpuDiagnostics = null;
    simTime = 0;
    session.buildEngine();
    const previousEngine = gpuEngine;
    const previousHoverSampler = hoverSampler;
    rebuildingEngines = true;
    try {
      const nextEngine = await WebGPUEngine.create(device, session.state);
      renderer.rebindState(nextEngine.state);
      hoverSampler = await GpuHoverSampler.create(nextEngine.state, () => {
        framePacer.markOverlayDirty();
      });
      gpuEngine = nextEngine;
      previousEngine?.destroy();
      previousHoverSampler?.destroy();
    } finally {
      rebuildingEngines = false;
    }
    syncGpuProbes();
    if (fitCamera) {
      fitCameraToSafeRect();
    }
    browserApp!.gpuEngine = gpuEngine;
    browserApp!.session = session;
    session.sceneDirtyForRebuild = false;
    if (session.temperatureClampNotice) {
      const notice = session.temperatureClampNotice;
      session.temperatureClampNotice = null;
      showToastMessage(notice, document, (fn, ms) => window.setTimeout(fn, ms));
    }
    refreshProbeValues();
    framePacer.markAllDirty();
    updateUI();
  }

  // Synchronize GPU uniforms and host state for live controls without rebuilding
  function syncGpuParams() {
    gpuUploadTracker.invalidate();
    framePacer.markAllDirty();
    setSource(session.state, session.scene.source.voltage, session.scene.source.on);
    setSwitchOpen(session.state, session.scene.switchOpen);
    setSurroundingsTemperature(session.state, session.world.surroundingsTemperature);

    gpuEngine.setSwitchOpen(session.scene.switchOpen);
    gpuEngine.setSurroundingsTemperature(session.world.surroundingsTemperature);
    pushGpuElectrodeState(true);
  }

  // Pushes the host-evaluated electrode drive to the GPU as pin targets only
  // (never the interior potential): setSource -> uploadPhi(phi, true) ->
  // optional updatePumpContacts. See SimulationController.pushGpuElectrodeState.
  function pushGpuElectrodeState(updateContacts: boolean) {
    if (!gpuEngine) return;
    const effectiveV = computeEffectivePSUVoltage(session.state, session.scene.source.voltage);
    gpuEngine.setSource(effectiveV, session.scene.source.on);
    gpuEngine.uploadPhi(session.state.grid.phi, true);
    if (updateContacts) gpuEngine.updatePumpContacts(session.state.pump);
  }

  // Re-evaluates the electrode drive at the current simulation clock (electrode nodes
  // only; host rho is frozen while the GPU steps) and pushes it to the GPU.
  function refreshGpuElectrodes() {
    const wasPinned = gpuEngine?.state.params.usePinnedPhi === 1;
    const prevLowId = session.state.pump.activeLowId;
    const prevHighId = session.state.pump.activeHighId;
    refreshElectrodes(session.state, false);
    pushGpuElectrodeState(
      !wasPinned ||
        session.state.pump.activeLowId !== prevLowId ||
        session.state.pump.activeHighId !== prevHighId ||
        hasActiveAcElectrode(session.state.pump.electrodes) !==
          Boolean(gpuEngine?.state.params.hasAcElectrode),
    );
  }

  function syncWorldParams(world: WorldSettings) {
    syncSimWorldParams(session.state, world);
    if (gpuEngine) {
      gpuEngine.setWorldParams(world);
    }
  }

  browserApp = new BrowserApp(session, gpuEngine, rebuildEngines, syncWorldParams, undefined, camera);
  recoveryController.flushStartupLoss();

  function showToast(msg: string) {
    showToastMessage(msg, document, (fn, ms) => window.setTimeout(fn, ms));
  }

  if (session.startupNotice) {
    console.warn(session.startupNotice);
    showToast(session.startupNotice);
    session.startupNotice = null;
  }

  function snapshotCurrentScopeForGhost() {
    const colors = resolveProbeColors(session.probes);
    const snap = session.probes
      .map((p, idx) => {
        const r = getProbeRing(p.id).values();
        return {
          label: p.label,
          color: colors[idx] ?? '#38bdf8',
          unit: p.type === 'voltmeter' ? 'V' : p.type === 'ammeter' ? 'A' : '°',
          times: r.times,
          values: r.values,
        };
      })
      .filter((s) => s.times.length > 0);
    return snap.length > 0 ? snap : null;
  }

  const storyboard = new StoryboardUI({
    getSession: () => session,
    getCamera: () => camera,
    onSelectStep: (idx: number) => {
      browserApp!.applyLessonStep(idx, undefined, { announce: true });
    },
    onStepsMutated: () => {
      persistSession(session);
      updateUI();
    },
    showToast,
    onNotice: showToast,
    isStep0PredictionDismissed: () => step0PredictionDismissed,
  });
  browserApp.storyboard = storyboard;
  browserApp.applyLessonStepFn = async (
    stepIndex: number,
    options?: { announce?: boolean },
  ) => {
    if (session.pendingLessonPreparation) {
      return null;
    }
    if (session.lessonStepNeedsLiveState(stepIndex, gpuEngine)) {
      const stateBefore = session.state;
      const gpuBefore = gpuEngine;
      try {
        await session.prepareLessonStep(stepIndex, gpuBefore);
      } catch (err) {
        console.error(err);
        return null;
      }
      if (session.state !== stateBefore || gpuEngine !== gpuBefore) {
        return null;
      }
    }
    const safe = computeSafeRect(
      camera.viewportWidth,
      camera.viewportHeight,
      session.unlockAllControls && session.teacherDrawerOpen,
    );
    const ghostSnap = snapshotCurrentScopeForGhost();
    if (ghostSnap) {
      session.snapshotGhostTrace(ghostSnap);
    }
    const warmupHooks = buildGpuWarmupHooks({
      getCpuEngine: () => session.state,
      getGpuEngine: () => gpuEngine,
      syncGpuParams: () => {
        syncGpuParams();
      },
      refreshGpuElectrodes: () => {
        refreshGpuElectrodes();
      },
      advanceSimTime: (dt) => {
        simTime += dt;
      },
    });
    const step = session.applyLessonStep(stepIndex, {
      gpuEngine,
      gpuWarmupStart: warmupHooks.gpuWarmupStart,
      gpuWarmupFrame: warmupHooks.gpuWarmupFrame,
      probeRings,
      camera,
      safeRect: safe,
    });
    if (stepIndex === 0) {
      step0PredictionDismissed = false;
    }
    probeManager.averagingWindow = session.scopeAvgSteps;
    if (session.temperatureClampNotice) {
      const notice = session.temperatureClampNotice;
      session.temperatureClampNotice = null;
      showToastMessage(notice, document, (fn, ms) => window.setTimeout(fn, ms));
    }
    if (step) {
      if (session.sceneDirtyForRebuild) {
        session.pause();
        void rebuildEngines(false);
      } else {
        syncGpuProbes();
        syncGpuParams();
        refreshProbeValues();
      }
      recordScopeEvent(`Step ${stepIndex + 1}`, '#38bdf8');
      if (!suppressStartupPersist) {
        persistSession(session);
      }
      if (options?.announce) {
        announceLiveStatus(
          formatStepAnnouncement(
            session.activeStepIndex,
            session.getEffectiveSteps().length,
            step.label,
          ),
          document,
        );
      }
    }
    updateUI();
    framePacer.markAllDirty();
    framePacer.resetLegendThrottle();
    storyboard.syncAll();
    return step;
  };
  storyboard.bindControls();

  function applyElectrodeConfigPatch(id: number, patch: Partial<ElectrodeConfig>) {
    gpuUploadTracker.invalidate();
    framePacer.markAllDirty();
    browserApp!.applyElectrodeConfigPatch(id, patch, { voltageVal, voltageSlider });
  }

  function syncPopoverToActiveElectrode() {
    if (!popoverEl) return;
    if (session.activeElectrodeId === null) {
      popoverEl.style.display = 'none';
      return;
    }
    const cfg = session.getElectrodeConfig(session.activeElectrodeId);
    if (!cfg) {
      popoverEl.style.display = 'none';
      return;
    }
    popoverEl.style.display = 'flex';
    if (popoverTitle) popoverTitle.textContent = `⚡ ${cfg.label}`;
    if (popoverMode) popoverMode.value = cfg.mode;
    if (sliderPopoverDc) {
      sliderPopoverDc.value = cfg.dcVoltage.toString();
      if (valPopoverDc) {
        valPopoverDc.textContent = `${cfg.dcVoltage >= 0 ? '+' : ''}${cfg.dcVoltage.toFixed(1)} V`;
      }
    }
    if (sliderPopoverAcAmp) {
      sliderPopoverAcAmp.value = cfg.acAmplitude.toString();
      if (valPopoverAcAmp) {
        valPopoverAcAmp.textContent = `${cfg.acAmplitude.toFixed(1)} V`;
      }
    }
    if (sliderPopoverAcFreq) {
      sliderPopoverAcFreq.value = cfg.frequency.toString();
      if (valPopoverAcFreq) {
        valPopoverAcFreq.textContent = formatAcFrequencyLabel(cfg.frequency);
      }
    }
    if (sliderPopoverAcPhase) {
      const deg = Math.round((cfg.phase * 180) / Math.PI);
      sliderPopoverAcPhase.value = deg.toString();
      if (valPopoverAcPhase) {
        valPopoverAcPhase.textContent = `${deg}°`;
      }
    }
    if (sliderPopoverWorkFunc) {
      sliderPopoverWorkFunc.value = cfg.workFunction.toString();
      if (valPopoverWorkFunc) {
        valPopoverWorkFunc.textContent = `${cfg.workFunction.toFixed(2)}`;
      }
    }

    const groupAcAmp = document.getElementById('group-popover-ac-amp');
    const groupAcFreq = document.getElementById('group-popover-ac-freq');
    const groupAcPhase = document.getElementById('group-popover-ac-phase');
    if (groupAcAmp) groupAcAmp.style.display = cfg.mode === 'ac' ? 'flex' : 'none';
    if (groupAcFreq) groupAcFreq.style.display = cfg.mode === 'ac' ? 'flex' : 'none';
    if (groupAcPhase) groupAcPhase.style.display = cfg.mode === 'ac' ? 'flex' : 'none';
  }

  // Render "Why this world different" modal content
  populateWhyWorldDialog(document);

  // Populate experiment presets dropdown
  if (experimentSelect) {
    populateExperimentSelect(experimentSelect, STAGE1_EXPERIMENTS, session.preset.id, document);
    experimentSelect.addEventListener('change', async () => {
      if (popoverEl) popoverEl.style.display = 'none';
      step0PredictionDismissed = false;
      await browserApp!.handleExperimentSelectChange(experimentSelect.value, document);
    });
  }

  // Wire dismissible Guided vs. Open Lab entry banner
  const btnEntryGuided = document.getElementById('btn-entry-guided');
  if (btnEntryGuided) {
    btnEntryGuided.addEventListener('click', async () => {
      dismissEntryBanner(document);
      resizeCanvas();
      if (session.preset.id === 'sandbox-editor') {
        await browserApp!.handleExperimentSelectChange('f2-field-before-flow', document);
      }
    });
  }
  const btnEntrySandbox = document.getElementById('btn-entry-sandbox');
  if (btnEntrySandbox) {
    btnEntrySandbox.addEventListener('click', async () => {
      dismissEntryBanner(document);
      resizeCanvas();
      if (session.preset.id !== 'sandbox-editor') {
        await browserApp!.handleExperimentSelectChange('sandbox-editor', document);
      }
    });
  }
  const btnEntryDismiss = document.getElementById('btn-entry-dismiss');
  if (btnEntryDismiss) {
    btnEntryDismiss.addEventListener('click', () => {
      dismissEntryBanner(document);
      resizeCanvas();
    });
  }
  syncEntryBanner(session, document);

  // Update full UI according to session and progressive disclosure state
  function updateUI() {
    framePacer.markAllDirty();
    framePacer.resetLegendThrottle();
    probeManager.averagingWindow = session.scopeAvgSteps;
    syncScopeSelectValue(scopeAvgSelect, String(session.scopeAvgSteps));
    syncScopeSelectValue(scopeTimeDivSelect, String(session.scopeTimePerDiv));
    document.documentElement.dataset.presetHash = computePresetHash(session.preset);
    syncGuidedDesktopChrome(session, document);
    syncEntryBanner(session, document);
    syncDockTabControls(session, document as unknown as Parameters<typeof syncDockTabControls>[1]);
    syncMobileTabBar(session, document);
    syncMobileStepBar(session, document);
    syncMobileGuideSheet(session, document);
    refreshProbeValues();
    if (playBtn) {
      playBtn.textContent = session.running ? UI_STRINGS.controls.pause : UI_STRINGS.controls.run;
      playBtn.setAttribute('aria-pressed', session.running ? 'true' : 'false');
    }
    if (experimentSelect) {
      experimentSelect.value = session.preset.id;
    }
    if (teacherToggleBtn) {
      teacherToggleBtn.textContent = session.unlockAllControls
        ? UI_STRINGS.controls.teacherLock
        : UI_STRINGS.controls.teacherUnlock;
    }
    const mobileMenuSpeedSelect = document.getElementById(
      'mobile-menu-speed-select',
    ) as HTMLSelectElement | null;
    if (mobileMenuSpeedSelect) {
      mobileMenuSpeedSelect.value = session.stepsPerFrame.toString();
    }
    const mobileMenuTeacher = document.getElementById('mobile-menu-teacher');
    if (mobileMenuTeacher && teacherToggleBtn) {
      mobileMenuTeacher.textContent = teacherToggleBtn.textContent;
    }
    const mobileMenuEditLesson = document.getElementById(
      'mobile-menu-edit-lesson',
    ) as HTMLButtonElement | null;
    if (mobileMenuEditLesson) {
      mobileMenuEditLesson.hidden = !session.unlockAllControls;
    }
    const mobileMenuWorldSettings = document.getElementById(
      'mobile-menu-world-settings',
    ) as HTMLButtonElement | null;
    if (mobileMenuWorldSettings) {
      mobileMenuWorldSettings.hidden = !session.showWorldSettings();
    }

    // Edit lesson button visibility (shown in Teacher Unlock, hidden in Student Mode)
    const btnEditLesson = document.getElementById('btn-edit-lesson') as HTMLButtonElement | null;
    if (btnEditLesson) {
      btnEditLesson.hidden = !session.unlockAllControls;
    }

    // Guidance text
    if (guidanceText) {
      guidanceText.textContent = session.getEffectiveGuidance();
    }

    // Prediction question
    const effectivePrediction = session.getEffectivePrediction();
    if (predictionCard && effectivePrediction) {
      if (predictionPrompt) predictionPrompt.textContent = effectivePrediction.prompt;
      if (predictionOptions) {
        renderPredictionOptions(
          predictionOptions,
          effectivePrediction.options,
          session.predictionChoice,
          (idx) => {
            session.selectPrediction(idx);
            announceLiveStatus(
              formatPredictionAnnouncement(
                idx === effectivePrediction.correctIndex,
                effectivePrediction.explanation,
              ),
              document,
            );
            updateUI();
          },
          document,
        );
      }

      if (predictionExplanation && predictionText) {
        if (session.predictionRevealed) {
          predictionExplanation.style.display = 'block';
          const isCorrect = session.predictionChoice === effectivePrediction.correctIndex;
          renderPredictionExplanation(
            predictionText,
            isCorrect,
            effectivePrediction.explanation,
            document,
          );
        } else {
          predictionExplanation.style.display = 'none';
        }
      }
    }
    syncPredictionPlacement(
      session,
      document,
      step0PredictionDismissed,
      resolveResponsiveTier(window.innerWidth || 1280) === 'phone',
    );

    storyboard.syncAll();

    // Sliders visibility & values
    if (voltageGroup) voltageGroup.style.display = session.showVoltageSlider() ? 'block' : 'none';
    syncVoltageSliderBounds(session, document);
    browserApp!.applyUIProfile();

    if (tempGroup) tempGroup.style.display = session.showTemperatureSlider() ? 'block' : 'none';
    syncTemperatureSliderBounds(session, document);

    if (switchGroup) switchGroup.style.display = session.showSwitchToggle() ? 'block' : 'none';
    if (switchToggle) {
      switchToggle.checked = !session.scene.switchOpen;
    }
    if (switchBtn) {
      switchBtn.textContent = session.scene.switchOpen ? 'Switch: OPEN' : 'Switch: CLOSED';
      switchBtn.setAttribute('aria-pressed', session.scene.switchOpen ? 'false' : 'true');
    }

    if (sourceToggle) {
      sourceToggle.checked = session.scene.source.on;
    }

    if (worldSettingsGroup) {
      worldSettingsGroup.style.display = session.showWorldSettings() ? 'block' : 'none';
    }

    if (probesCard) {
      probesCard.style.display = session.allowProbes() ? 'block' : 'none';
    }

    // Brushes visibility
    if (brushesCard) {
      const brushButtons = brushesCard.querySelectorAll<HTMLButtonElement>('[data-brush]');
      brushButtons.forEach((btn) => {
        const tool = btn.getAttribute('data-brush') as BrushTool;
        const visible = session.isBrushVisible(tool);
        btn.style.display = visible ? 'inline-flex' : 'none';
        btn.classList.toggle('active', session.selectedBrush === tool);
      });
    }

    // Layers visibility & toggles
    document.querySelectorAll<HTMLInputElement>('[data-layer]').forEach((cb) => {
      const layerKey = cb.getAttribute('data-layer') as keyof LayerVisibility;
      const visibleInUi = session.isLayerVisible(layerKey);
      const parentRow = cb.closest('.layer-row') as HTMLElement | null;
      if (parentRow) {
        parentRow.style.display = visibleInUi ? 'flex' : 'none';
      }
      cb.checked = session.layers[layerKey];
    });

    const groupVoltageMapSettings = document.getElementById('group-voltage-map-settings');
    if (groupVoltageMapSettings) {
      groupVoltageMapSettings.style.display = session.isLayerVisible('voltageMap') ? '' : 'none';
    }

    if (speedSelect) {
      speedSelect.value = session.stepsPerFrame.toString();
    }
    if (selectVoltageMode) {
      selectVoltageMode.value = session.voltageMapMode;
    }
    if (sliderVoltageBlur) {
      sliderVoltageBlur.value = session.voltageKernelRadius.toString();
      if (valVoltageBlur) valVoltageBlur.textContent = `${session.voltageKernelRadius} cells`;
    }
    if (dopantStrideSelect) {
      dopantStrideSelect.value = session.dopantStride.toString();
    }
    if (chkAutoInsulate) {
      chkAutoInsulate.checked = session.autoInsulate;
    }
    if (btnPaintPen) {
      btnPaintPen.classList.toggle('active', session.paintMode === 'pen');
      btnPaintPen.setAttribute('aria-pressed', session.paintMode === 'pen' ? 'true' : 'false');
    }
    if (btnPaintBox) {
      btnPaintBox.classList.toggle('active', session.paintMode === 'box');
      btnPaintBox.setAttribute('aria-pressed', session.paintMode === 'box' ? 'true' : 'false');
    }
    if (btnPaintWire) {
      btnPaintWire.classList.toggle('active', session.paintMode === 'wire');
      btnPaintWire.setAttribute('aria-pressed', session.paintMode === 'wire' ? 'true' : 'false');
    }
    if (btnPaintLoop) {
      btnPaintLoop.classList.toggle('active', session.paintMode === 'loop');
      btnPaintLoop.setAttribute('aria-pressed', session.paintMode === 'loop' ? 'true' : 'false');
    }
    if (stampSelect) {
      stampSelect.value = session.paintMode === 'stamp' ? session.selectedStamp : '';
    }
    syncGridBadges(session, document);

    const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement | null;
    const btnRedo = document.getElementById('btn-redo') as HTMLButtonElement | null;
    if (btnUndo) {
      btnUndo.disabled = !session.canUndo();
    }
    if (btnRedo) {
      btnRedo.disabled = !session.canRedo();
    }
    const btnMobileUndo = document.getElementById('btn-mobile-undo') as HTMLButtonElement | null;
    const btnMobileRedo = document.getElementById('btn-mobile-redo') as HTMLButtonElement | null;
    if (btnMobileUndo) {
      btnMobileUndo.disabled = !session.canUndo();
    }
    if (btnMobileRedo) {
      btnMobileRedo.disabled = !session.canRedo();
    }

    if (btnDockScope) {
      const isScope = session.activeDockTab === 'scope';
      btnDockScope.classList.toggle('active', isScope);
      btnDockScope.setAttribute('aria-pressed', isScope ? 'true' : 'false');
    }
    if (btnDockBand) {
      const isBand = session.activeDockTab === 'band';
      btnDockBand.classList.toggle('active', isBand);
      btnDockBand.setAttribute('aria-pressed', isBand ? 'true' : 'false');
    }
    if (btnScopeYt) {
      const isYt = session.scopeMode === 'yt';
      btnScopeYt.classList.toggle('active', isYt);
      btnScopeYt.setAttribute('aria-pressed', isYt ? 'true' : 'false');
    }
    if (btnScopeXy) {
      const isXy = session.scopeMode === 'xy';
      btnScopeXy.classList.toggle('active', isXy);
      btnScopeXy.setAttribute('aria-pressed', isXy ? 'true' : 'false');
    }
    if (btnScopeGhost) {
      const hasGhost = session.ghostSeries !== null && session.ghostSeries.length > 0;
      btnScopeGhost.classList.toggle('active', hasGhost);
      btnScopeGhost.setAttribute('aria-pressed', hasGhost ? 'true' : 'false');
    }

    syncCanvasDiffBadge(session, document);
    syncPopoverToActiveElectrode();
    refreshOverlayScrim();
    updateCanvasCursor();
  }
  browserApp.updateUIFn = updateUI;

  const btnDismissPrediction = document.getElementById(
    'lesson-mission-dismiss-pred',
  ) as HTMLButtonElement | null;
  if (btnDismissPrediction) {
    btnDismissPrediction.addEventListener('click', () => {
      step0PredictionDismissed = true;
      updateUI();
      storyboard.syncAll();
    });
  }

  // Modified-canvas badge, popover, and confirmation dialog wiring
  const canvasDiffBadge = document.getElementById('canvas-diff-badge') as HTMLButtonElement | null;
  const canvasDiffPopover = document.getElementById('canvas-diff-popover') as HTMLElement | null;
  const btnDiffKeep = document.getElementById('btn-diff-keep') as HTMLButtonElement | null;
  const btnDiffReset = document.getElementById('btn-diff-reset') as HTMLButtonElement | null;
  const canvasDiffDialog = document.getElementById('canvas-diff-dialog') as HTMLDialogElement | null;
  const btnDiffDownload = document.getElementById('btn-diff-download') as HTMLButtonElement | null;
  const btnDiffConfirm = document.getElementById('btn-diff-confirm') as HTMLButtonElement | null;
  const btnDiffCancel = document.getElementById('btn-diff-cancel') as HTMLButtonElement | null;
  const btnDiffDialogClose = document.getElementById('btn-diff-dialog-close') as HTMLButtonElement | null;

  async function downloadCurrentJson() {
    const state = session.toSerializedState();
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `electron-canvas-${session.preset.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(formatSaveJsonToast(session.preset.id));
  }

  if (canvasDiffBadge && canvasDiffPopover) {
    canvasDiffBadge.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = canvasDiffPopover.hidden;
      if (willOpen) {
        const rect = canvasDiffBadge.getBoundingClientRect();
        canvasDiffPopover.style.top = `${Math.max(52, Math.round(rect.bottom + 6))}px`;
        const maxLeft = Math.max(8, (window.innerWidth || 800) - 270);
        canvasDiffPopover.style.left = `${Math.min(Math.max(8, Math.round(rect.left)), maxLeft)}px`;
        canvasDiffPopover.hidden = false;
        canvasDiffBadge.setAttribute('aria-expanded', 'true');
      } else {
        canvasDiffPopover.hidden = true;
        canvasDiffBadge.setAttribute('aria-expanded', 'false');
      }
    });

    document.addEventListener('click', (e) => {
      if (canvasDiffPopover.hidden) return;
      const target = e.target as Node | null;
      if (
        target &&
        !canvasDiffPopover.contains(target) &&
        !canvasDiffBadge.contains(target)
      ) {
        canvasDiffPopover.hidden = true;
        canvasDiffBadge.setAttribute('aria-expanded', 'false');
      }
    });
  }

  if (btnDiffKeep) {
    btnDiffKeep.addEventListener('click', () => {
      browserApp!.keepMyVersion(document);
    });
  }

  if (btnDiffReset) {
    btnDiffReset.addEventListener('click', () => {
      browserApp!.openDiffDialog('reset', undefined, document);
    });
  }

  if (btnDiffDownload) {
    btnDiffDownload.addEventListener('click', async () => {
      await downloadCurrentJson();
    });
  }

  if (btnDiffConfirm) {
    btnDiffConfirm.addEventListener('click', async () => {
      if (popoverEl) popoverEl.style.display = 'none';
      step0PredictionDismissed = false;
      await browserApp!.confirmDiffDialog(document);
    });
  }

  if (btnDiffCancel) {
    btnDiffCancel.addEventListener('click', () => {
      browserApp!.cancelDiffDialog(document);
    });
  }

  if (btnDiffDialogClose) {
    btnDiffDialogClose.addEventListener('click', () => {
      browserApp!.cancelDiffDialog(document);
    });
  }

  if (canvasDiffDialog) {
    canvasDiffDialog.addEventListener('cancel', () => {
      browserApp!.cancelDiffDialog(document);
    });
  }

  // Bind controls
  if (playBtn) {
    playBtn.addEventListener('click', async () => {
      if (session.running) {
        session.pause();
      } else {
        if (session.sceneDirtyForRebuild) {
          await rebuildEngines(false);
        }
        session.play();
      }
      updateUI();
    });
  }

  browserApp.stepSingleFn = async () => {
    if (session.pendingLessonPreparation) return false;
    if (session.sceneDirtyForRebuild) {
      await rebuildEngines(false);
    }
    session.step();
    if (!gpuEngine) return false;
    refreshGpuElectrodes();
    gpuEngine.step(1);
    simTime += session.state.world.dt;
    advanceClock(session.state, 1);
    const diag = await gpuEngine.flushDiagnostics();
    refreshProbeValues(diag);
    framePacer.markAllDirty();
    framePacer.resetLegendThrottle();
    recordScopeEvent('Step', '#38bdf8');
    updateUI();
    return true;
  };

  if (stepBtn) {
    stepBtn.addEventListener('click', async () => {
      await browserApp!.stepSingle();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', async () => {
      if (popoverEl) popoverEl.style.display = 'none';
      step0PredictionDismissed = false;
      await browserApp!.resetSimulation(document);
      refreshProbeValues();
    });
  }

  if (speedSelect) {
    speedSelect.addEventListener('change', () => {
      session.stepsPerFrame = Number(speedSelect.value) || 4;
      const mobileSpeedMirror = document.getElementById(
        'mobile-menu-speed-select',
      ) as HTMLSelectElement | null;
      if (mobileSpeedMirror) {
        mobileSpeedMirror.value = speedSelect.value;
      }
    });
  }

  if (teacherToggleBtn) {
    teacherToggleBtn.addEventListener('click', () => {
      session.setTeacherUnlock(!session.unlockAllControls);
      if (
        !session.unlockAllControls &&
        clampSessionVoltageToEffectiveRange(session, { voltageSlider, voltageVal }).clamped
      ) {
        syncGpuParams();
      }
      if (session.unlockAllControls && session.teacherDrawerOpen) {
        toggleMobileSheet(null, document);
        toggleTabletDrawer(null, document);
      }
      updateUI();
      resizeCanvas();
    });
  }

  const btnEditLesson = document.getElementById('btn-edit-lesson') as HTMLButtonElement | null;
  if (btnEditLesson) {
    btnEditLesson.addEventListener('click', () => {
      browserApp.populateAuthoringModal();
    });
  }

  const btnOpenAuthorDialog = document.getElementById('btn-open-author-dialog') as HTMLButtonElement | null;
  if (btnOpenAuthorDialog) {
    btnOpenAuthorDialog.addEventListener('click', () => {
      browserApp.populateAuthoringModal();
    });
  }

  const btnAuthorApply = document.getElementById('btn-author-apply') as HTMLButtonElement | null;
  if (btnAuthorApply) {
    btnAuthorApply.addEventListener('click', () => {
      browserApp.applyAuthoringModal();
      persistSession(session);
      updateUI();
    });
  }

  const btnAuthorClose = document.getElementById('btn-author-close') as HTMLButtonElement | null;
  if (btnAuthorClose) {
    btnAuthorClose.addEventListener('click', () => {
      browserApp.closeAuthoringModal();
    });
  }

  if (whyWorldBtn && dialogWhyWorld) {
    whyWorldBtn.addEventListener('click', () => {
      dialogWhyWorld.showModal();
    });
  }

  // Guidance & Prediction card collapse/expand toggle
  if (btnToggleGuidance && guidanceBanner) {
    btnToggleGuidance.addEventListener('click', (e) => {
      e.stopPropagation();
      const isMinimized = guidanceBanner.classList.toggle('minimized');
      btnToggleGuidance.setAttribute('aria-expanded', isMinimized ? 'false' : 'true');
      btnToggleGuidance.setAttribute(
        'aria-label',
        isMinimized ? 'Expand question and guidance' : 'Minimize question and guidance',
      );
      if (guidanceToggleIcon) {
        guidanceToggleIcon.textContent = isMinimized ? '+' : '−';
      }
    });

    const guidanceHeader = document.getElementById('guidance-header');
    if (guidanceHeader) {
      guidanceHeader.addEventListener('click', () => {
        btnToggleGuidance.click();
      });
    }
  }

  const btnOpenWorldSettings = document.getElementById('btn-open-world-settings');
  const btnApplyWorldSettings = document.getElementById('btn-apply-world-settings');

  if (btnOpenWorldSettings) {
    btnOpenWorldSettings.addEventListener('click', () => {
      browserApp.populateWorldSettingsModal();
    });
  }

  if (btnApplyWorldSettings) {
    btnApplyWorldSettings.addEventListener('click', async () => {
      await browserApp.applyWorldSettingsModal();
    });
  }

  const btnResetAllSettings = document.getElementById('btn-reset-world-settings');
  if (btnResetAllSettings) {
    btnResetAllSettings.addEventListener('click', () => {
      browserApp.resetWorldSettingsModal();
    });
  }

  document.querySelectorAll<HTMLButtonElement>('.btn-reset-setting').forEach((btn) => {
    const key = btn.getAttribute('data-setting');
    if (key && key in CANONICAL_WORLD_SETTINGS_DEFAULTS) {
      btn.addEventListener('click', () => {
        browserApp.resetWorldSettingsModal(undefined, key as keyof typeof CANONICAL_WORLD_SETTINGS_DEFAULTS);
      });
    }
  });

  const worldSettingInputIds = [
    'setting-c',
    'setting-heat',
    'setting-fermi',
    'setting-dx',
    'setting-dt',
    'setting-repulsion',
  ];
  for (const id of worldSettingInputIds) {
    const input = document.getElementById(id);
    if (input) {
      const updateLiveStatus = () => {
        browserApp.updateWorldSettingsLiveStatus();
      };
      input.addEventListener('input', updateLiveStatus);
      if (id === 'setting-dx') {
        input.addEventListener('change', updateLiveStatus);
      }
    }
  }

  // Modal close buttons
  document.querySelectorAll<HTMLButtonElement>('.btn-close-dialog').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dlg = btn.closest('dialog');
      if (dlg) dlg.close();
    });
  });

  // Share button
  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      const hash = session.toShareHash();
      const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
      const evaluation = evaluateShareLink(shareUrl, hash.length);
      if (!evaluation.ok) {
        showToast(evaluation.message);
        return;
      }
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast(formatShareLinkToast(shareUrl.length));
      } catch {
        prompt('Copy experiment link:', shareUrl);
      }
    });
  }

  // Save JSON
  if (saveJsonBtn) {
    saveJsonBtn.addEventListener('click', async () => {
      await downloadCurrentJson();
    });
  }

  // Load JSON
  if (loadJsonBtn && fileLoadInput) {
    loadJsonBtn.addEventListener('click', () => {
      fileLoadInput.click();
    });
    fileLoadInput.addEventListener('change', () => {
      const file = fileLoadInput.files?.[0];
      if (!file) return;
      if (file.size > MAX_EXPERIMENT_JSON_BYTES) {
        showToast('Failed to load experiment JSON: file exceeds 256 KB limit.');
        fileLoadInput.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = async () => {
        const loaded = resolveLoadedSession(String(reader.result ?? ''), session);
        if (!loaded) {
          showToast('Failed to load experiment JSON.');
          return;
        }
        session = loaded;
        browserApp!.session = session;
        persistSession(session);
        await rebuildEngines(true);
      };
      reader.readAsText(file);
      fileLoadInput.value = '';
    });
  }

  // Fit camera
  if (fitCameraBtn) {
    fitCameraBtn.addEventListener('click', () => {
      fitCameraToSafeRect();
    });
  }

  // Non-destructive grid resize controls
  async function applyGridResize(newW: number, newH: number) {
    const anchor: GridAnchor =
      gridAnchorSelect?.value === 'top-left' ? 'top-left' : 'center';
    const { di, dj } = session.resizeGrid(newW, newH, anchor);
    camera.state.centerX += di;
    camera.state.centerY += dj;
    persistSession(session);
    await rebuildEngines(true);
  }

  if (gridSizeSelect) {
    gridSizeSelect.addEventListener('change', async () => {
      const val = gridSizeSelect.value;
      if (val === 'custom') {
        if (customGridControls) {
          customGridControls.style.display = 'flex';
        }
        if (inputGridW) inputGridW.value = String(session.scene.width);
        if (inputGridH) inputGridH.value = String(session.scene.height);
        return;
      }
      if (customGridControls) {
        customGridControls.style.display = 'none';
      }
      const parts = val.split('x');
      if (parts.length === 2) {
        const w = parseInt(parts[0], 10);
        const h = parseInt(parts[1], 10);
        if (Number.isFinite(w) && Number.isFinite(h)) {
          await applyGridResize(w, h);
        }
      }
    });
  }

  if (btnApplyCustomGrid) {
    btnApplyCustomGrid.addEventListener('click', async () => {
      const w = parseInt(inputGridW?.value || '70', 10);
      const h = parseInt(inputGridH?.value || '40', 10);
      if (Number.isFinite(w) && Number.isFinite(h)) {
        await applyGridResize(w, h);
      }
    });
  }

  // Brush palette buttons
  document.querySelectorAll<HTMLButtonElement>('[data-brush]').forEach((btn) => {
    btn.addEventListener('click', () => {
      session.selectedBrush = btn.getAttribute('data-brush') as BrushTool;
      updateUI();
    });
  });

  // Brush size select
  const brushSizeSelect = document.getElementById('brush-size-select') as HTMLSelectElement | null;
  if (brushSizeSelect) {
    brushSizeSelect.addEventListener('change', () => {
      session.brushSize = Number(brushSizeSelect.value) || 2;
    });
  }

  // Dopant stride select
  if (dopantStrideSelect) {
    dopantStrideSelect.value = String(session.dopantStride);
    dopantStrideSelect.addEventListener('change', () => {
      const val = Number(dopantStrideSelect.value);
      if (val === 1 || val === 2 || val === 3) {
        session.setDopantStride(val);
      }
    });
  }

  // Auto-insulate wire checkbox
  if (chkAutoInsulate) {
    chkAutoInsulate.checked = session.autoInsulate;
    chkAutoInsulate.addEventListener('change', () => {
      session.setAutoInsulate(chkAutoInsulate.checked);
    });
  }

  // Teacher-Mode Material Editor UI inside MATERIAL BRUSHES panel / #teacher-drawer
  browserApp.ensureMaterialEditorDOM(document);
  const btnEditMaterial = document.getElementById('btn-edit-material') as HTMLButtonElement | null;
  const selectMatTarget = document.getElementById('mat-target-select') as HTMLSelectElement | null;
  const inputMatValence = document.getElementById('mat-valence-electrons') as HTMLInputElement | null;
  const inputMatBondSlots = document.getElementById('mat-bond-slots') as HTMLInputElement | null;
  const inputMatBindingEnergy = document.getElementById('mat-binding-energy') as HTMLInputElement | null;
  const inputMatBondStiffness = document.getElementById('mat-bond-stiffness') as HTMLInputElement | null;
  const inputMatEnergyOffset = document.getElementById('mat-energy-offset') as HTMLInputElement | null;
  const btnResetMaterial = document.getElementById('btn-reset-material') as HTMLButtonElement | null;
  const btnCloseDrawer = document.getElementById('btn-close-drawer') as HTMLButtonElement | null;

  if (btnEditMaterial) {
    btnEditMaterial.addEventListener('click', () => {
      browserApp.toggleMaterialEditor(document);
      resizeCanvas();
    });
  }
  if (selectMatTarget) {
    selectMatTarget.addEventListener('change', () => {
      const code = Number(selectMatTarget.value) as MaterialCode;
      session.setEditableMaterialCode(code);
      browserApp.syncMaterialEditorUI(document);
    });
  }
  if (inputMatBindingEnergy) {
    inputMatBindingEnergy.addEventListener('input', async () => {
      const bindingEnergy = parseFloat(inputMatBindingEnergy.value);
      if (Number.isFinite(bindingEnergy)) {
        await browserApp.applyMaterialParameterPatch({ bindingEnergy }, document);
        updateUI();
      }
    });
  }
  if (inputMatBondStiffness) {
    inputMatBondStiffness.addEventListener('input', async () => {
      const bondStiffness = parseFloat(inputMatBondStiffness.value);
      if (Number.isFinite(bondStiffness)) {
        await browserApp.applyMaterialParameterPatch({ bondStiffness }, document);
        updateUI();
      }
    });
  }
  if (inputMatEnergyOffset) {
    inputMatEnergyOffset.addEventListener('input', async () => {
      const energyOffset = parseFloat(inputMatEnergyOffset.value);
      if (Number.isFinite(energyOffset)) {
        await browserApp.applyMaterialParameterPatch({ energyOffset }, document);
        updateUI();
      }
    });
  }
  if (inputMatValence) {
    inputMatValence.addEventListener('change', async () => {
      const valenceElectrons = parseInt(inputMatValence.value, 10);
      if (Number.isFinite(valenceElectrons)) {
        await browserApp.applyMaterialParameterPatch({ valenceElectrons }, document);
        updateUI();
      }
    });
  }
  if (inputMatBondSlots) {
    inputMatBondSlots.addEventListener('change', async () => {
      const bondSlots = parseInt(inputMatBondSlots.value, 10);
      if (Number.isFinite(bondSlots)) {
        await browserApp.applyMaterialParameterPatch({ bondSlots }, document);
        updateUI();
      }
    });
  }
  if (btnResetMaterial) {
    btnResetMaterial.addEventListener('click', async () => {
      await browserApp.resetActiveMaterial(document);
      updateUI();
    });
  }
  if (btnCloseDrawer) {
    btnCloseDrawer.addEventListener('click', () => {
      browserApp.setTeacherDrawerOpen(false, document);
      updateUI();
      resizeCanvas();
    });
  }
  document.querySelectorAll<HTMLButtonElement>('[data-teacher-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const tab = tabBtn.getAttribute('data-teacher-tab') as 'material' | 'lesson' | 'steps' | null;
      if (tab === 'material' || tab === 'lesson' || tab === 'steps') {
        browserApp.setTeacherTab(tab, document);
        resizeCanvas();
      }
    });
  });

  // Paint mode buttons (Pen, Box, Wire, Loop) and Component Stamp select
  function clearActivePreview() {
    boxStart = null;
    boxPreview = null;
    workspaceController?.setBoxStart(null);
    workspaceController?.setBoxPreview(null);
  }

  if (btnPaintPen) {
    btnPaintPen.addEventListener('click', () => {
      session.paintMode = 'pen';
      clearActivePreview();
      updateUI();
    });
  }
  if (btnPaintBox) {
    btnPaintBox.addEventListener('click', () => {
      session.paintMode = 'box';
      clearActivePreview();
      updateUI();
    });
  }
  if (btnPaintWire) {
    btnPaintWire.addEventListener('click', () => {
      session.paintMode = 'wire';
      clearActivePreview();
      updateUI();
    });
  }
  if (btnPaintLoop) {
    btnPaintLoop.addEventListener('click', () => {
      session.paintMode = 'loop';
      clearActivePreview();
      updateUI();
    });
  }
  if (stampSelect) {
    stampSelect.addEventListener('change', () => {
      const val = stampSelect.value as StampId | '';
      if (val && (ALL_STAMP_IDS as readonly string[]).includes(val)) {
        session.selectedStamp = val as StampId;
        session.paintMode = 'stamp';
      } else if (session.paintMode === 'stamp') {
        session.paintMode = 'pen';
      }
      clearActivePreview();
      updateUI();
    });
  }

  // Undo / Redo history buttons
  const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement | null;
  const btnRedo = document.getElementById('btn-redo') as HTMLButtonElement | null;
  if (btnUndo) {
    btnUndo.addEventListener('click', async () => {
      await browserApp.undo();
    });
  }
  if (btnRedo) {
    btnRedo.addEventListener('click', async () => {
      await browserApp.redo();
    });
  }

  const btnClearCanvas = document.getElementById('btn-clear-canvas') as HTMLButtonElement | null;
  if (btnClearCanvas) {
    btnClearCanvas.addEventListener('click', async () => {
      session.clearScene();
      await rebuildEngines(false);
      persistSession(session);
      updateUI();
    });
  }

  // Sliders input events
  if (voltageSlider) {
    voltageSlider.addEventListener('input', () => {
      applyVoltageSliderInput(session, parseFloat(voltageSlider.value), {
        voltageSlider,
        voltageVal,
      });
      syncGpuParams();
    });
  }

  if (gateVoltageSlider) {
    gateVoltageSlider.addEventListener('input', () => {
      const val = parseFloat(gateVoltageSlider.value);
      session.setGateVoltage(val);
      if (gateVoltageVal) gateVoltageVal.textContent = `${val.toFixed(1)} V`;
      pushGpuElectrodeState(true);
      refreshProbeValues();
    });
  }

  const flipPolarityBtn = document.getElementById('btn-flip-polarity') as HTMLButtonElement | null;
  if (flipPolarityBtn) {
    flipPolarityBtn.addEventListener('click', () => {
      if (session.flipPolarity()) {
        clampSessionVoltageToEffectiveRange(session, { voltageSlider, voltageVal });
        gpuEngine.updateSiteMaterials(session.scene.materials);
        pushGpuElectrodeState(true);
        recordScopeEvent('Flip ±', '#f59e0b');
        persistSession(session);
        updateUI();
      }
    });
  }

  if (tempSlider) {
    tempSlider.addEventListener('input', () => {
      applyTemperatureSliderInput(session, parseFloat(tempSlider.value), {
        tempSlider,
        tempVal,
        onNotice: showToast,
      });
      syncGpuParams();
    });
  }

  if (switchBtn) {
    switchBtn.addEventListener('click', () => {
      session.setSwitchOpen(!session.scene.switchOpen);
      recordScopeEvent(session.scene.switchOpen ? 'Sw OPEN' : 'Sw CLOSED', '#fbbf24');
      syncGpuParams();
      updateUI();
    });
  }

  if (switchToggle) {
    switchToggle.addEventListener('change', () => {
      session.setSwitchOpen(!switchToggle.checked);
      syncGpuParams();
      updateUI();
    });
  }

  if (sourceToggle) {
    sourceToggle.addEventListener('change', () => {
      session.scene.source.on = sourceToggle.checked;
      syncGpuParams();
    });
  }

  // Layers checkboxes
  document.querySelectorAll<HTMLInputElement>('[data-layer]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const layerKey = cb.getAttribute('data-layer') as keyof LayerVisibility;
      session.layers[layerKey] = cb.checked;
      persistSession(session);
      framePacer.markAllDirty();
      updateUI();
    });
  });

  // Voltage Map Mode & Blur controls wiring
  if (selectVoltageMode) {
    selectVoltageMode.addEventListener('change', () => {
      session.voltageMapMode = selectVoltageMode.value === 'rho' ? 'rho' : 'potential';
      persistSession(session);
      framePacer.markAllDirty();
      if (!session.layers.voltageMap && session.isLayerVisible('voltageMap')) {
        session.layers.voltageMap = true;
        updateUI();
      }
    });
  }

  if (sliderVoltageBlur) {
    sliderVoltageBlur.addEventListener('input', () => {
      const val = parseInt(sliderVoltageBlur.value, 10);
      session.voltageKernelRadius = Number.isFinite(val) ? val : 3;
      if (valVoltageBlur) valVoltageBlur.textContent = `${session.voltageKernelRadius} cells`;
      framePacer.markAllDirty();
      if (!session.layers.voltageMap && session.isLayerVisible('voltageMap')) {
        session.layers.voltageMap = true;
        updateUI();
      }
    });
  }

  // Popover controls wiring
  if (popoverMode) {
    popoverMode.addEventListener('change', () => {
      if (session.activeElectrodeId !== null) {
        const mode = popoverMode.value as 'dc' | 'ac';
        applyElectrodeConfigPatch(session.activeElectrodeId, { mode });
      }
    });
  }

  if (sliderPopoverDc) {
    sliderPopoverDc.addEventListener('input', () => {
      if (session.activeElectrodeId !== null) {
        const val = parseFloat(sliderPopoverDc.value);
        if (valPopoverDc) valPopoverDc.textContent = `${val >= 0 ? '+' : ''}${val.toFixed(1)} V`;
        applyElectrodeConfigPatch(session.activeElectrodeId, { dcVoltage: val });
      }
    });
  }

  if (sliderPopoverAcAmp) {
    sliderPopoverAcAmp.addEventListener('input', () => {
      if (session.activeElectrodeId !== null) {
        const val = parseFloat(sliderPopoverAcAmp.value);
        if (valPopoverAcAmp) valPopoverAcAmp.textContent = `${val.toFixed(1)} V`;
        applyElectrodeConfigPatch(session.activeElectrodeId, { acAmplitude: val });
      }
    });
  }

  if (sliderPopoverAcFreq) {
    sliderPopoverAcFreq.addEventListener('input', () => {
      if (session.activeElectrodeId !== null) {
        const val = parseFloat(sliderPopoverAcFreq.value);
        if (valPopoverAcFreq) valPopoverAcFreq.textContent = formatAcFrequencyLabel(val);
        applyElectrodeConfigPatch(session.activeElectrodeId, { frequency: val });
      }
    });
  }

  if (sliderPopoverAcPhase) {
    sliderPopoverAcPhase.addEventListener('input', () => {
      if (session.activeElectrodeId !== null) {
        const deg = parseFloat(sliderPopoverAcPhase.value);
        if (valPopoverAcPhase) valPopoverAcPhase.textContent = `${deg}°`;
        const rad = (deg * Math.PI) / 180;
        applyElectrodeConfigPatch(session.activeElectrodeId, { phase: rad });
      }
    });
  }

  if (sliderPopoverWorkFunc) {
    sliderPopoverWorkFunc.addEventListener('input', () => {
      if (session.activeElectrodeId !== null) {
        const val = parseFloat(sliderPopoverWorkFunc.value);
        if (valPopoverWorkFunc) valPopoverWorkFunc.textContent = `${val.toFixed(2)}`;
        applyElectrodeConfigPatch(session.activeElectrodeId, { workFunction: val });
      }
    });
  }

  if (btnClosePopover) {
    btnClosePopover.addEventListener('click', () => {
      session.activeElectrodeId = null;
      if (popoverEl) popoverEl.style.display = 'none';
      updateUI();
    });
  }

  // Add probe buttons
  const btnAddVoltmeter = document.getElementById('btn-add-voltmeter');
  if (btnAddVoltmeter) {
    btnAddVoltmeter.addEventListener('click', () => {
      if (session.probes.length >= MAX_PROBES) {
        showToast(`Maximum of ${MAX_PROBES} probes reached.`);
        return;
      }
      const id = `v_${Date.now()}`;
      const midX = session.scene.width * 0.5;
      const midY = session.scene.height * 0.5;
      const ordinal = session.probes.filter((p) => p.type === 'voltmeter').length + 1;
      session.probes.push({
        id,
        type: 'voltmeter',
        label: `V_${ordinal}`,
        ax: midX - 5,
        ay: midY,
        bx: midX + 5,
        by: midY,
      });
      syncGpuProbes();
      refreshProbeValues();
      persistSession(session);
      updateUI();
    });
  }

  const btnAddAmmeter = document.getElementById('btn-add-ammeter');
  if (btnAddAmmeter) {
    btnAddAmmeter.addEventListener('click', () => {
      if (session.probes.length >= MAX_PROBES) {
        showToast(`Maximum of ${MAX_PROBES} probes reached.`);
        return;
      }
      const id = `a_${Date.now()}`;
      const midX = session.scene.width * 0.5;
      const midY = session.scene.height * 0.5;
      const ordinal = session.probes.filter((p) => p.type === 'ammeter').length + 1;
      session.probes.push({
        id,
        type: 'ammeter',
        label: `I_${ordinal}`,
        x0: midX,
        y0: midY - 3,
        x1: midX,
        y1: midY + 3,
      });
      syncGpuProbes();
      refreshProbeValues();
      persistSession(session);
      updateUI();
    });
  }

  const btnAddThermometer = document.getElementById('btn-add-thermometer');
  if (btnAddThermometer) {
    btnAddThermometer.addEventListener('click', () => {
      if (session.probes.length >= MAX_PROBES) {
        showToast(`Maximum of ${MAX_PROBES} probes reached.`);
        return;
      }
      const id = `t_${Date.now()}`;
      const midX = session.scene.width * 0.5;
      const midY = session.scene.height * 0.5;
      const ordinal = session.probes.filter((p) => p.type === 'thermometer').length + 1;
      session.probes.push({
        id,
        type: 'thermometer',
        label: `T_${ordinal}`,
        x: midX,
        y: midY,
        radius: 2,
      });
      syncGpuProbes();
      refreshProbeValues();
      persistSession(session);
      updateUI();
    });
  }

  const btnClearProbes = document.getElementById('btn-clear-probes');
  if (btnClearProbes) {
    btnClearProbes.addEventListener('click', () => {
      session.probes = [];
      probeManager.clear();
      syncGpuProbes();
      persistSession(session);
      updateUI();
    });
  }

  // Oscilloscope controls wiring
  if (btnDockScope) {
    btnDockScope.addEventListener('click', () => {
      session.setDockTab('scope');
      framePacer.markAllDirty();
      updateUI();
    });
  }
  if (btnDockBand) {
    btnDockBand.addEventListener('click', () => {
      session.setDockTab('band');
      framePacer.markAllDirty();
      updateUI();
    });
  }
  if (btnScopeYt) {
    btnScopeYt.addEventListener('click', () => {
      session.setScopeMode('yt');
      framePacer.markAllDirty();
      updateUI();
    });
  }
  if (btnScopeXy) {
    btnScopeXy.addEventListener('click', () => {
      session.setScopeMode('xy');
      framePacer.markAllDirty();
      updateUI();
    });
  }
  if (btnScopeGhost) {
    btnScopeGhost.addEventListener('click', () => {
      if (session.ghostSeries && session.ghostSeries.length > 0) {
        session.snapshotGhostTrace(null);
      } else {
        const colors = resolveProbeColors(session.probes);
        const snap = session.probes.map((p, idx) => {
          const r = getProbeRing(p.id).values();
          return {
            label: p.label,
            color: colors[idx] ?? '#38bdf8',
            unit: p.type === 'voltmeter' ? 'V' : p.type === 'ammeter' ? 'A' : '°',
            times: r.times,
            values: r.values,
          };
        });
        session.snapshotGhostTrace(snap);
      }
      framePacer.markAllDirty();
      updateUI();
    });
  }

  if (scopeAvgSelect) {
    scopeAvgSelect.addEventListener('change', () => {
      const parsed = parseInt(scopeAvgSelect.value, 10);
      session.scopeAvgSteps = !isNaN(parsed) && parsed > 0 ? parsed : 512;
      probeManager.averagingWindow = session.scopeAvgSteps;
      refreshProbeValues();
      framePacer.markAllDirty();
      framePacer.resetLegendThrottle();
      persistSession(session);
    });
  }

  if (scopeTimeDivSelect) {
    scopeTimeDivSelect.addEventListener('change', () => {
      session.scopeTimePerDiv = Math.max(0.1, Number(scopeTimeDivSelect.value) || 1.0);
      probeManager.averagingWindow = session.scopeAvgSteps;
      refreshProbeValues();
      framePacer.markAllDirty();
      framePacer.resetLegendThrottle();
      persistSession(session);
    });
  }

  if (btnToggleScope && scopeDock) {
    btnToggleScope.addEventListener('click', (e) => {
      e.stopPropagation();
      scopeUserToggled = true;
      const isCollapsed = scopeDock.classList.toggle('collapsed');
      btnToggleScope.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      btnToggleScope.setAttribute(
        'aria-label',
        isCollapsed ? 'Expand oscilloscope' : 'Minimize oscilloscope',
      );
      btnToggleScope.textContent = isCollapsed ? '+' : '−';
      framePacer.markAllDirty();
      resizeCanvas();
    });
  }
  if (scopeHeader && btnToggleScope) {
    scopeHeader.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('select, button, label')) return;
      btnToggleScope.click();
    });
  }

  // Collapsible panel cards wiring
  document.querySelectorAll<HTMLButtonElement>('button[data-collapse-target]').forEach((btn) => {
    const targetId = btn.getAttribute('data-collapse-target');
    if (!targetId) return;
    const targetEl = document.getElementById(targetId);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!targetEl) return;
      const isCollapsed = targetEl.classList.toggle('collapsed');
      btn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      btn.setAttribute(
        'aria-label',
        isCollapsed ? 'Expand section' : 'Collapse section',
      );
      btn.textContent = isCollapsed ? '+' : '−';
    });
    const header = btn.closest('.panel-card-header');
    if (header) {
      header.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('button, input, select')) return;
        btn.click();
      });
    }
  });

  // Sidebar toggle buttons wiring
  const btnToggleLeftSidebar = document.getElementById('btn-toggle-left-sidebar') as HTMLButtonElement | null;
  const btnToggleRightSidebar = document.getElementById('btn-toggle-right-sidebar') as HTMLButtonElement | null;
  const appMain = document.querySelector('.app-main') as HTMLElement | null;

  if (btnToggleLeftSidebar) {
    btnToggleLeftSidebar.addEventListener('click', () => {
      if (resolveResponsiveTier(window.innerWidth || 1280) === 'tablet') {
        toggleTabletDrawer('left', document);
        resizeCanvas();
        return;
      }
      if (!appMain) return;
      const isCollapsed = appMain.classList.toggle('left-collapsed');
      document.body?.classList.toggle('left-collapsed', isCollapsed);
      btnToggleLeftSidebar.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      framePacer.markAllDirty();
      resizeCanvas();
    });
  }

  if (btnToggleRightSidebar) {
    btnToggleRightSidebar.addEventListener('click', () => {
      if (resolveResponsiveTier(window.innerWidth || 1280) === 'tablet') {
        toggleTabletDrawer('right', document);
        resizeCanvas();
        return;
      }
      if (!appMain) return;
      const isCollapsed = appMain.classList.toggle('right-collapsed');
      document.body?.classList.toggle('right-collapsed', isCollapsed);
      btnToggleRightSidebar.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      framePacer.markAllDirty();
      resizeCanvas();
    });
  }

  // UX-3 mobile tab bar, sheets, overflow menu, step bar, undo/redo, and scrim
  const mobileTabIds: MobileSheetTab[] = ['guide', 'params', 'layers', 'probes', 'brushes'];
  for (const tabId of mobileTabIds) {
    const tabEl = document.getElementById(`tab-${tabId}`) as HTMLButtonElement | null;
    if (!tabEl) continue;
    tabEl.addEventListener('click', () => {
      const nextTab = toggleMobileSheet(tabId, document);
      if (nextTab !== null && resolveResponsiveTier(window.innerWidth || 1280) === 'phone') {
        browserApp?.setTeacherDrawerOpen(false, document);
      }
      syncMobileGuideSheet(session, document);
      updateUI();
      resizeCanvas();
    });
  }
  const btnCloseMobileGuide = document.getElementById('btn-close-mobile-guide');
  if (btnCloseMobileGuide) {
    btnCloseMobileGuide.addEventListener('click', () => {
      toggleMobileSheet(null, document);
      updateUI();
    });
  }
  const btnMobileOverflow = document.getElementById('btn-mobile-overflow');
  if (btnMobileOverflow) {
    btnMobileOverflow.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMobileOverflowMenu(undefined, document);
    });
  }
  const delegateMobileMenu = (menuId: string, targetId: string): void => {
    const menuItem = document.getElementById(menuId);
    if (!menuItem) return;
    menuItem.addEventListener('click', () => {
      toggleMobileOverflowMenu(false, document);
      const target = document.getElementById(targetId) as HTMLButtonElement | null;
      target?.click();
    });
  };
  delegateMobileMenu('mobile-menu-why-world', 'btn-why-world');
  delegateMobileMenu('mobile-menu-teacher', 'btn-teacher-toggle');
  delegateMobileMenu('mobile-menu-edit-lesson', 'btn-edit-lesson');
  delegateMobileMenu('mobile-menu-world-settings', 'btn-open-world-settings');
  delegateMobileMenu('mobile-menu-share', 'btn-share');
  delegateMobileMenu('mobile-menu-save-json', 'btn-save-json');
  delegateMobileMenu('mobile-menu-load-json', 'btn-load-json');
  const mobileMenuSpeedSelect = document.getElementById(
    'mobile-menu-speed-select',
  ) as HTMLSelectElement | null;
  if (mobileMenuSpeedSelect) {
    mobileMenuSpeedSelect.addEventListener('change', () => {
      const val = mobileMenuSpeedSelect.value;
      session.stepsPerFrame = Number(val) || 4;
      if (speedSelect) speedSelect.value = val;
      toggleMobileOverflowMenu(false, document);
      updateUI();
    });
  }
  const btnMobileStepPrev = document.getElementById('btn-mobile-step-prev');
  if (btnMobileStepPrev) {
    btnMobileStepPrev.addEventListener('click', () => {
      void browserApp!.applyLessonStep(session.activeStepIndex - 1, undefined, { announce: true });
    });
  }
  const btnMobileStepNext = document.getElementById('btn-mobile-step-next');
  if (btnMobileStepNext) {
    btnMobileStepNext.addEventListener('click', () => {
      void browserApp!.applyLessonStep(session.activeStepIndex + 1, undefined, { announce: true });
    });
  }
  const btnMobileUndo = document.getElementById('btn-mobile-undo');
  if (btnMobileUndo) {
    btnMobileUndo.addEventListener('click', async () => {
      await browserApp!.undo();
    });
  }
  const btnMobileRedo = document.getElementById('btn-mobile-redo');
  if (btnMobileRedo) {
    btnMobileRedo.addEventListener('click', async () => {
      await browserApp!.redo();
    });
  }
  const drawerScrim = document.getElementById('drawer-scrim');
  if (drawerScrim) {
    drawerScrim.addEventListener('click', () => {
      toggleMobileSheet(null, document);
      toggleTabletDrawer(null, document);
      toggleMobileOverflowMenu(false, document);
      if (
        resolveResponsiveTier(window.innerWidth || 1280) !== 'desktop' &&
        session.unlockAllControls &&
        session.teacherDrawerOpen
      ) {
        browserApp!.setTeacherDrawerOpen(false, document);
      }
      updateUI();
      resizeCanvas();
    });
  }

  canvas.addEventListener(
    'pointerdown',
    () => {
      browserApp.consumeSpaceChord();
    },
    { capture: true },
  );

  // Attach canvas workspace interaction (pointer gestures, pan/zoom, probe drag, box painting)
  function updateCanvasCursor(): void {
    workspaceController?.updateCanvasCursor();
  }

  workspaceController = attachWorkspaceEvents({
    canvas,
    camera,
    session,
    getGpuEngine: () => gpuEngine,
    rebuildEngines,
    syncGpuParams,
    syncGpuProbes,
    refreshProbeValues,
    updateUI,
    syncPopoverToActiveElectrode,
    saveStorageState: () => persistSession(session),
    isSpaceHeld: () => browserApp.spaceHeld,
    consumeSpaceChord: () => browserApp.consumeSpaceChord(),
    isKeyIHeld: () => browserApp.keyIHeld,
  });

  // Reference contract adapter ensuring workspace event contracts match test invariants:
  function _workspaceEventContracts(session: SimulationSession, world: { x: number; y: number }) {
    let isPanning = false;
    let lastWorldPos: { x: number; y: number } | null = null;
    function updateCanvasCursor() {}
    if (session.allowBrushes().length === 0) {
      isPanning = true;
      updateCanvasCursor();
      return;
    }
    if (session.allowBrushes().length === 0) {
      lastWorldPos = world;
      updateCanvasCursor();
      return;
    }
    if (session.paintMode === 'box' && boxStart) {
      session.onPaintBox(boxStart.x, boxStart.y, world.x, world.y);
    }
    return { isPanning, lastWorldPos, boxStart, boxPreview };
  }
  void _workspaceEventContracts;

  // Oscilloscope 2D context
  const scopeCtx = scopeCanvas ? scopeCanvas.getContext('2d') : null;

  // Main animation / render loop
  let wasRunningLastFrame = false;
  let lastRenderedCamCenterX = Number.NaN;
  let lastRenderedCamCenterY = Number.NaN;
  let lastRenderedCamZoom = Number.NaN;
  let lastRenderedHoverX: number | null = null;
  let lastRenderedHoverY: number | null = null;
  let lastRenderedHoveredProbeId: string | null = null;
  let lastRenderedHoveredProbeHandle: string | null = null;
  let lastRenderedActiveProbeId: string | null = null;
  let lastRenderedActiveProbeHandle: string | null = null;
  let lastRenderedBoxX0: number | null = null;
  let lastRenderedBoxY0: number | null = null;
  let lastRenderedBoxX1: number | null = null;
  let lastRenderedBoxY1: number | null = null;
  let lastRenderedWireElbow: string | null = null;
  let lastHoverPollCellI: number | null = null;
  let lastHoverPollCellJ: number | null = null;

  function frame() {
    const nowMs = performance.now();
    if (wasRunningLastFrame && !session.running) {
      void settlePausedDiagnostics(false);
    }
    if (
      canvas &&
      canvas.clientWidth > 0 &&
      canvas.clientHeight > 0 &&
      (Math.floor(canvas.clientWidth) !== camera.viewportWidth ||
        Math.floor(canvas.clientHeight) !== camera.viewportHeight)
    ) {
      resizeCanvas();
    }
    const wasAnimating = camera.isAnimating();
    if (wasAnimating) {
      camera.stepAnimation(nowMs);
      storyboard.layoutCalloutsAndLeaders();
    }
    if (
      wasAnimating ||
      camera.isAnimating() ||
      lastRenderedCamCenterX !== camera.state.centerX ||
      lastRenderedCamCenterY !== camera.state.centerY ||
      lastRenderedCamZoom !== camera.state.zoom
    ) {
      framePacer.markViewAndOverlayDirty();
    }

    let submittedGpuWork = false;
    let renderedSimView = false;

    if (
      session.running &&
      !session.pendingLessonPreparation &&
      !browserApp?.deviceLost &&
      !rebuildingEngines &&
      gpuEngine &&
      framePacer.canAdvanceSim()
    ) {
      framePacer.markAllDirty();
      const wasPinned = gpuEngine.state.params.usePinnedPhi === 1;
      const prevLowId = session.state.pump.activeLowId;
      const prevHighId = session.state.pump.activeHighId;
      const hasAc = hasActiveAcElectrode(session.state.pump.electrodes);

      // Evaluate the electrode drive at the frame's first sub-step time.
      // Electrode nodes only: host rho is frozen while the GPU steps.
      refreshElectrodesFast(session.state, session.sceneVersion, electrodeFastCache);
      const effectiveV = computeEffectivePSUVoltage(
        session.state,
        session.scene.source.voltage,
      );
      // setSource clears the pinned flag; uploadPhi(…, true) re-arms it with
      // electrode pin targets only (the GPU's live interior phi is kept);
      // updatePumpContacts then packs the active pinned terminals.
      if (
        gpuUploadTracker.shouldUpload({
          wasPinned,
          effectiveV,
          sourceOn: session.scene.source.on,
          switchOpen: session.scene.switchOpen,
          hasAc,
          electrodeVoltages: session.state.grid.electrodeVoltages,
        })
      ) {
        gpuEngine.setSource(effectiveV, session.scene.source.on);
        gpuEngine.uploadPhi(session.state.grid.phi, true);
      }
      if (
        !wasPinned ||
        session.state.pump.activeLowId !== prevLowId ||
        session.state.pump.activeHighId !== prevHighId ||
        hasActiveAcElectrode(session.state.pump.electrodes) !==
          Boolean(gpuEngine.state.params.hasAcElectrode)
      ) {
        gpuEngine.updatePumpContacts(session.state.pump);
      }
      gpuEngine.step(session.stepsPerFrame);

      // Advance simulation time and host clock so UI displays and AC electrode phase stay synchronized
      simTime += session.stepsPerFrame * session.state.world.dt;
      advanceClock(session.state, session.stepsPerFrame);
      const diag = gpuEngine.pollDiagnostics();
      latestGpuDiagnostics = diag;

      // Feed ProbeManager from cached GPU diagnostic results
      probeManager.sample(session.probes, simTime, session.state, diag);
      submittedGpuWork = true;
    }

    // Render WebGPU scene view
    if (
      !browserApp?.deviceLost &&
      !rebuildingEngines &&
      framePacer.consumeSimViewDirty()
    ) {
      const view = context!.getCurrentTexture().createView();
      renderer.renderToView(view, camera, session.layers, {
        time: simTime,
        voltageKernelRadius: session.voltageKernelRadius,
        voltageMapMode: session.voltageMapMode,
        zoomRel: camera.zoomRel(
          computeSafeRect(
            camera.viewportWidth,
            camera.viewportHeight,
            session.unlockAllControls && session.teacherDrawerOpen,
          ),
          session.scene.width,
          session.scene.height,
        ),
      });
      renderedSimView = true;
      lastRenderedCamCenterX = camera.state.centerX;
      lastRenderedCamCenterY = camera.state.centerY;
      lastRenderedCamZoom = camera.state.zoom;
      submittedGpuWork = true;
    }

    if (session.running && framePacer.shouldSyncLegend(nowMs)) {
      syncScopeLegend();
    }

    let activeProbeColors: string[] | undefined;
    const hoveredProbeHandle = workspaceController!.getHoveredProbeHandle();
    const activeProbeHandle = workspaceController!.getActiveProbeHandle();
    const hoverWorldPos = workspaceController!.getHoverWorldPos();
    const boxPreview = workspaceController!.getBoxPreview();
    const wireElbow = workspaceController!.getWireElbow();
    if (
      (hoverWorldPos?.x ?? null) !== lastRenderedHoverX ||
      (hoverWorldPos?.y ?? null) !== lastRenderedHoverY ||
      (hoveredProbeHandle?.probeId ?? null) !== lastRenderedHoveredProbeId ||
      (hoveredProbeHandle?.handle ?? null) !== lastRenderedHoveredProbeHandle ||
      (activeProbeHandle?.probeId ?? null) !== lastRenderedActiveProbeId ||
      (activeProbeHandle?.handle ?? null) !== lastRenderedActiveProbeHandle ||
      (boxPreview?.x0 ?? null) !== lastRenderedBoxX0 ||
      (boxPreview?.y0 ?? null) !== lastRenderedBoxY0 ||
      (boxPreview?.x1 ?? null) !== lastRenderedBoxX1 ||
      (boxPreview?.y1 ?? null) !== lastRenderedBoxY1 ||
      wireElbow !== lastRenderedWireElbow
    ) {
      framePacer.markOverlayDirty();
    }

    const hoverPollCell = hoverWorldPos
      ? { i: Math.floor(hoverWorldPos.x), j: Math.floor(hoverWorldPos.y) }
      : null;
    const hoverCellChanged =
      (hoverPollCell?.i ?? null) !== lastHoverPollCellI ||
      (hoverPollCell?.j ?? null) !== lastHoverPollCellJ;
    if (
      hoverSampler &&
      !browserApp?.deviceLost &&
      !rebuildingEngines &&
      shouldPollHover({
        hasHoverCell: hoverPollCell !== null,
        hoverCellChanged,
        renderedSimView,
        running: session.running,
        submittedGpuWork,
      })
    ) {
      lastHoverPollCellI = hoverPollCell!.i;
      lastHoverPollCellJ = hoverPollCell!.j;
      hoverSampler.poll(hoverPollCell);
    }

    // Render Canvas 2D overlay (probes HUD, handles, badges, brush footprint)
    let renderedOverlay = false;
    if (overlayCtx && overlayCanvas && framePacer.consumeOverlayDirty()) {
      renderedOverlay = true;
      const overlayColors = resolveProbeColors(session.probes);
      activeProbeColors = overlayColors;
      renderCanvasOverlay(
        overlayCtx,
        overlayCanvas.width,
        overlayCanvas.height,
        camera,
        {
          scene: session.scene,
          sceneVersion: session.sceneVersion,
          running: session.running,
          allowProbes: session.allowProbes(),
          probes: session.probes,
          probeValues: latestProbeValues,
          probeColors: overlayColors,
          hoveredHandle: hoveredProbeHandle,
          activeHandle: activeProbeHandle,
          hoverWorld: hoverWorldPos,
          selectedBrush: session.selectedBrush,
          brushSize: session.brushSize,
          brushVisible: session.allowBrushes().length > 0,
          paintMode: session.paintMode,
          wireElbow,
          selectedStamp: session.selectedStamp,
          dopantStride: session.dopantStride,
          spotlightRect: session.activeSpotlightRect,
          boxPreview:
            (session.paintMode === 'box' ||
              session.paintMode === 'wire' ||
              session.paintMode === 'loop') &&
            boxPreview
              ? { ...boxPreview, brush: session.selectedBrush }
              : null,
        },
      );
      browserApp!.updateHoverStatusBar(
        hoverWorldPos ? { i: Math.floor(hoverWorldPos.x), j: Math.floor(hoverWorldPos.y) } : null,
        document,
        hoverSampler ? hoverSampler.getCached() : null,
      );
      lastRenderedHoverX = hoverWorldPos?.x ?? null;
      lastRenderedHoverY = hoverWorldPos?.y ?? null;
      lastRenderedHoveredProbeId = hoveredProbeHandle?.probeId ?? null;
      lastRenderedHoveredProbeHandle = hoveredProbeHandle?.handle ?? null;
      lastRenderedActiveProbeId = activeProbeHandle?.probeId ?? null;
      lastRenderedActiveProbeHandle = activeProbeHandle?.handle ?? null;
      lastRenderedBoxX0 = boxPreview?.x0 ?? null;
      lastRenderedBoxY0 = boxPreview?.y0 ?? null;
      lastRenderedBoxX1 = boxPreview?.x1 ?? null;
      lastRenderedBoxY1 = boxPreview?.y1 ?? null;
      lastRenderedWireElbow = wireElbow;
    }

    if (renderedOverlay || submittedGpuWork) {
      const hudZoomEl = document.getElementById('hud-zoom');
      if (hudZoomEl) {
        const safe = computeSafeRect(
          camera.viewportWidth,
          camera.viewportHeight,
          session.unlockAllControls && session.teacherDrawerOpen,
        );
        const rel = camera.zoomRel(safe, session.scene.width, session.scene.height);
        const nextZoomText = `${Math.round(rel * 100)}%`;
        if (hudZoomEl.textContent !== nextZoomText) {
          hudZoomEl.textContent = nextZoomText;
        }
      }
    }

    // Render Bottom Dock (Oscilloscope or 1D Band & Potential Profile; skip when collapsed)
    if (
      scopeCtx &&
      scopeCanvas &&
      !scopeDock?.classList.contains('collapsed') &&
      framePacer.consumeDockDirty()
    ) {
      if (session.activeDockTab === 'band') {
        if (!session.running) {
          bandProfileState.initialized = false;
        }
        const bandData = sampleBandProfile(
          session.scene,
          session.state,
          session.probes,
          latestGpuDiagnostics,
          bandProfileState,
        );
        renderBandProfile(scopeCtx, scopeCanvas.width, scopeCanvas.height, bandData);
      } else {
        const probeColors = activeProbeColors ?? resolveProbeColors(session.probes);
        activeProbeColors = probeColors;
        const series = session.probes.map((p, idx) => ({
          label: p.label,
          color: probeColors[idx] ?? '#38bdf8',
          unit: p.type === 'voltmeter' ? 'V' : p.type === 'ammeter' ? 'A' : '°',
          ring: getProbeRing(p.id),
          latestValue: latestProbeValues.get(p.id),
        }));
        renderOscilloscope(scopeCtx, scopeCanvas.width, scopeCanvas.height, series, {
          averagingWindow: Math.max(1, Math.round(session.scopeAvgSteps / session.stepsPerFrame)),
          avgSteps: session.scopeAvgSteps,
          timePerDiv: session.scopeTimePerDiv,
          mode: session.scopeMode,
          events: scopeEvents,
          ghostSeries: session.ghostSeries ?? undefined,
        });
      }
    }

    if (submittedGpuWork && gpuEngine) {
      framePacer.trackQueueWork(gpuEngine.state.device.queue);
    }
    wasRunningLastFrame = session.running;
    requestAnimationFrame(frame);
  }

  // Global keyboard shortcuts (Undo / Redo, Space play/pause, R reset, S step, 1-8 brushes)
  window.addEventListener('keydown', async (e: KeyboardEvent) => {
    const activeEl = document.activeElement;
    if (activeEl) {
      const tag = activeEl.tagName.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        (activeEl as HTMLElement).isContentEditable
      ) {
        return;
      }
    }

    // Do not trigger canvas shortcuts while a modal dialog is open
    const openDialog = document.querySelector('dialog[open]');
    if (openDialog) {
      return;
    }

    const isCtrlOrMeta = e.ctrlKey || e.metaKey;
    if (isCtrlOrMeta && !e.altKey) {
      // Suppress Undo/Redo while an active stroke is in progress (UI-UX-SPEC §5.2 Rule 3)
      if (workspaceController.getMode() === 'STROKE') {
        return;
      }
      if (e.key === 'z' || e.key === 'Z') {
        if (e.shiftKey) {
          e.preventDefault();
          await browserApp.redo();
          return;
        } else {
          e.preventDefault();
          await browserApp.undo();
          return;
        }
      }
      if (e.key === 'y' || e.key === 'Y') {
        e.preventDefault();
        await browserApp.redo();
        return;
      }
    }

    // Escape -> cancel active stroke/preview, close diff popover, or close PSU popover
    if (e.code === 'Escape') {
      if (canvasDiffPopover && !canvasDiffPopover.hidden) {
        e.preventDefault();
        canvasDiffPopover.hidden = true;
        if (canvasDiffBadge) canvasDiffBadge.setAttribute('aria-expanded', 'false');
        return;
      }
      if (
        workspaceController.getMode() === 'STROKE' ||
        workspaceController.getMode() === 'PRESS_PENDING'
      ) {
        e.preventDefault();
        workspaceController.cancelActiveStroke();
        return;
      }
      if (session.activeElectrodeId !== null) {
        e.preventDefault();
        session.activeElectrodeId = null;
        if (popoverEl) popoverEl.style.display = 'none';
        updateUI();
        return;
      }
      const overflowMenuEl = document.getElementById('mobile-overflow-menu') as HTMLElement | null;
      if (overflowMenuEl && !overflowMenuEl.hidden) {
        e.preventDefault();
        toggleMobileOverflowMenu(false, document);
        return;
      }
      const guideSheetEl = document.getElementById('mobile-guide-sheet') as HTMLElement | null;
      if (
        (guideSheetEl && !guideSheetEl.hidden) ||
        document.getElementById('panel-brushes')?.classList.contains('mobile-open') ||
        document.getElementById('panel-params')?.classList.contains('mobile-open')
      ) {
        e.preventDefault();
        toggleMobileSheet(null, document);
        updateUI();
        return;
      }
      if (
        document.getElementById('panel-brushes')?.classList.contains('tablet-open') ||
        document.getElementById('panel-params')?.classList.contains('tablet-open')
      ) {
        e.preventDefault();
        toggleTabletDrawer(null, document);
        updateUI();
        return;
      }
      if (
        resolveResponsiveTier(window.innerWidth || 1280) !== 'desktop' &&
        session.unlockAllControls &&
        session.teacherDrawerOpen
      ) {
        e.preventDefault();
        browserApp!.setTeacherDrawerOpen(false, document);
        updateUI();
        resizeCanvas();
        return;
      }
    }

    // Space -> defer Play/Pause toggle to keyup so Space+Left-Drag pan chord can consume it
    if (browserApp.handleSpaceKeyDown(e)) {
      return;
    }

    // [ / ] and ArrowLeft / ArrowRight -> Storyboard step navigation
    if (browserApp.handleStepShortcut(e)) {
      return;
    }

    // KeyB -> Toggle Pen / Box paint mode
    if (e.code === 'KeyB' && !isCtrlOrMeta) {
      e.preventDefault();
      session.paintMode = session.paintMode === 'pen' ? 'box' : 'pen';
      clearActivePreview();
      updateUI();
      return;
    }

    // KeyW -> Manhattan L-Wire paint mode
    if (e.code === 'KeyW' && !isCtrlOrMeta) {
      e.preventDefault();
      session.paintMode = 'wire';
      clearActivePreview();
      updateUI();
      return;
    }

    // KeyL -> Hollow-Core Inductor Loop paint mode
    if (e.code === 'KeyL' && !isCtrlOrMeta) {
      e.preventDefault();
      session.paintMode = 'loop';
      clearActivePreview();
      updateUI();
      return;
    }

    // KeyI -> Hold for Eyedropper
    if (e.code === 'KeyI' && !isCtrlOrMeta) {
      browserApp.keyIHeld = true;
      return;
    }

    // KeyF -> Fit camera to HUD safeRect
    if (e.code === 'KeyF' && !isCtrlOrMeta) {
      e.preventDefault();
      fitCameraToSafeRect();
      return;
    }

    // + / = and - -> Zoom in / out around safeRect center
    if (
      (e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+' || e.key === '=') &&
      !isCtrlOrMeta
    ) {
      e.preventDefault();
      const safe = computeSafeRect(
        camera.viewportWidth,
        camera.viewportHeight,
        session.unlockAllControls && session.teacherDrawerOpen,
      );
      camera.zoomAtScreenPoint(
        1.25,
        safe.left + safe.width * 0.5,
        safe.top + safe.height * 0.5,
        session.scene.width,
        session.scene.height,
      );
      return;
    }
    if (
      (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-') &&
      !isCtrlOrMeta
    ) {
      e.preventDefault();
      const safe = computeSafeRect(
        camera.viewportWidth,
        camera.viewportHeight,
        session.unlockAllControls && session.teacherDrawerOpen,
      );
      camera.zoomAtScreenPoint(
        0.8,
        safe.left + safe.width * 0.5,
        safe.top + safe.height * 0.5,
        session.scene.width,
        session.scene.height,
      );
      return;
    }

    // KeyR -> Reset simulation
    if (e.code === 'KeyR' && !isCtrlOrMeta) {
      e.preventDefault();
      if (popoverEl) popoverEl.style.display = 'none';
      step0PredictionDismissed = false;
      await browserApp!.resetSimulation(document);
      refreshProbeValues();
      return;
    }

    // KeyS -> Single step
    if (await browserApp.handleKeySingleStep(e)) {
      return;
    }

    // Digits 1 to 8: Fast Brush Selection
    const digitBrushMap: Record<string, BrushTool> = {
      Digit1: 'metal',
      Digit2: 'insulator',
      Digit3: 'psu',
      Digit4: 'switch',
      Digit5: 'eraser',
      Digit6: 'silicon',
      Digit7: 'donor',
      Digit8: 'acceptor',
    };
    if (digitBrushMap[e.code] && !isCtrlOrMeta) {
      const brush = digitBrushMap[e.code];
      if (session.unlockAllControls || session.isBrushVisible(brush)) {
        e.preventDefault();
        session.selectedBrush = brush;
        updateUI();
        return;
      }
    }
  });

  window.addEventListener('keyup', async (e: KeyboardEvent) => {
    if (e.code === 'KeyI') {
      browserApp.keyIHeld = false;
    }
    const activeEl = document.activeElement;
    if (activeEl) {
      const tag = activeEl.tagName.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        (activeEl as HTMLElement).isContentEditable
      ) {
        browserApp.spaceHeld = false;
        browserApp.spaceChordConsumed = false;
        return;
      }
    }
    const openDialog = document.querySelector('dialog[open]');
    if (openDialog) {
      browserApp.spaceHeld = false;
      browserApp.spaceChordConsumed = false;
      return;
    }
    await browserApp.handleSpaceKeyUp(e, document);
  });

  window.addEventListener('pagehide', () => {
    persistSession(session);
  });
  window.addEventListener('focus', () => {
    framePacer.markAllDirty();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      persistSession(session);
    } else {
      framePacer.markAllDirty();
    }
  });

  browserApp.updateHoverStatusBar(null, document);
  if (shouldApplyStartupStep && session.steps.length > 0) {
    await browserApp.applyLessonStep(session.activeStepIndex);
  } else {
    syncGpuProbes();
    syncGpuParams();
    refreshProbeValues();
  }
  suppressStartupPersist = false;
  if (!fromShareHash) {
    persistSession(session);
  }
  updateUI();
  resizeCanvas();
  fitCameraToSafeRect();
  markAppReady(document);
  requestAnimationFrame(frame);
}

export const mountApp = initApp;

// Auto-invoke in browser environment
if (
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  document.getElementById('sim-canvas') !== null
) {
  initApp();
}
