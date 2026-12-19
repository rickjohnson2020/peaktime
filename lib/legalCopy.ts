// About・Privacy・Terms のページの文言（英語）。copy.pages から使う（文言はコンポーネントに直書きしない）。
// YouTube API Services の規約（Developer Policies）で必要なもの:
// - YouTube 利用規約へのリンクと「使うと YouTube の利用規約に同意したことになる」旨（Terms と Settings パネル）
// - Google のプライバシーポリシーへのリンク、YouTube API Services を使っていること、
//   集める・保存する情報とその扱い、Cookie などについての説明、問い合わせ先（Privacy）
// 法的な文書としての確認は、公開前に運営者が行う。

/** 問い合わせ先（Peaktime 専用の Gmail。運営者の個人のアドレスは載せない）。null にすると「公開前に載せる」と出す */
export const CONTACT_EMAIL: string | null = "getpeaktime@gmail.com";

export const LAST_UPDATED = "December 19, 2026";

export const LINKS = {
  youtubeTerms: "https://www.youtube.com/t/terms",
  googlePrivacy: "https://policies.google.com/privacy",
  vercelPrivacy: "https://vercel.com/legal/privacy-policy",
} as const;

/** 段落の中身: 文字か、リンク */
export type Inline = string | { text: string; href: string };
export type Section = { heading: string; paragraphs: Inline[][] };
export type LegalPageCopy = { title: string; intro: Inline[]; sections: Section[] };

const contact: Inline[] = CONTACT_EMAIL
  ? ["Questions, requests, or feedback: ", { text: CONTACT_EMAIL, href: `mailto:${CONTACT_EMAIL}` }, "."]
  : ["A contact email address will be added here before Peaktime launches."];

export const about: LegalPageCopy = {
  title: "About Peaktime",
  intro: ["Peaktime — a Pomodoro-style focus timer with DJ mixes at your BPM. Warm up. Peak. Cool down. Repeat."],
  sections: [
    {
      heading: "How it works",
      paragraphs: [
        [
          "Pick a tempo and a genre, press Start, and Peaktime plays a DJ mix at that BPM while the timer runs. Turn on Build-up to raise the tempo in stages during each focus set, and choose what the music does during cooldowns.",
        ],
        [
          "Mixes come from a curated library: long DJ mixes whose BPM is stated in the title or description, plus staff picks we listen to while working. You never have to search.",
        ],
        [
          "The BPM and genre shown for each mix are labels added by Peaktime. They are not provided by YouTube and may not be exact for every part of a mix.",
        ],
      ],
    },
    {
      heading: "Music from YouTube",
      paragraphs: [
        [
          "All music is streamed from YouTube through YouTube's official embedded player. Peaktime does not host, download, or modify any audio or video. Mixes, titles, and channel names belong to their creators, and any ads are shown by YouTube.",
        ],
      ],
    },
    {
      heading: "Trademarks",
      paragraphs: [
        [
          "Pomodoro® and The Pomodoro Technique® are registered trademarks of Francesco Cirillo. Peaktime is not affiliated with Francesco Cirillo.",
        ],
      ],
    },
    { heading: "Contact", paragraphs: [contact] },
  ],
};

export const privacy: LegalPageCopy = {
  title: "Privacy Policy",
  intro: [
    "Peaktime has no accounts and does not ask for your name, email, or any other personal information. This policy explains what little data is involved and where it lives.",
  ],
  sections: [
    {
      heading: "Data stored on your device",
      paragraphs: [
        [
          "Your settings (timer lengths, BPM, genre, volume, and similar), the mixes you played recently, and the mixes you marked “Not for me” are saved in your browser's local storage. They stay on your device and are never sent to us. You can remove them at any time by clearing this site's data in your browser.",
        ],
      ],
    },
    {
      heading: "What our server receives",
      paragraphs: [
        [
          "To find mixes, your browser asks our server for a list of mixes for a BPM and genre. These requests contain no personal information. Like any website, our hosting provider (Vercel) processes technical data such as IP addresses to deliver the site; see the ",
          { text: "Vercel Privacy Policy", href: LINKS.vercelPrivacy },
          ".",
        ],
      ],
    },
    {
      heading: "Analytics",
      paragraphs: [
        [
          "We use Vercel Web Analytics to understand how Peaktime is used: page views and a few anonymous events (starting a session, using a quick start, turning on Build-up, and skipping a mix). It does not use cookies and does not identify individual visitors.",
        ],
      ],
    },
    {
      heading: "YouTube",
      paragraphs: [
        [
          "Peaktime uses YouTube API Services. Music plays in YouTube's embedded player, which is provided by YouTube. YouTube and Google may use cookies or similar technologies and collect data according to the ",
          { text: "Google Privacy Policy", href: LINKS.googlePrivacy },
          ". By using Peaktime you also agree to the ",
          { text: "YouTube Terms of Service", href: LINKS.youtubeTerms },
          ".",
        ],
        [
          "Peaktime never accesses your YouTube or Google account. Our server stores only public information about the mixes in our library (such as video IDs, titles, durations, and view counts) and refreshes or deletes it at least every 30 days.",
        ],
      ],
    },
    {
      heading: "Notifications",
      paragraphs: [
        [
          "If you turn on notifications, your browser asks for permission. Notifications are created on your device when a phase ends; nothing is sent through our server.",
        ],
      ],
    },
    {
      heading: "Changes and contact",
      paragraphs: [["If this policy changes, we will update this page and the date below."], contact],
    },
  ],
};

export const terms: LegalPageCopy = {
  title: "Terms of Use",
  intro: ["By using Peaktime, you agree to these terms."],
  sections: [
    {
      heading: "YouTube",
      paragraphs: [
        [
          "Peaktime plays music through YouTube API Services. By using Peaktime, you agree to be bound by the ",
          { text: "YouTube Terms of Service", href: LINKS.youtubeTerms },
          ". YouTube's handling of data is described in the ",
          { text: "Google Privacy Policy", href: LINKS.googlePrivacy },
          ".",
        ],
      ],
    },
    {
      heading: "Using Peaktime",
      paragraphs: [
        [
          "Peaktime is free to use for personal focus sessions. Do not use it to download, record, or extract audio or video from YouTube, or to interfere with YouTube's player or its ads.",
        ],
        [
          "Mixes, titles, and channel names belong to their creators. A mix may become unavailable at any time if it is removed or restricted on YouTube.",
        ],
      ],
    },
    {
      heading: "Rights holders",
      paragraphs: [
        [
          "If you own the rights to a mix and would like it removed from Peaktime, contact us and we will remove it from our library promptly. This does not affect the video on YouTube itself.",
        ],
      ],
    },
    {
      heading: "No warranty",
      paragraphs: [
        [
          "Peaktime is provided “as is”, without warranties of any kind. We may change or discontinue features at any time. To the extent permitted by law, we are not liable for any loss arising from your use of Peaktime.",
        ],
      ],
    },
    {
      heading: "Changes and contact",
      paragraphs: [["If these terms change, we will update this page and the date below."], contact],
    },
  ],
};
