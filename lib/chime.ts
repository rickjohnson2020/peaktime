// フェーズ切り替え時のチャイム（Web Audio API、音声ファイルは使わない）。
// プロトタイプと同じく、上がっていく3音（A5 → D6 → G6）を短く鳴らす。
//
// ブラウザは、ユーザー操作の中で作るか resume した AudioContext でないと音を出さない。
// そのため Start を押したときに unlockChime() を呼んでおき、
// あとで（バックグラウンドのタブでも）時間切れのときに鳴らせるようにする。

const NOTES_HZ = [880, 1175, 1568];
const NOTE_GAP_SEC = 0.18;
const NOTE_LENGTH_SEC = 0.5;
const PEAK_GAIN = 0.25;

let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined" || typeof window.AudioContext === "undefined") return null;
  try {
    context ??= new AudioContext();
    return context;
  } catch {
    return null;
  }
}

/** ユーザー操作（Start のクリックなど）の中で呼ぶ */
export function unlockChime(): void {
  const ctx = getContext();
  if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => {});
}

export function playChime(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime;
    NOTES_HZ.forEach((hz, i) => {
      const start = t0 + i * NOTE_GAP_SEC;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = hz;
      // 立ち上がりと減衰をなめらかにして、プツッという音を防ぐ
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(PEAK_GAIN, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + NOTE_LENGTH_SEC);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + NOTE_LENGTH_SEC + 0.05);
    });
  } catch {
    // 音が出せない環境でも、タイマーは動き続ける
  }
}
