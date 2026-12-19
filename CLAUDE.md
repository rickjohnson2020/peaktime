# Peaktime

速いテンポの電子音楽を聴きながら作業する人のための集中タイマー。BPMを選ぶとそのテンポのDJミックスが流れ、ポモドーロ形式で作業できる。作業中にテンポを上げていき、休憩で落とすこともできる。

- アプリの画面表示（UI）は英語。英語圏のユーザーにも使ってもらうため。
- ドキュメント・コードコメントは日本語。コミットメッセージは英語。

## 名前とコンセプト

- **アプリ名: Peaktime。** DJ用語で、夜がいちばん盛り上がる時間帯のこと。「作業中にテンポを上げてピークに持っていく」というこのアプリの体験を表している。
- **タグライン（案）:** "Warm up. Peak. Cool down. Repeat."
- **説明文（ストア・OG・meta description用）:** "Peaktime — a Pomodoro-style focus timer with DJ mixes at your BPM."
- **表記:** 常に「Peaktime」（Pは大文字、それ以外は小文字、1語）。「PeakTime」「Peak Time」とは書かない。

### 画面上の用語

DJセットの流れになぞらえた言葉で統一する。

| 内部の概念 | 画面上の表記 | 例 |
|---|---|---|
| Tempo rampの序盤 | **Warm-up** | 124 BPM |
| Tempo rampの終盤 | **Peak** | 140 BPM |
| 休憩 | **Cooldown**（短い休憩は "Short cooldown"、長い休憩は "Long cooldown"） | 遅めのミックス or 停止 |
| 作業セッション | **Set** | "Set 2 of 4" |
| Tempo ramp機能 | **Build-up**（設定画面のトグル名） | "Build-up: 124 → 140" |

コード上の名前（`rampEnabled`, `phase: 'work' | 'short' | 'long'` など）は内部用としてそのまま使ってよい。画面に出す文言だけ上の表に合わせる。文言は `lib/copy.ts` にまとめ、コンポーネントに直書きしない。

### 商標についての注意

- 「Pomodoro」はFrancesco Cirilloの登録商標。アプリ名・ロゴ・ドメインには使わない。
- 説明文で「Pomodoro-style」と書くのは可。Aboutページに "Pomodoro® and The Pomodoro Technique® are registered trademarks of Francesco Cirillo. Peaktime is not affiliated with Francesco Cirillo." と記載する。
- 公開前に、ドメイン、App Store／Google Playでの同名アプリ、商標の重複を確認する（TASKS.md 5.6）。2026-12 に確認し、同名のアプリ・商標は見つからなかった。ドメインは **getpeaktime.app**（peaktime.app などの短いものは取れず、`.tech` / `.dev` は名前と印象が合わないため。`get〜` はアプリの公式サイトでよく使われる形）。画面上の名前は「Peaktime」のまま。

## プロダクトの原則

1. **ワンタップで集中を始められる。** 初めて来た人が「Peak · 140 · Techno · 25/5」のようなボタンを1回押すだけで、約3秒以内に音楽が鳴る。会員登録・APIキー・初期設定画面はなし。
2. **テンポこそがプロダクト。** BPMはメインの操作であり、設定の奥に隠れたフィルターではない。Tempo ramp（作業中にテンポを上げていく体験）と、BPMを軸にしたキュレーションが「YouTubeの横にタイマーを置いただけ」との違いになる。
3. **画面は静か、音楽が熱い。** 画面は最小限（大きなタイマーと控えめなUI）。エネルギーは音楽が担う。
4. **検索ではなくキュレーション。** ユーザーにYouTube検索をさせない。こちらで用意・チェック済みのライブラリから選ぶ。

## MVPの範囲

