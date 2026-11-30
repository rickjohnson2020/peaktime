"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";

import { unlockChime } from "@/lib/chime";
import { copy } from "@/lib/copy";
import { formatRemaining, remainingFraction, remainingMinutes } from "@/lib/format";
import { toTimerConfig } from "@/lib/settings";
import { remainingMs } from "@/lib/timer";
import { useFullscreen } from "@/lib/useFullscreen";
import { useMusic } from "@/lib/useMusic";
import { useNow } from "@/lib/useNow";
import { usePhaseAlerts } from "@/lib/usePhaseAlerts";
import { useSettings } from "@/lib/useSettings";
import { useShortcuts } from "@/lib/useShortcuts";
import { useTimer } from "@/lib/useTimer";
import { useWakeLock } from "@/lib/useWakeLock";

import { Background } from "./Background";
import { BpmBadge } from "./BpmBadge";
import { HeaderClock } from "./HeaderClock";
import { PlayerCard } from "./PlayerCard";
import { MusicPanel } from "./Panels/MusicPanel";
import { SettingsPanel } from "./Panels/SettingsPanel";
import { TimerPanel } from "./Panels/TimerPanel";
import { Toolbar, type PanelName } from "./Panels/Toolbar";
import { ProgressRing } from "./ProgressRing";
import { Timer } from "./Timer";
import type { YouTubePlayerHandle } from "./YouTubePlayer";

// タイマー画面全体。状態は useTimer / useSettings に任せ、ここは組み立てと表示だけを行う。

/** 動作中の表示の更新間隔 */
const RENDER_INTERVAL_MS = 250;

const PANEL_IDS: Record<PanelName, string> = {
  timer: "panel-timer",
  music: "panel-music",
  settings: "panel-settings",
};

