"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";

import type { YouTubePlayerHandle } from "@/components/YouTubePlayer";

import type { Genre } from "./database.types";
import { pickNextTrack, randomStartSeconds, shouldSwitchTrack, tracksUrl } from "./musicQueue";
import type { PublicTrack } from "./trackQuery";
import { HIDDEN_KEY, MAX_HIDDEN, MAX_RECENT, RECENT_KEY } from "./trackLists";
import { createIdListStore } from "./useIdList";

// 音楽の流れ（CLAUDE.md「再生」、TASKS.md 3.2）:
// Start → 今の BPM とジャンルの曲から1本選ぶ → 長さの 0〜40% のどこかから再生。
// 「次の曲」「この曲はいらない」（ブラウザ側で除く）、曲が終わったら・再生できなければ次の曲へ。
//
// 自動再生はユーザー操作の中でしか許されないので、曲の一覧は先に取っておき、Start の操作の中で読み込みを始める。
//
// 休憩中の動作（TASKS.md 3.3）は、呼び出し側が lib/musicMode.ts で決めた値を渡す:
// - bpm: 遅いミックスの休憩中は下げた BPM
//   （BPM・ジャンルが変わると、より近い曲があればフェードで切り替える。タイマーが止まっていれば読み込むだけ）
// - volume / quiet: 音量を下げる休憩中は30%（休憩の出入りでは3秒のフェード、スライダーではすぐに変える）
// - suspended: 一時停止の休憩中（3秒でフェードアウトしてから止め、作業に戻ったら再生してフェードイン）

const hiddenStore = createIdListStore(HIDDEN_KEY, MAX_HIDDEN);
const recentStore = createIdListStore(RECENT_KEY, MAX_RECENT);

/** BPM・ジャンルを変えたときの切り替え（CLAUDE.md: 3秒でフェードアウト → 読み込み → 3秒でフェードイン） */
const SWITCH_FADE_MS = 3000;
/**
 * 再生を始めたあとに BPM・ジャンルが変わってから、曲を探し始めるまでの待ち時間。
 * スライダーやチップを続けて操作したときに、途中の値ごとにフェードが始まらないようにする。
 * 最初の Start の前は待たない（すぐ鳴らせるように、曲の一覧を先に取っておくため）。
 */
const SWITCH_DEBOUNCE_MS = 800;
/** 休憩の出入りで音量を変えるときのフェード */
const BREAK_FADE_MS = 3000;
/** 再生できない曲が続いたとき、次の曲を試す回数の上限（全部だめなときに無限に試さない） */
const MAX_ERROR_STREAK = 3;

export type MusicStatus = "loading" | "ready" | "empty" | "error";

type TrackList = { key: string; tracks: PublicTrack[] | null; failed: boolean };

