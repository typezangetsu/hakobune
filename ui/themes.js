/* The themes that come with Hakobune, in the same CSS format as themes of your own (see theme.js): each could be written, or
   copied and changed, in New theme. The first is the one a new install starts with. Hakobune and Cyberpunk take the colours of
   hollow.men. */
const BUILT_THEMES = [
  { id: "hakobune", css: `/* @name: Hakobune */
:root {
  --background: #07060d;
  --foreground: #eef0ff;
  --card: #0e0c17;
  --sidebar: #07060d;
  --primary: #a5b4ff;
  --primary-foreground: #07060d;
  --muted: rgba(160, 170, 255, .07);
  --muted-foreground: #bcc3ea;
  --accent: rgba(160, 170, 255, .13);
  --border: rgba(160, 170, 255, .26);
  --destructive: #ff5c7c;
  --success: #3dff8a;
  --chart-1: #a5b4ff;
  --chart-2: #ff8ad8;
  --chart-3: #2ccfb4;
  --chart-4: #ffd98a;
  --chart-5: #7fb8ff;
  --radius: .375rem;
  --iris: linear-gradient(115deg, #2ef2d0, #7fb8ff, #a99bff, #ff8ad8, #ffd98a, #2ef2d0, #7fb8ff, #a99bff, #ff8ad8, #ffd98a, #2ef2d0);
}
` },
  { id: "washi", css: `/* @name: Washi */
:root {
  --background: #f5f0e6;
  --foreground: #29241f;
  --card: #fdfaf3;
  --sidebar: #f5f0e6;
  --primary: #34508f;
  --primary-foreground: #ffffff;
  --muted: rgba(70, 55, 35, .06);
  --muted-foreground: #645a4e;
  --accent: rgba(70, 55, 35, .1);
  --border: rgba(70, 55, 35, .24);
  --destructive: #b3261e;
  --success: #2f6b3a;
  --chart-1: #34508f;
  --chart-2: #b04a2f;
  --chart-3: #2f7d74;
  --chart-4: #a87412;
  --chart-5: #7d4a86;
  --radius: .375rem;
  --iris: linear-gradient(115deg, #1f6b66, #34508f, #6a4490, #a8324f, #96560c, #1f6b66, #34508f, #6a4490, #a8324f, #96560c, #1f6b66);
}
` },
  { id: "sumi", css: `/* @name: Sumi */
:root {
  --background: #0c0d10;
  --foreground: #ece9e2;
  --card: #16181c;
  --sidebar: #0c0d10;
  --primary: #7fa6f2;
  --primary-foreground: #080d1a;
  --muted: rgba(236, 233, 226, .06);
  --muted-foreground: #aca9a1;
  --accent: rgba(236, 233, 226, .1);
  --border: rgba(236, 233, 226, .16);
  --destructive: #f4776b;
  --success: #6bcb7f;
  --chart-1: #a98ff0;
  --chart-2: #7fa6f2;
  --chart-3: #6bcb7f;
  --chart-4: #e3a53c;
  --chart-5: #f4776b;
  --radius: .375rem;
  --iris: linear-gradient(115deg, #7fa6f2, #b5caf7, #ece9e2, #b5caf7, #7fa6f2, #b5caf7, #ece9e2, #b5caf7, #7fa6f2);
}
` },
  { id: "yoru", css: `/* @name: Yoru */
:root {
  --background: #232b3b;
  --foreground: #e9eef8;
  --card: #2d374a;
  --sidebar: #232b3b;
  --primary: #7dabfa;
  --primary-foreground: #0b1528;
  --muted: rgba(140, 172, 236, .09);
  --muted-foreground: #a9b8d1;
  --accent: rgba(140, 172, 236, .16);
  --border: rgba(140, 172, 236, .28);
  --destructive: #ff7f8e;
  --success: #63d6a4;
  --chart-1: #b592ff;
  --chart-2: #7dabfa;
  --chart-3: #63d6a4;
  --chart-4: #efb95a;
  --chart-5: #ff7f8e;
  --radius: .375rem;
  --iris: linear-gradient(115deg, #7dabfa, #79d8ea, #98e6c0, #b9a6ff, #7dabfa, #79d8ea, #98e6c0, #b9a6ff, #7dabfa);
}
` },
  { id: "tsubaki", css: `/* @name: Tsubaki */
:root {
  --background: #11152a;
  --foreground: #f8f1f4;
  --card: #1b2040;
  --sidebar: #11152a;
  --primary: #ff6d9f;
  --primary-foreground: #22060f;
  --muted: rgba(255, 128, 170, .08);
  --muted-foreground: #c9c1d2;
  --accent: rgba(255, 109, 159, .16);
  --border: rgba(255, 138, 178, .27);
  --destructive: #ff7358;
  --success: #55c996;
  --chart-1: #ff6d9f;
  --chart-2: #57b6ee;
  --chart-3: #a277ea;
  --chart-4: #ffb6cc;
  --chart-5: #cdc6dc;
  --radius: .375rem;
  --iris: linear-gradient(115deg, #ff6d9f, #ffa6c2, #bb9bff, #62c4f4, #ff6d9f, #ffa6c2, #bb9bff, #62c4f4, #ff6d9f);
}
` },
  { id: "cyberpunk", css: `/* @name: Cyberpunk */
:root {
  --background: #07050c;
  --foreground: #f3edc0;
  --card: #0e0a15;
  --sidebar: #07050c;
  --primary: #fcee0a;
  --primary-foreground: #07050c;
  --muted: #15101e;
  --muted-foreground: #a79f73;
  --accent: #1d1628;
  --border: rgba(252, 238, 10, .3);
  --ring: #ff2bd6;
  --destructive: #ff3b5c;
  --success: #3dff8a;
  --chart-1: #fcee0a;
  --chart-2: #ff2bd6;
  --chart-3: #7fe9ff;
  --chart-4: #3dff8a;
  --chart-5: #ffb020;
  --radius: 0px;
  --iris: linear-gradient(115deg, #fcee0a, #ffb020, #ff5fdf, #7fe9ff, #fcee0a, #ffb020, #ff5fdf, #7fe9ff, #fcee0a);
}
` }
];