やること:
- ホーム画面のクイックスタート（BPM＋ジャンル＋タイマー設定のプリセット）
- BPM選択（ジャンルごとの範囲の中で。よく使う値はチップで）とジャンル選択
- ポモドーロタイマー: 作業／短い休憩／長い休憩、ラウンド数、自動で次へ、プリセット（25/5、45/10、50/10、90/15）、カスタム
- **Tempo ramp**: 作業セッション中に開始BPMから終了BPMへ段階的に上げる（任意。詳細は後述）
- 休憩中の動作: 一時停止／音量を下げる／遅いミックスに切り替える
- フェーズ切り替え時のチャイムと、任意のブラウザ通知
- 動作中の画面スリープ防止（Wake Lock）、全画面、キーボードショートカット（Space、N、R、F）
- 「次の曲」と「この曲はいらない」（ローカルで非表示にする）
- 設定と最近の曲を `localStorage` に保存
- PWA: ホーム画面に追加してアプリとして使える
- About、プライバシーポリシー、利用規約のページ（YouTube APIの規約で必要）。本文は `lib/legalCopy.ts`。運営者は「Peaktime」とだけ書き、個人名は出さない。問い合わせ先は `CONTACT_EMAIL`（Peaktime 専用の Gmail `getpeaktime@gmail.com`。運営者の個人のアドレスは載せない）。YouTube 利用規約へのリンクは、Settings パネルの一番下にも出す

やらないこと（あとで。TASKS.mdの「後回し」を参照）:
- アカウントとデバイス間の同期
- 集中の統計
- ユーザーによるミックスの投稿
- Mixcloud／SoundCloud対応
- 多言語化

## 技術スタック

- Next.js（App Router）＋ TypeScript（strict）、Vercelにデプロイ。公開 URL は `https://getpeaktime.app`（`lib/site.ts`。OG 画像・サイトマップの絶対 URL に使う）。関数のリージョンは `hnd1`（東京。Supabase と同じ地域にして、問い合わせの往復を短くする。`vercel.json` の `regions`）
- Tailwind CSS
- Supabase（Postgres）に曲ライブラリを保存。MVPでは認証なし。
- 再生は YouTube IFrame Player API
- YouTube Data API v3 は**サーバー側のジョブからだけ**呼ぶ。ブラウザからは絶対に呼ばない。
- 取り込み・死活チェックのジョブは Vercel Cron で動かす
- ユニットテストは Vitest、スモークテスト1本は Playwright
- アクセス解析は Vercel Web Analytics（Cookie なし・個人を特定しない）。送るイベントは `lib/analytics.ts` に並べたものだけ（セッション開始・クイックスタート・Build-up をオン・曲のスキップ）。増やすときは Privacy のページ（`lib/legalCopy.ts`）も直す

## 全体構成

```
Vercel Cron ──► /api/cron/ingest  ──► YouTube Data API（search.list, videos.list）
                     │                       │
                     └──── 絞り込み＋BPM抽出 ◄─┘
                                │
                                ▼
                        Supabase: tracks
                                ▲
ブラウザ ──► /api/tracks?bpm=140&genre=techno （読み取り専用・キャッシュあり）
   │
   └──► YouTube IFrame Player（track.youtube_id を再生）
```

- ブラウザが通信するのは自前の `/api/tracks` とYouTubeプレーヤーだけ。APIキーはブラウザに一切出さない。
- `/api/tracks` のレスポンスはキャッシュする（`s-maxage=3600, stale-while-revalidate`）。リクエストのたびにSupabaseを叩かないようにする。

## BPMから曲を探す仕組み

ここがこのアプリの核。方針は「**BPMが明記されているDJミックスを事前に集めて、BPMごとに保存しておく**」。

### 採用する方法

1. **タイトル・説明文に書かれたBPMを読む（自動・メイン）**
   DJミックスは「140 BPM Techno Mix」「Hard Techno 150bpm」のように、タイトルや説明文にBPMが書かれていることが多い。毎日のジョブで「{BPM} bpm {ジャンル} mix」と検索し、BPMが読み取れたものだけを保存する。
2. **Staff picks（手動・品質担保）**
   実際に作業中に聴いていて良かったミックスを、BPMとジャンルを付けて手で登録する。最優先で表示する。
