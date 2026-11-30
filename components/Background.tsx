// 背景のやわらかい光。色はフェーズのアクセント色（作業中シアン／休憩中ピーチ）に合わせて変わる。
// ビートに合わせて動かさない（CLAUDE.md「UIの方向性」: 画面全体がちらついて作業の邪魔になるため）。

export function Background() {
  return <div className="background-glow" aria-hidden="true" />;
}
