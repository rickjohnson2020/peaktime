// Phase 0 の仮ページ。タイマー画面は Phase 1.2 で実装する。
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-4xl font-light tracking-wide">Peaktime</h1>
      <p className="opacity-70">Warm up. Peak. Cool down. Repeat.</p>
    </main>
  );
}