3. **BPMは範囲で持ち、選ぶときは1つの数字**
   ミックス（特にライブのDJセット）は1本の中でBPMが動くので、曲のBPMは範囲（`bpm_min`〜`bpm_max`）で持つ。1つの値しか分からないものは、範囲の上下を同じ値にする。`bpm` は表示用の代表値（範囲の中央）。
   ユーザーが指定するのは1つの数字（例: 140）。範囲では指定させない（BPMはメインの操作でワンタップに合い、Build-upも1つの目標BPMを順に変える仕組みのため）。
   指定BPMと曲の距離は「範囲の中なら0、外なら近いほうの端までの差」。ユーザーが140を選んだら、まず距離4以内から出し、足りなければ幅を広げる（±8 → ±12 → ±20）。

### 使わない方法: 音声解析（「YouTube BPM Finder」系のツール）

YouTube動画のBPMを解析するツールは多数ある（Webサービスやブラウザ拡張）。このアプリでは使わない。理由:

- **規約上の問題。** 多くは動画の音声を取得して解析する。YouTubeの利用規約は、動画のダウンロードや音声の抽出を原則として禁止している。公開サービスの裏側に組み込むのは避ける。
- **技術的に繋げられない。** 埋め込みプレーヤーの音声はクロスオリジンのため、ブラウザ側でWeb Audio APIを使ってリアルタイム解析することもできない。また、こうしたツールには公開APIがないものが多い。
- **DJミックスと相性が悪い。** これらは1曲のBPMを測るためのもの。1時間のミックスは途中でBPMが変わるので、1つの値を出しても意味が薄い。

ただし、**Staff picksを登録するときに、陸さん自身が手作業でBPMを確かめる道具として使うのは問題ない**（タップでBPMを測るツールでもよい）。

### 将来の選択肢（MVPではやらない）

- ミックスの説明文にあるトラックリストから、各曲のBPMを外部データで引いて平均を出す
- 「この曲のBPM、ずれてる？」というユーザー報告ボタン

## 曲ライブラリ

### テーブル `tracks`

| カラム | 型 | メモ |
|---|---|---|
| id | uuid pk | |
| youtube_id | text unique | |
| title | text | |
| channel_title | text | |
| duration_sec | int | |
| bpm | int | 代表値（範囲の中央）。不明なら null |
| bpm_min | int | BPMの範囲の下端。1つの値なら bpm と同じ。不明なら null |
| bpm_max | int | BPMの範囲の上端。不明なら null |
| bpm_source | text | `title` / `description` / `manual` |
| tags | text[] | 細かいジャンル（後述の語彙から）。記録だけで、今は選ぶのに使わない |
| genre | text | 下記のジャンルのいずれか |
| view_count | bigint | |
| embeddable | bool | |
| is_staff_pick | bool | デフォルト false |
| is_hidden | bool | 手動で外したもの |
| last_checked_at | timestamptz | |
| created_at | timestamptz | |

`(genre, bpm_min, bpm_max)` にインデックス（条件: `embeddable and not is_hidden`）。

### ジャンルとBPM帯

ジャンル: `techno`, `hard-techno`, `house`, `tech-house`, `trance`, `drum-and-bass`

選ぶために使うジャンルは、この6つに固定する（ジャンルを増やすと、取り込みの検索のクォータと、ユーザーが選ぶ手間が増えるため）。細かいジャンルは `tags` に記録し、次の表で6つに振り分ける。迷ったら、雰囲気よりテンポとキックの重さで決める（techno と hard-techno の境はだいたい 145 BPM 前後）。

| ジャンル | 含めるもの（タグ） |
|---|---|
| `techno` | `peak-time`, `driving`, `hypnotic`, `dub`, `acid`, `minimal`, `melodic`, `detroit`, `raw`, `hardgroove`（145 未満） |
| `hard-techno` | `schranz`, `industrial`（速くて重いもの）, `hardgroove`（145 以上） |
| `house` | `deep`, `afro`, `progressive`, `disco` |
| `tech-house` | `minimal`（minimal house） |
| `trance` | `progressive`, `psytrance` |
| `drum-and-bass` | `liquid`, `jungle` |

