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
// 一覧は BPM とジャンルごとに覚えておく。クイックスタート（TASKS.md 3.4）のプリセットの一覧も、開いたときに先に取る。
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
 * BPM・ジャンルが変わってから、曲を探し始めるまでの待ち時間。
 * スライダーやチップを続けて操作したときに、途中の値ごとに取得やフェードが始まらないようにする。
 * 開いた直後は待たない（すぐ鳴らせるように、曲の一覧を先に取っておくため）。
 */
const SWITCH_DEBOUNCE_MS = 800;
/** 休憩の出入りで音量を変えるときのフェード */
const BREAK_FADE_MS = 3000;
/** 再生できない曲が続いたとき、次の曲を試す回数の上限（全部だめなときに無限に試さない） */
const MAX_ERROR_STREAK = 3;

export type MusicStatus = "loading" | "ready" | "empty" | "error";

type Target = { bpm: number; genre: Genre };

const listKey = ({ bpm, genre }: Target) => `${genre}@${bpm}`;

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
  /** 開いたときに一覧を先に取っておく組み合わせ（クイックスタートのプリセット）。参照が変わらないものを渡す */
  prefetch?: readonly Target[];
}) {
  const { playerRef, bpm, genre, volume, quiet, suspended, running, prefetch } = input;
  const key = listKey({ bpm, genre });
  /** 取得できた一覧（BPM とジャンルの組み合わせごと） */
  const [lists, setLists] = useState<Record<string, PublicTrack[]>>({});
  /** 取得に失敗した組み合わせ */
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const [current, setCurrent] = useState<PublicTrack | null>(null);
  /** 再生できない曲が続いて、次の曲を試すのをやめた（案内を出す） */
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const hidden = hiddenStore.useList();
  const hiddenSet = useMemo(() => new Set(hidden), [hidden]);

  const tracks = lists[key] ?? null;

  // イベントハンドラや非同期の処理から、最新の値を読むための参照
  const latest = useRef({ lists, tracks, current, volume, suspended, running });
  useEffect(() => {
    latest.current = { lists, tracks, current, volume, suspended, running };
  });
  /** 再生を一度でも始めたか（BPM を変えたときに、曲を切り替えるかどうかに使う） */
  const startedRef = useRef(false);
  /** 曲の一覧が届く前に Start が押された */
  const pendingStartRef = useRef(false);
  /** 今の曲を選んだ一覧の組み合わせ（同じ一覧から選んだ曲を、切り替えの判定で入れ替えないため） */
  const currentKeyRef = useRef<string | null>(null);
  const errorStreakRef = useRef(0);
  /** 取得中の一覧（同じ組み合わせを二重に取りに行かない） */
  const inflightRef = useRef(new Map<string, Promise<PublicTrack[] | null>>());

  /** 一覧を返す。まだなければ取得する。失敗したら null */
  const ensureList = useCallback((target: Target): Promise<PublicTrack[] | null> => {
    const k = listKey(target);
    const have = latest.current.lists[k];
    if (have) return Promise.resolve(have);
    const inflight = inflightRef.current.get(k);
    if (inflight) return inflight;

    const request = fetch(tracksUrl(target.bpm, target.genre))
      .then((res) => (res.ok ? (res.json() as Promise<{ tracks: PublicTrack[] }>) : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then(({ tracks: fetched }) => {
        // 届いた時点で参照にも入れておく（次の描画を待たずに、同じ操作の中で使えるように）
        latest.current.lists = { ...latest.current.lists, [k]: fetched };
        setLists((prev) => ({ ...prev, [k]: fetched }));
        setFailed((prev) => (prev.has(k) ? new Set([...prev].filter((x) => x !== k)) : prev));
        return fetched;
      })
      .catch((error: unknown) => {
        console.error("Failed to load tracks", error);
        setFailed((prev) => new Set(prev).add(k));
        return null;
      })
      .finally(() => inflightRef.current.delete(k));
    inflightRef.current.set(k, request);
    return request;
  }, []);

  /** 曲を読み込む。autoplay が false なら、読み込むだけで鳴らさない（次の play で鳴る） */
  const loadTrack = useCallback(
    (track: PublicTrack, autoplay: boolean, fromKey: string) => {
      recentStore.add(track.youtube_id);
      currentKeyRef.current = fromKey;
      setPlaybackFailed(false);
      setCurrent(track);
      playerRef.current?.load(track.youtube_id, {
        startSeconds: randomStartSeconds(track.duration_sec, Math.random()),
        autoplay,
      });
    },
    [playerRef],
  );

  const pickNext = useCallback((list: readonly PublicTrack[], currentId: string | null) => {
    return pickNextTrack(list, {
      hidden: new Set(hiddenStore.get()),
      recent: recentStore.get(),
      currentId,
    });
  }, []);

  // 開いたときに、プリセットの一覧を先に取っておく
  useEffect(() => {
    prefetch?.forEach((target) => void ensureList(target));
  }, [prefetch, ensureList]);

  /** 一覧が届いた（または覚えていた）ときの処理: 保留中の Start、または再生中の曲の切り替え */
  const onListReady = useCallback(
    (list: PublicTrack[], target: Target) => {
      const k = listKey(target);
      if (pendingStartRef.current) {
        // Start が押されたときに一覧がまだなかった。ここで再生を始める（ブラウザによっては自動再生が止められ、
        // その場合はプレーヤーの再生ボタンを押してもらう）
        pendingStartRef.current = false;
        const next = pickNext(list, null);
        if (next) loadTrack(next, true, k);
        return;
      }

      // 再生を始めたあとに BPM・ジャンルを変えた: 新しい BPM により近い曲（ジャンルが違えばどの曲でも）に切り替える
      const playing = latest.current.current;
      const player = playerRef.current;
      if (!startedRef.current || !playing || !player || currentKeyRef.current === k) return;
      const better = list.filter((t) => shouldSwitchTrack(playing, t, target));
      const next = pickNext(better, playing.youtube_id);
      if (!next) return;
      const audible = () => latest.current.running && !latest.current.suspended;
      if (!audible()) {
        // タイマーが止まっている・一時停止の休憩中: 鳴らさずに読み込むだけ（次の Start / 作業に戻ったときに鳴る）
        loadTrack(next, false, k);
        return;
      }
      void player.fadeTo(0, SWITCH_FADE_MS).then(() => {
        // フェードの間にタイマーが止められたら、読み込むだけにする（音量は元に戻しておく）
        if (!audible()) {
          loadTrack(next, false, k);
          if (!latest.current.suspended) player.setVolume(latest.current.volume);
          return;
        }
        loadTrack(next, true, k);
        return player.fadeTo(latest.current.volume, SWITCH_FADE_MS);
      });
    },
    [loadTrack, pickNext, playerRef],
  );

  // BPM・ジャンルが変わったら、その一覧を用意する（開いた直後は待たない）
  const firstRunRef = useRef(true);
  useEffect(() => {
    const delay = firstRunRef.current ? 0 : SWITCH_DEBOUNCE_MS;
    firstRunRef.current = false;
    let cancelled = false;
    const timer = setTimeout(() => {
      void ensureList({ bpm, genre }).then((list) => {
        if (!cancelled && list) onListReady(list, { bpm, genre });
      });
    }, delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [bpm, genre, ensureList, onListReady]);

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
    const { tracks: list, current: playing } = latest.current;
    if (latest.current.suspended) {
      // 休憩が終わったら鳴らす。まだ1曲も選んでいなければ、ここで選んでおく（読み込みだけ）
      if (!playing && list) {
        const next = pickNext(list, null);
        if (next) loadTrack(next, false, key);
      }
      return;
    }
    if (playing) {
      playerRef.current?.play();
      return;
    }
    if (!list) {
      pendingStartRef.current = true;
      return;
    }
    const next = pickNext(list, null);
    if (next) loadTrack(next, true, key);
  }, [key, loadTrack, pickNext, playerRef]);

  /**
   * 指定した BPM・ジャンルの曲で、最初から再生を始める（クイックスタートの操作の中で呼ぶ）。
   * 設定の変更が描画に反映されるのを待たずに、先に取っておいた一覧から選んで、同じ操作の中で読み込む。
   */
  const startWith = useCallback(
    (target: Target) => {
      startedRef.current = true;
      const list = latest.current.lists[listKey(target)];
      if (!list) {
        // まだ一覧が届いていない: 届いたら鳴らす（設定の変更で、その組み合わせの一覧を用意する処理が動く）
        pendingStartRef.current = true;
        return;
      }
      const next = pickNext(list, latest.current.current?.youtube_id ?? null);
      if (next) loadTrack(next, true, listKey(target));
    },
    [loadTrack, pickNext],
  );

  const pause = useCallback(() => {
    pendingStartRef.current = false;
    playerRef.current?.pause();
  }, [playerRef]);

  const next = useCallback(() => {
    const { tracks: list, current: playing } = latest.current;
    if (!list) return;
    const track = pickNext(list, playing?.youtube_id ?? null);
    if (track) loadTrack(track, true, key);
  }, [key, loadTrack, pickNext]);

  /** この曲はいらない: この端末では二度と流さず、次の曲へ */
  const notForMe = useCallback(() => {
    const playing = latest.current.current;
    if (!playing) return;
    hiddenStore.add(playing.youtube_id);
    next();
  }, [next]);

  const onPlayerStateChange = useCallback(
    (state: string) => {
      if (state === "playing") {
        errorStreakRef.current = 0;
        setPlaybackFailed(false);
      }
      if (state === "ended") next();
    },
    [next],
  );

  /** 再生できない（削除・埋め込み不可など）→ 次の曲へ。続けて失敗したら止める */
  const onPlayerError = useCallback(() => {
    errorStreakRef.current++;
    if (errorStreakRef.current <= MAX_ERROR_STREAK) next();
    else setPlaybackFailed(true);
  }, [next]);

  const status: MusicStatus = tracks
    ? tracks.some((t) => !hiddenSet.has(t.youtube_id))
      ? "ready"
      : "empty"
    : failed.has(key)
      ? "error"
      : "loading";

  const nextByUser = useCallback(() => {
    // 「次の曲」を押したら、続けて失敗した回数を数え直す（もう一度試せるように）
    errorStreakRef.current = 0;
    next();
  }, [next]);

  return {
    current,
    status,
    playbackFailed,
    start,
    startWith,
    pause,
    next: nextByUser,
    notForMe,
    onPlayerStateChange,
    onPlayerError,
  };
}
