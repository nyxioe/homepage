/*
 * Everything personal lives here. Edit freely; the page redraws itself from this file.
 * Content below is C Ji's own. Design based on xinrui-z.github.io by Xinrui Zhou (MIT).
 */
window.SITE = {
  name: 'C Ji',
  github: 'nyxioe',
  updated: 'Jan 2027', // shown on the Now box and in the footer

  // Footer and contact. Leave a value empty to hide it.
  links: {
    email: '',
    linkedin: '',
    x: '',
  },

  // The Visitors page. Leave `endpoint` empty to show made-up sample data
  // instead, with nothing sent anywhere.
  visitors: {
    endpoint: '',
  },

  // The sky over the front page shows the weather here right now, from Open-Meteo (free, no key).
  // Each visitor's browser asks for it, sending only these city-level coordinates.
  // Remove it to turn the sky off. Preview any sky with ?weather=rain
  // (or drizzle, heavy-rain, snow, heavy-snow, storm, fog, cloudy, overcast, clear-night).
  weather: { place: 'Beijing', lat: 39.90, lon: 116.41 },

  // The Now box on the front page: [label, text]. Refresh it every month or two.
  now: [
    ['Reading', '《万历的紫禁城》, by 徐腾'],
    ['Watching', '2026 秋季档收官，2027 冬季新番开播在即'],
    ['Cooking', '地中海风味一周菜单，一人份'],
    ['Podcast', '动漫播客第 7 集：年末终章周，每周一更新'],
    ['Blogging', '次元手记海盐蓝新装，《2027 年了》已发布'],
  ],

  // The portrait card at the top of the front page. 64 × 64, "#" = ink, "." = paper.
  // A pixel cat, drawn for this page.
  avatar: {
    title: 'Cat Cat',
    alt: 'Pixel-art cat face',
    rows: [
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................#...............................#...............',
      '................#...............................#...............',
      '................##.............................##...............',
      '...............####...........................####..............',
      '...............##.#...........................#.##..............',
      '...............##.##.........................##.##..............',
      '..............###..##.......................##..###.............',
      '..............###...##.....................##...###.............',
      '.............####....#.....................#....####............',
      '.............###.....##...................##.....###............',
      '.............###......##.................##......###............',
      '............####.......#........#........#.......####...........',
      '............####........#.#############.#........####...........',
      '............###.#################################.###...........',
      '...........###########################################..........',
      '...........########.#########################.########..........',
      '..........#.......#############################.......#.........',
      '.................###############################................',
      '................#################################...............',
      '...............###################################..............',
      '...............###################################..............',
      '..............#####################################.............',
      '.............#######################################............',
      '.............###########.###############.###########............',
      '.............##########...#############...##########............',
      '............##########.....###########.....##########...........',
      '............##########.....###########.....##########...........',
      '............#########...#...#########...#...#########...........',
      '............##########.....###########.....##########...........',
      '............##########.....###########.....##########...........',
      '...........############...#############...############..........',
      '............############.###############.############...........',
      '....########################################################....',
      '............#########################################...........',
      '............#########################################...........',
      '............#########################################...........',
      '.............#######################################............',
      '.............#######################################............',
      '....########################################################....',
      '..............#####################################.............',
      '...............###################################..............',
      '...............###################################..............',
      '................#################################...............',
      '.................###############################................',
      '..................#############################.................',
      '....................#########################...................',
      '.....................#######################....................',
      '.......................###################......................',
      '..........................#############.........................',
      '................................#...............................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
    ],
  },

  // No walker: the little figure is left out on this page.

  // `original` is the Chinese title, shown under the English one.
  reading: [
    { title: 'The Forbidden City of Wanli', original: '万历的紫禁城', author: '徐腾', note: 'Currently reading. Still looking for a proper ebook edition.' },
  ],

  kitchen: {
    dishes: ['香草烤三文鱼', '橄榄油煎鳕鱼', '香煎海鲈鱼', '蒜香橄榄油大虾', '番茄海鲜汤', '鹰嘴豆番茄菠菜炖', '柠檬橄榄炖鸡'],
    pastries: ['全麦面包', '皮塔饼'],
    filled: [],
    favoriteFilling: '',
  },
};