タグの語彙は `lib/tags.ts` に定義し、それ以外の語は受け付けない（表記ゆれを防ぐ）。6つのどれにも入らないもの（electro, breaks, UK garage, ambient など）は、今は登録しない。特定のタグが多く、ほかと雰囲気が大きく違うと分かったら、そのタグをジャンルに昇格するかをデータを見て決める。

検索に使うBPM帯: 120, 124, 128, 132, 136, 140, 145, 150, 160, 174

### ジャンルごとに選べるBPMの範囲

ジャンルごとにテンポはだいたい決まっている（120 BPM の hard techno はほぼない）。自由に組み合わせられると、ない組み合わせを選んだときに、表示と違うテンポの曲が流れるか、何も流れない。そのため、BPMはジャンルごとの範囲の中だけで選べるようにする（2026-11 に決定。それまでは全ジャンル共通で 90〜180）。

| ジャンル | 選べるBPM |
|---|---|
| `house` | 116〜132 |
| `tech-house` | 120〜136 |
| `techno` | 120〜150 |
| `hard-techno` | 136〜165 |
| `trance` | 124〜150 |
| `drum-and-bass` | 160〜180 |

- 範囲は、取り込みで検索するBPM帯（`lib/rotation.ts` の `GENRE_BANDS`）に少し余裕を持たせたもの。範囲は `lib/genreBpm.ts` に置き、どの帯も範囲に入ることをテストで確かめる（片方だけ変えて食い違わないように）。
- ジャンルを変えて今のBPMが範囲の外になったら、範囲の中のいちばん近い値に寄せる（例: techno 128 → hard-techno で 136）。保存されていた設定を読み込むときも同じ。
- Music パネルのスライダーはそのジャンルの範囲だけ動き、チップはそのジャンルで集めているBPM帯を出す。
- 休憩中の遅いミックス（BPM − 15）と Build-up のBPMも、ジャンルの範囲の中に収める。

### 取り込みジョブ（`/api/cron/ingest`、毎日）

1. その日のローテーションに入っている（BPM帯, ジャンル）ごとに `search.list` を呼ぶ。
   `q="{band} bpm {genre} mix"`, `type=video`, `videoDuration=long`, `videoEmbeddable=true`, `maxResults=25`
2. 新しく見つかったIDについて、`videos.list`（`part=contentDetails,statistics,status,snippet`）を50件ずつ呼ぶ。
3. 次の条件をすべて満たす動画だけ残す:
   - 長さ40分以上
   - 子ども向け（`status.madeForKids`）でない。YouTube API の規約（III.E.4.j）で、埋め込む動画ごとに子ども向けかを確かめ、子ども向けなら追跡（解析など）を止める必要がある。DJ ミックスにはまずないので、使わないことにして対応する。項目がない動画も使わない
   - `status.embeddable` が true で、公開動画
   - 再生回数1,000回以上（最初は5,000回だったが、2026-11 の実測で techno 136〜144 BPM の候補が6件しか残らなかったため下げた。1,000回で約13件。500回未満は、ほとんど聴かれていないミックスなので除く）
   - BPMが読み取れて（後述）、BPM帯の±4以内
   - タイトルか説明文にジャンル名が書かれている。検索したジャンルをそのまま付けない（「140 bpm techno mix」で tech house や trance のミックスも見つかるため）。タイトルに別の対応ジャンルが1つだけ書かれていれば、そのジャンルに付け替える。判定は `lib/genre.ts`
4. `tracks` にupsertする。

**クォータ。** `search.list` は100ユニット、`videos.list` は1ユニット。デフォルトの上限は1日10,000ユニット。（BPM帯, ジャンル）の組み合わせをローテーションさせ、1日の検索は最大60回（6,000ユニット）程度に抑えて、死活チェック用の余裕を残す。ローテーションの計算は1つの純粋関数にまとめ、ユニットテストを書く。

### BPMの抽出

`parseBpm(title, description): { bpm, min, max, source } | null`