export function useMusic(input: {
  playerRef: RefObject<YouTubePlayerHandle | null>;
  /** 曲を選ぶのに使う BPM（遅いミックスの休憩中は下げた値） */
  bpm: number;
  genre: Genre;
  /** プレーヤーの音量（音量を下げる休憩中は30%の値） */
  volume: number;
  /** 音量を下げる休憩中 */
  quiet: boolean;
  /** 一時停止の休憩中 */
  suspended: boolean;
  /** タイマーが動いている */
  running: boolean;
}) {
  const { playerRef, bpm, genre, volume, quiet, suspended, running } = input;
  const key = `${genre}@${bpm}`;
  const [list, setList] = useState<TrackList>({ key: "", tracks: null, failed: false });
  const [current, setCurrent] = useState<PublicTrack | null>(null);
  const hidden = hiddenStore.useList();
  const hiddenSet = useMemo(() => new Set(hidden), [hidden]);

  // イベントハンドラや非同期の処理から、最新の値を読むための参照
  const latest = useRef({ tracks: null as PublicTrack[] | null, current, volume, suspended, running });
  useEffect(() => {
    latest.current = { tracks: list.key === key ? list.tracks : null, current, volume, suspended, running };
  });
  /** 再生を一度でも始めたか（BPM を変えたときに、曲を切り替えるかどうかに使う） */
  const startedRef = useRef(false);
  /** 曲の一覧が届く前に Start が押された */
  const pendingStartRef = useRef(false);
  const errorStreakRef = useRef(0);

  /** 曲を読み込む。autoplay が false なら、読み込むだけで鳴らさない（次の play で鳴る） */
  const loadTrack = useCallback(
    (track: PublicTrack, autoplay: boolean) => {
      recentStore.add(track.youtube_id);
      setCurrent(track);
      playerRef.current?.load(track.youtube_id, {
        startSeconds: randomStartSeconds(track.duration_sec, Math.random()),
        autoplay,
      });
    },
    [playerRef],
  );
  const playTrack = useCallback((track: PublicTrack) => loadTrack(track, true), [loadTrack]);

  const pickNext = useCallback((tracks: readonly PublicTrack[], currentId: string | null) => {
    return pickNextTrack(tracks, {
      hidden: new Set(hiddenStore.get()),
      recent: recentStore.get(),
      currentId,
    });
  }, []);

  // BPM・ジャンルが変わったら、曲の一覧を取り直す
  useEffect(() => {
    const controller = new AbortController();
    const delay = startedRef.current ? SWITCH_DEBOUNCE_MS : 0;
    const timer = setTimeout(() => load(), delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };

    function load() {
      fetch(tracksUrl(bpm, genre), { signal: controller.signal })
        .then((res) => (res.ok ? (res.json() as Promise<{ tracks: PublicTrack[] }>) : Promise.reject(new Error(`HTTP ${res.status}`))))
        .then(({ tracks }) => {
          setList({ key, tracks, failed: false });

          if (pendingStartRef.current) {
            // Start が押されたときに一覧がまだなかった。ここで再生を始める（ブラウザによっては自動再生が止められ、
            // その場合はプレーヤーの再生ボタンを押してもらう）
            pendingStartRef.current = false;
            const next = pickNext(tracks, null);
            if (next) playTrack(next);
            return;
          }

          // 再生を始めたあとに BPM・ジャンルを変えた: 新しい BPM により近い曲（ジャンルが違えばどの曲でも）に切り替える
          const playing = latest.current.current;
          const player = playerRef.current;
          if (!startedRef.current || !playing || !player) return;
          const better = tracks.filter((t) => shouldSwitchTrack(playing, t, { bpm, genre }));
          const next = pickNext(better, playing.youtube_id);
          if (!next) return;
          const audible = () => latest.current.running && !latest.current.suspended;
          if (!audible()) {
            // タイマーが止まっている・一時停止の休憩中: 鳴らさずに読み込むだけ（次の Start / 作業に戻ったときに鳴る）
            loadTrack(next, false);
            return;
          }
          void player.fadeTo(0, SWITCH_FADE_MS).then(() => {
            // フェードの間にタイマーが止められたら、読み込むだけにする（音量は元に戻しておく）
            if (!audible()) {
              loadTrack(next, false);
              if (!latest.current.suspended) player.setVolume(latest.current.volume);
              return;
            }
            playTrack(next);
            return player.fadeTo(latest.current.volume, SWITCH_FADE_MS);
          });
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          console.error("Failed to load tracks", error);
          setList({ key, tracks: null, failed: true });
        });
    }
  }, [bpm, genre, key, pickNext, playTrack, loadTrack, playerRef]);

  // 音量: 休憩の出入り（quiet が変わったとき）はフェード、スライダーで変えたときはすぐに変える
  const quietRef = useRef(quiet);
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    if (quietRef.current !== quiet) {
      quietRef.current = quiet;
      // 一時停止の休憩中に音量を戻すと音が鳴ってしまうので、止めている間は触らない
      if (!latest.current.suspended) void player.fadeTo(volume, BREAK_FADE_MS);
      return;
    }
    if (!latest.current.suspended) player.setVolume(volume);
  }, [volume, quiet, playerRef]);

  // 一時停止の休憩: 入ったらフェードアウトして止める。出たら（タイマーが動いていれば）再生してフェードイン
  const suspendedRef = useRef(suspended);
  useEffect(() => {
    if (suspendedRef.current === suspended) return;
    suspendedRef.current = suspended;
    const player = playerRef.current;
    if (!player || !startedRef.current || !latest.current.current) return;
    if (suspended) {
      void player.fadeTo(0, BREAK_FADE_MS).then(() => {
        // フェードの間に休憩が終わっていたら止めない
        if (suspendedRef.current) player.pause();
      });
    } else if (running) {
      player.play();
      void player.fadeTo(latest.current.volume, BREAK_FADE_MS);
    }
  }, [suspended, running, playerRef]);

  /** 再生を始める・再開する（Start / Resume の操作の中で呼ぶ）。一時停止の休憩中は鳴らさない */
  const start = useCallback(() => {
    startedRef.current = true;
    const { tracks, current: playing } = latest.current;
    if (latest.current.suspended) {
      // 休憩が終わったら鳴らす。まだ1曲も選んでいなければ、ここで選んでおく（読み込みだけ）
      if (!playing && tracks) {
        const next = pickNext(tracks, null);
        if (next) {
          recentStore.add(next.youtube_id);
          setCurrent(next);
          playerRef.current?.load(next.youtube_id, { startSeconds: randomStartSeconds(next.duration_sec, Math.random()) });
        }
      }
      return;
    }
    if (playing) {
      playerRef.current?.play();
      return;
    }
    if (!tracks) {
      pendingStartRef.current = true;
      return;
    }
    const next = pickNext(tracks, null);
    if (next) playTrack(next);
  }, [pickNext, playTrack, playerRef]);

  const pause = useCallback(() => {
    pendingStartRef.current = false;
    playerRef.current?.pause();
  }, [playerRef]);

  const next = useCallback(() => {
    const { tracks, current: playing } = latest.current;
    if (!tracks) return;
    const track = pickNext(tracks, playing?.youtube_id ?? null);
    if (track) playTrack(track);
  }, [pickNext, playTrack]);

  /** この曲はいらない: この端末では二度と流さず、次の曲へ */
  const notForMe = useCallback(() => {
    const playing = latest.current.current;
    if (!playing) return;
    hiddenStore.add(playing.youtube_id);
    next();
  }, [next]);

  const onPlayerStateChange = useCallback(
    (state: string) => {
      if (state === "playing") errorStreakRef.current = 0;
      if (state === "ended") next();
    },
    [next],
  );

  /** 再生できない（削除・埋め込み不可など）→ 次の曲へ。続けて失敗したら止める */
  const onPlayerError = useCallback(() => {
    errorStreakRef.current++;
    if (errorStreakRef.current <= MAX_ERROR_STREAK) next();
  }, [next]);

  const tracks = list.key === key ? list.tracks : null;
  const status: MusicStatus =
    list.key !== key ? "loading" : list.failed ? "error" : tracks && tracks.some((t) => !hiddenSet.has(t.youtube_id)) ? "ready" : "empty";

  return { current, status, start, pause, next, notForMe, onPlayerStateChange, onPlayerError };
}