/*
 * The timeline on the front page, and the Chapters page.
 * - Time runs left to right, from `start` to today.
 * - Each chapter (`limbs`) is a bar from `start` to `end` ('now' keeps it open).
 *   Its leaves are the small ticks above the bar. `more` links the chapter to a page.
 * - `page` is how the chapter reads on the Chapters page (newest first):
 *   `label` and `title` form the heading, `when` sits under it, then `text`, then an optional
 *   `list` of [when, text] rows.
 * - Vines are long-running habits, drawn as dashed lines under the axis. They began before
 *   `start`, so they run off the left edge.
 * - Marks are personal bests, pinned to a habit line on the day they happened.
 */
window.LIFE = {
  start: '2026-11-01',

  limbs: [
    {
      key: 'podcast', name: 'Anime podcast', start: '2026-11-01', end: 'now', span: 'Nov 2026 – now', more: '#/work',
      blurb: 'A weekly Chinese anime podcast, 5–15 minutes, every Monday morning.',
      page: {
        label: '2026–now', title: 'A weekly anime podcast', when: 'Nov 2026 – now',
        text: 'A weekly Chinese anime podcast, 5–15 minutes, out every Monday at 09:00. Hosted with Alex; I host as Cat Cat.',
        list: [
          ['Nov 2026', 'Pilot: 《2026秋季新番：续作大年》'],
          ['30 Nov 2026', 'Episode 3: Fool Night and the JOJO finale batch'],
          ['7 Dec 2026', 'Episode 4: the JOJO batch, three topics in one'],
          ['14 Dec 2026', 'Episode 5: 跨年排播战'],
          ['21 Dec 2026', 'Episode 6: Jump Festa 把 2027 排满了'],
          ['28 Dec 2026', 'Episode 7: 年末终章周'],
        ],
      },
      leaves: [
        { title: 'Pilot episode', year: 'Nov 2026', text: '《2026秋季新番：续作大年》, the first try.' },
        { title: 'Episode 3', year: '30 Nov 2026', text: 'Fool Night, all 12 episodes at once, and the JOJO finale batch.' },
        { title: 'Episode 4', year: '7 Dec 2026', text: 'Three topics folded into one episode.' },
        { title: 'Episode 7', year: '28 Dec 2026', text: '年末终章周 — the year-end finales.' },
      ],
    },
    {
      key: 'blog', name: 'Anime blog', start: '2026-12-08', end: 'now', span: 'Dec 2026 – now', more: '#/work',
      blurb: '次元手记 — 记录番剧与生活. An anime blog at blog.nyxel.me.',
      page: {
        label: '2026–now', title: '次元手记', when: 'Dec 2026 – now',
        text: 'An anime blog: 记录番剧与生活. Built on Astro, sea-salt blue since late December, with a weekly broadcast page, podcast notes, and Waline comments.',
        list: [
          ['8 Dec 2026', 'Blog launched as 次元手记 on Astro'],
          ['9 Dec 2026', 'Personal homepage went live at i.nyxel.me'],
          ['10 Dec 2026', 'Bangumi broadcast page, on the public Bangumi API'],
          ['11 Dec 2026', '《药屋少女的呢喃：热评里的猫猫，和我的看法》 published'],
          ['15 Dec 2026', '《初雪即暴雪：北京的雪，和古人笔下的雪》 published'],
          ['30 Dec 2026', 'Sea-salt blue visual rework, pink retired'],
          ['1 Jan 2027', '《2027 年了》 published'],
        ],
      },
      leaves: [
        { title: 'Blog launch', year: '8 Dec 2026', text: '次元手记 went live at blog.nyxel.me.' },
        { title: 'Bangumi page', year: '10 Dec 2026', text: 'A weekly broadcast page using the public Bangumi API, no account needed.' },
        { title: '药屋 article', year: '11 Dec 2026', text: 'Hot comments on 药屋少女的呢喃, plus my own take.' },
        { title: 'Sea-salt rework', year: '30 Dec 2026', text: 'The blog went sea-salt blue; snowflakes in the footer.' },
        { title: '2027 年了', year: '1 Jan 2027', text: 'A New Year note to open 2027.' },
      ],
    },
  ],

  vines: [
    { label: 'anime', title: 'Anime', text: 'Watching season by season, and keeping a tracker of what airs when.' },
    { label: 'cooking', title: 'Cooking', text: 'One person, mostly Mediterranean: olive oil, fish several times a week, legumes, little red meat.' },
    { label: 'hamster', title: 'Hamster', text: 'A golden hamster, 200+ days and counting. Food by the bag, nest washed weekly.' },
  ],

  // Personal bests. `vine` is the label of the habit line the mark sits on.
  marks: [],

  // Listed at the bottom of the Chapters page.
  awards: [],
};