- まずタイトル、なければ説明文から `/(\d{2,3})\s?-?\s?bpm/i` で探す。
- 「130-140 BPM」のような範囲は、範囲（130〜140）として返し、代表値 `bpm` は中央値を四捨五入する。幅が30を超える範囲は使わない。BPMが複数書かれているとき（トラックリストなど）は、中央値を1つの値として返す。
- 80〜200の範囲外は捨てる。
- ジャンルからBPMを推測しない。BPMが読み取れない動画は、Staff picksでない限り捨てる。

実際にありそうなタイトルでユニットテストを書く。紛らわしい例（「Top 140 Tracks」「2024 BPM Mix」「Techno 138bpm | Set #12」）も含める。

### 死活チェック（`/api/cron/health`、毎日、少量ずつ）

- `last_checked_at` が古い順に `videos.list` で再確認する。
- 削除・非公開・埋め込み不可になったものは `embeddable=false` にする。再生できるものは、タイトル・チャンネル名・長さ・再生回数を最新の値に更新する。
- 削除された動画（`videos.list` の結果に含まれないもの）は、行ごと消す（BPM などの自前の情報も含めて）。更新できない API データを30日を超えて持ち続けないため。2026-12 までは情報を null にして行を残していたが、規約の「更新するか削除する」に沿ってすっきりさせた。
- 子ども向けになった動画は `embeddable=false` にする（取り込みと同じ理由）。
- 1日に確認する件数は「全件 ÷ 25日」（最低50件）。古い順に確認するので、どの件数でも25日で全件を回る。
- BPM・ジャンル・Staff picks・非表示の設定には触れない。
- **保存しているすべての曲を30日以内に再確認すること。** YouTube APIのポリシーで、保存したAPIデータは30日以内に更新するか削除する必要がある。

### YouTube API の規約との関係（2026-12 に確認）

公開前に YouTube API の規約（Developer Policies、API Services Terms、Required Minimum Functionality、Branding Guidelines）と照らし合わせた。判断したことの記録。

- **曲の並び順に再生回数を使うこと:** そのままの値での並べ替え（「同じ近さなら再生回数の多い順」）は続ける。規約（III.E.4.h）が禁止しているのは、API のデータから新しい指標を作ること（例: 再生回数などを組み合わせた点数）で、そのままの値で並べることは禁止の例に当たらないと判断した。よく聴かれているミックスのほうが質が安定していて、初めての人の体験がよいため。**再生回数を使った点数・重み付き（再生回数に比例した確率など）・人気ランキングの表示はしない。** YouTube から指摘されたら、並び順をランダムにする（`lib/trackQuery.ts` の1か所）。
- **自前のデータであることの表示:** BPM とジャンルは Peaktime が付けた値なので、YouTube のデータ（曲名）と並べて見せるプレーヤーの行では「BPM by Peaktime, not from YouTube」を、マウスを乗せたときと読み上げで伝える。About にも書く（III.E.4.h）。
- **同意:** 始める前（クイックスタートの下）に「By starting, you agree to the YouTube Terms of Service and our Privacy Policy.」を出す（III.A.1、III.A.2）。始めたら消える。Settings パネルの下と Terms にもある。
- **権利者からの削除依頼:** Terms に窓口を書く。依頼が来たら、その曲を非表示（`is_hidden`）にする。
- **裏のタブでの曲の切り替え:** 規約はバックグラウンド再生を売りにする機能を禁止しているが、プレーヤーはページの中に常に表示していて、再生はユーザーが始めたものの続きなので、今の動き（曲の終わりや Build-up の段階で次の曲を読み込む）のままにする。宣伝や説明で「バックグラウンドで聴ける」とは書かない。
- **「developed with YouTube」のロゴ:** 必須ではない（should）ので、今は載せない。

### 手動キュレーション

シードスクリプト（`scripts/seed-staff-picks.ts`、`npm run seed:staff-picks`）が `data/staff-picks.json` を読み、`bpm_source='manual'`, `is_staff_pick=true` としてupsertする。Staff picksは、同じ距離の段階の中で先頭に並べる。

- 各行: `youtube_id`（IDかURL）、`bpm`（`140` か `[147, 155]`）、`genre`、`tags`（任意）。
- BPMの範囲は、セット全体を通して測った値でよい（再生はミックスの0〜40%のどこかから始まるが、範囲で持っていればどこから始まっても範囲内に収まる）。範囲の幅は20まで。それより広いものは Staff picks にしない。
- 取り込みの条件（再生回数など）を満たさなくても保存する。