export function TimerScreen() {
  const [settings, updateSettings] = useSettings();
  // 設定の中身が変わったときだけ新しい config を作る（useTimer はこの参照の変化で状態を合わせる）
  const config = useMemo(() => toTimerConfig(settings), [settings]);
  const { state, transitionCount, lastTransition, toggle, reset, skip } = useTimer(config);
  const now = useNow(RENDER_INTERVAL_MS);
  const fullscreen = useFullscreen();
  const playerRef = useRef<YouTubePlayerHandle>(null);

  // 設定の音量をプレーヤーに反映する（休憩中に音量を下げる処理は Phase 3.3）
  useEffect(() => {
    playerRef.current?.setVolume(settings.volume);
  }, [settings.volume]);

  const music = useMusic({ playerRef, bpm: settings.bpm, genre: settings.genre, volume: settings.volume });

  // Start / Skip のクリック（ユーザー操作）の中で音声を使えるようにしておき、
  // あとで時間切れになったとき（バックグラウンドのタブでも）チャイムを鳴らせるようにする。
  // 音楽の再生も、自動再生の制限があるので、この操作の中で始める
  const toggleWithAudio = useCallback(() => {
    unlockChime();
    if (state.status === "running") music.pause();
    else music.start();
    toggle();
  }, [toggle, state.status, music]);
  const resetWithAudio = useCallback(() => {
    music.pause();
    reset();
  }, [reset, music]);

  // 時間切れで次のフェーズに止まった状態で入ったとき（自動で次へ進まない設定）は、音楽も止める
  const { pause: pauseMusic } = music;
  useEffect(() => {
    if (state.status === "idle") pauseMusic();
  }, [state.status, state.phase, pauseMusic]);
  const skipWithAudio = useCallback(() => {
    unlockChime();
    skip();
  }, [skip]);

  usePhaseAlerts({ transitionCount, lastTransition, timer: state, settings });
  useWakeLock(state.status === "running");
  useShortcuts({
    toggle: toggleWithAudio,
    skip: skipWithAudio,
    reset: resetWithAudio,
    fullscreen: fullscreen.toggle,
  });

  const [openPanel, setOpenPanel] = useState<PanelName | null>(null);
  const togglePanel = useCallback(
    (name: PanelName) => setOpenPanel((current) => (current === name ? null : name)),
    [],
  );

  // Escape でパネルを閉じ、フォーカスをツールバーのボタンに戻す
  useEffect(() => {
    if (openPanel === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpenPanel(null);
      document.querySelector<HTMLElement>(`[data-panel-toggle="${openPanel}"]`)?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [openPanel]);

  // タイマーのまわり（ボタン以外）をクリックしたらパネルを閉じる（プロトタイプと同じ）
  const closePanelOnBackgroundClick = useCallback((e: MouseEvent) => {
    if (!(e.target as HTMLElement).closest("button")) setOpenPanel(null);
  }, []);

  // サーバー描画中（now が null）は、止まっている状態と同じ表示にする
  const left = now === null ? state.remainingMs : remainingMs(state, now);
  const time = formatRemaining(left);
  const phaseLabel = copy.phase[state.phase];

  // タブのタイトルに残り時間を出す
  useEffect(() => {
    document.title = copy.documentTitle(time, phaseLabel);
  }, [time, phaseLabel]);

  const startLabel =
    state.status === "running"
      ? copy.controls.pause
      : state.status === "paused"
        ? copy.controls.resume
        : copy.controls.start;

  return (
    // data-phase で、休憩中はアクセント色がピーチに変わる（globals.css を参照）
    <div data-phase={state.phase} className="app-shell relative h-dvh overflow-hidden">
      <Background />
      <main className="app-main relative grid min-h-full grid-rows-[auto_1fr_auto] px-[max(4vw,16px)]">
        <header className="flex items-baseline justify-between font-light tracking-[0.02em] text-dim">
          <HeaderClock />
          {/* 再生中の曲名（CLAUDE.md: 上部に小さな時計と再生中の曲名）。信頼できないテキストなので文字としてだけ出す */}
          {music.current?.title && (
            <span className="ml-4 max-w-[45vw] truncate text-[13px]">{copy.player.nowPlaying(music.current.title)}</span>
          )}
        </header>

        <section
          className="grid content-center place-items-center gap-2.5"
          onClick={closePanelOnBackgroundClick}
        >
          <h1 className="sr-only">{copy.appName}</h1>
          <ProgressRing fraction={remainingFraction(left, state.durationMs)}>
            <Timer phase={state.phase} remainingMs={left} round={state.round} rounds={config.rounds} />
            <BpmBadge
              bpm={settings.bpm}
              genre={settings.genre}
              panelId={PANEL_IDS.music}
              expanded={openPanel === "music"}
              onClick={() => togglePanel("music")}
            />
          </ProgressRing>

          <div className="mt-2 flex justify-center gap-3">
            <button
              type="button"
              className="control"
              onClick={resetWithAudio}
              title={copy.controls.resetHint}
              aria-label={copy.controls.reset}
            >
              <span aria-hidden="true">{"↺"}</span>
            </button>
            <button type="button" className="control control-primary" onClick={toggleWithAudio}>
              {startLabel}
            </button>
            <button
              type="button"
              className="control"
              onClick={skipWithAudio}
              title={copy.controls.skipHint}
              aria-label={copy.controls.skip}
            >
              {/* U+FE0E: 絵文字ではなく文字として表示させる */}
              <span aria-hidden="true">{"⏭︎"}</span>
            </button>
          </div>

          <PlayerCard
            playerRef={playerRef}
            title={music.current ? (music.current.title ?? music.current.youtube_id) : null}
            status={music.status}
            initialVolume={settings.volume}
            onNext={music.next}
            onNotForMe={music.notForMe}
            onStateChange={music.onPlayerStateChange}
            onError={music.onPlayerError}
          />

          {/* スクリーンリーダー向け: 残り時間は1分に1回だけ、控えめに伝える */}
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {state.status === "running"
              ? `${phaseLabel}. ${copy.remainingAnnouncement(remainingMinutes(left))}`
              : ""}
          </p>
        </section>

        <Toolbar
          open={openPanel}
          panelIds={PANEL_IDS}
          onToggle={togglePanel}
          fullscreen={{
            supported: fullscreen.supported,
            active: fullscreen.isFullscreen,
            toggle: fullscreen.toggle,
          }}
        />
      </main>

      <TimerPanel
        id={PANEL_IDS.timer}
        open={openPanel === "timer"}
        settings={settings}
        update={updateSettings}
      />
      <MusicPanel
        id={PANEL_IDS.music}
        open={openPanel === "music"}
        settings={settings}
        update={updateSettings}
      />
      <SettingsPanel
        id={PANEL_IDS.settings}
        open={openPanel === "settings"}
        settings={settings}
        update={updateSettings}
      />
    </div>
  );
}