## 再生

- `YouTubePlayer` クライアントコンポーネントでIFrame APIを包み、`load(id)`, `play()`, `pause()`, `setVolume(v)`, `fadeTo(v, ms)`（`setInterval` で音量を段階的に変える）を提供する。
- **プレーヤーは常に見える状態で、200×200px以上にする。** YouTubeの埋め込みプレーヤーの要件で、隠すことは禁止されている。非表示の要素にせず、カードとしてデザインに組み込む。PCでは右下に 356×200（16:9）のカードを固定。1140px 未満の幅では、タイマーのボタンの下にカードを置き（スマホでは画面幅いっぱい）、そのぶんリングを小さくする。リングは最低220pxを保ち、それでも収まらない短い画面（iPhone SE など）では、ページを縦にスクロールできるようにする。スクロールで画面の外に出るのは「隠す」ことには当たらない。隠したり、ほかの要素を上に重ねたり、折りたたんで200px未満にしたりはしない。iframe は1つだけにして、CSSで置き場所を切り替える。
- 広告はYouTubeのもので、消すことはできない。ブロック・スキップ・非表示にしようとしない。
- 自動再生にはユーザー操作が必要。最初にStartを押したときに再生を始める。
- **BPM・ジャンルを変えたときの切り替え:** 新しいBPMにより近い曲（ジャンルが違えばどの曲でも）が一覧にあれば、フェードで切り替える。同じ距離なら今の曲のまま（128 → 129 で別の128の曲に替えない）。「新しい一覧に今の曲が入っているか」では決めない（一覧は曲が足りないと ±20 まで広げて集めるので、128 → 140 にしても128の曲が残り、切り替わらなくなるため）。スライダーやチップを続けて操作したときに毎回フェードしないよう、操作が0.8秒止まってから曲を探す。タイマーが止まっているときは、読み込むだけで鳴らさない。
- プレーヤーの上の行に、流している曲のBPM（範囲なら「147–155 BPM」）を出す。ライブラリが少ないうちは範囲を広げて選んだ曲が流れることがあり、目標のBPM（リングのバッジ）と実際の曲がずれるため。
- ミックスは長さの0〜40%のランダムな位置から再生する。毎回同じイントロから始まらないようにするため。

## Tempo ramp

YouTubeでは、音程を変えずに再生速度だけを滑らかに上げることはできない。そのため、rampは1本の曲を速くするのではなく、**BPM帯の違うミックスに切り替える**ことで実現する。

- 画面上の名前は **Build-up**。最初のステージを "Warm-up"、最後のステージを "Peak" と表示する。
- 設定: `rampEnabled`, `startBpm`, `endBpm`, `steps`（2〜4）
- 長さTの作業セッションを `steps` 個の同じ長さのステージに分ける。ステージ *i* の目標BPMは `startBpm + (endBpm - startBpm) * i / (steps - 1)` で、いちばん近いBPM帯に丸める。
- ステージの切り替わりでは、3秒かけてフェードアウト → 次のBPM帯（同じジャンル）の曲を読み込む → 3秒かけてフェードイン。
- 休憩中は設定に応じて、一時停止、音量30%、または `startBpm - 15` 前後のミックスに切り替える（ジャンルの範囲の下限より下にはしない）。音量30%のときは、休憩に入ったところで曲を替えないよう、最後のステージ（Peak）のBPMのまま。一時停止のときは、次の作業の最初のステージ（Warm-up）の曲を、鳴らさずに読み込んでおく。
- `startBpm` / `endBpm` も、ジャンルの範囲の中で選ぶ。
- 作業中は、リングのフェーズ名（Focus）の代わりに今のステージ名だけを出す（"Warm-up" / "Build-up" / "Peak"。最初と最後以外は "Build-up"）。ステージ名が出るのは作業中だけで、色も作業中のシアンなので "Focus" を重ねない（テンポの段階をひと目で分かるようにし、画面の文字も減らす）。スクリーンリーダーの読み上げとタブのタイトルは、作業中か休憩中かがいちばん大事なので "Focus" を残す（読み上げは "Focus, Peak. 12 minutes left" のようにステージ名を添える）。
- 設定は Music パネルに置く（テンポの設定なので）。Build-up をオンにすると、BPMのスライダーとチップを、開始・終了のスライダー、ステップ数、プレビュー（"Warm-up 124 → 132 → Peak 140 over 25 min"）に入れ替える。
- ステージは今の作業の長さ（始めたときの長さ）で決める。動作中に作業の長さの設定を変えても、その作業のスケジュールは変わらない。
- スケジュール計算は純粋関数 `buildRamp(sessionSec, start, end, steps) → { atSec, bpm }[]` にして、ユニットテストを書く。
- BPMのバッジは、現在のステージのBPMに合わせる。

## タイマー

- 時間は絶対時刻の `endAt` で管理し、インターバルの回数を数えて管理しない。描画はずれてもよいが、タイマーはずれてはいけない。
- タイマーの状態遷移は `lib/timer.ts` に純粋関数（`start`, `pause`, `resume`, `skip`, `tick(now)`）としてまとめ、ユニットテストを書く。
- バックグラウンドのタブでも `endAt` 基準なので時間は正しく進む。フェーズの切り替えは、次のtickか `visibilitychange` で反映する。

## UIの方向性

- デフォルトはダークテーマ: 紺 `#0a0e1a`、文字 `#e8ecf5`、アクセントは作業中がシアン `#4fd1c5`、休憩中がピーチ `#ffb38a`。ライトテーマは要望があれば後で。
- フォント: Jost（タイマーの数字は200、UIは400〜500）。時間表示は等幅数字（tabular-nums）。
- レイアウト: 中央に大きな円形の進捗リングとタイマー。上部に小さな時計と再生中の曲名。下部のツールバーからパネル（Timer、Music、Settings）を開く。
- **クイックスタート:** ページを開いてから最初に始めるまで、Start ボタンの下にプリセットを出す（「Warm-up · 128 · House · 25/5」「Peak · 140 · Techno · 25/5」「Build-up · 124→140 · Techno · 25/5」。幅が 480px 未満の画面では、3つを1行に収めるため「· 25/5」を省く）。1回押すと、BPM・ジャンル・時間を設定として保存し、同じ操作の中でタイマーと音楽を始める。Start かクイックスタートで始めたら、リセットしても出さない（作業中の画面を静かに保つ）。プリセットの曲の一覧は開いたときに先に取っておき、押した操作の中で読み込む（自動再生の制限のため）。縦が短いスマホでは、始めるまでの間だけ少しスクロールが出てよいが、プリセットは最初の画面に見えるようにする。
- 背景はやわらかい放射状の光で、色はフェーズのアクセント色に合わせる。**ビートに合わせて動かさない**（脈打ち・波紋などは入れない）。1.4 で試したが、画面全体がちらついて気が散るうえ、作業中はタイマーをずっと見ているわけではないため。視界の端は明るさの変化に敏感なので、控えめにしても作業の邪魔になる。テンポは音楽と BPM の表示で伝える。
- すべての操作要素はタップ領域44px以上で、フォーカス時の枠が見えるようにする。スクリーンリーダーには、残り時間を毎秒ではなく1分に1回だけ控えめに伝える。
- `prototype/index.html` が出発点の1ファイル版プロトタイプ。見た目と動きは引き継ぐが、コードの構成は真似しない。

## ディレクトリ構成

```
app/
  page.tsx                  # タイマー画面
  about/ privacy/ terms/
  api/tracks/route.ts       # GET ?bpm=&genre=&exclude=
  api/cron/ingest/route.ts
  api/cron/health/route.ts
components/
  Timer.tsx  ProgressRing.tsx  BpmPicker.tsx  GenrePicker.tsx
  QuickStart.tsx  YouTubePlayer.tsx  Background.tsx  Panels/
lib/
  timer.ts  ramp.ts  bpm.ts  rotation.ts  youtube.ts  supabase.ts  storage.ts  copy.ts
data/staff-picks.json
scripts/seed-staff-picks.ts
supabase/migrations/
tests/  (vitest)   e2e/ (playwright)
prototype/index.html
```

## 環境変数

```
YOUTUBE_API_KEY=            # サーバー専用
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=  # サーバー専用（cronジョブ用）
SUPABASE_ANON_KEY=          # /api/tracks の読み取り用
CRON_SECRET=                # これがないリクエストはcronルートで拒否する
```

YouTubeのキーとservice roleキーには、絶対に `NEXT_PUBLIC_` を付けない。

## コミットしてよいもの・いけないもの

リポジトリはGitHubで公開する可能性がある前提で扱う。

### コミットしてはいけないもの

| 対象 | 理由 |
|---|---|
| `.env`, `.env.local`, `.env.*.local` など、実際の値が入った環境変数ファイル | APIキー・Supabaseのキー・`CRON_SECRET` の漏えい防止 |
| コード・テスト・ドキュメント・コミットメッセージに直接書いた実際のキーやトークン | 同上。テストではダミー値（`test-youtube-key` など）を使う |
| `node_modules/`, `.next/`, `out/`, `build/`, `*.tsbuildinfo`, `next-env.d.ts` | 自動生成されるもの |
| `.vercel/` | Vercelのプロジェクト紐付け情報（`vercel link` で作られる） |
| `supabase/.branches/`, `supabase/.temp/`, `supabase/.env` | Supabase CLIのローカル状態 |
| `coverage/`, `test-results/`, `playwright-report/`, `playwright/.cache/` | テスト結果 |
| YouTube APIのレスポンスを丸ごと保存したファイル（デバッグ用のJSONダンプなど） | APIポリシー上、保存データは30日以内の更新・削除が必要。テスト用のデータは、手で書いた最小限のダミーにする |
| `.claude/settings.local.json`, `CLAUDE.local.md` | Claude Codeの個人用設定・個人用メモ |
| `.DS_Store`, `Thumbs.db`, `.idea/`, `*.swp`, `*.log` | OS・エディタ・ログのゴミ |

### コミットするもの

- `package.json` と `package-lock.json`（ロックファイルは必ずコミットする）
- `.env.example`（キー名だけを書き、値は空にする。新しい環境変数を追加したら必ずここにも追記する）
- `supabase/migrations/` と `data/staff-picks.json`（YouTubeのIDとBPMとジャンルだけなので問題ない）
- `CLAUDE.md`, `TASKS.md`, `prototype/index.html`
- `.claude/settings.json`（プロジェクト共通の設定がある場合）
- `public/` のアイコン・OG画像など、アプリが使う静的ファイル

### ルール

- `.gitignore` はリポジトリ直下に置く（内容はリポジトリ同梱の `.gitignore` を参照）。新しいツールを入れて生成物が増えたら、その場で追記する。
- コミット前に `git status` と `git diff --staged` で、意図しないファイルが入っていないか確認する。
- `git add -A` / `git add .` を使う前に、未追跡ファイルの一覧を確認する。
- **万一キーをコミットしてしまったら、履歴を消すより先にキーを無効化して再発行する**（YouTube APIキーはGoogle Cloud Console、SupabaseのキーはSupabaseのダッシュボードから）。一度pushしたものは漏れた前提で扱う。
- 余裕があれば、コミット前のシークレット検出（`gitleaks` など）を入れる。

## 開発ルール

- TypeScriptはstrict。`any` を使うときは理由をコメントに書く。
- ロジックは `lib/` に純粋関数として置き、テストを書く。コンポーネントは薄く保つ。
- cronルートは `Authorization: Bearer ${CRON_SECRET}` を確認し、何度実行しても結果が同じになるようにする（冪等）。
- YouTubeのタイトルや説明文は信頼できないテキストとして扱う。テキストとして表示し、HTMLとして描画しない。
- タスクを終える前に `npm run lint && npm run typecheck && npm test` を通す。
- コミットは小さく、内容がわかるメッセージにする。
