// Everything the site says lives in this file. Edit here; the bag follows.

export type StopId =
  | 'hem' | 'shaw' | 'graviton' | 'iicpc' | 'inter' | 'deans' | 'iitgn'
  | 'bloom' | 'watchdog' | 'hello';

export interface Stop {
  id: StopId;
  /** Shown in the top menu when set */
  menu?: string;
  title: string;
  text: string;
  /** The one line worth remembering */
  result?: string;
  details?: string[];
  links?: {label: string; href: string}[];
}

export const STOPS: Stop[] = [
  {
    id: 'hem',
    title: 'Hem Tilva',
    text: 'Computer science student at IIT Gandhinagar. Scroll, and follow the thread.',
  },
  {
    id: 'shaw',
    menu: 'Experience',
    title: 'D. E. Shaw & Co.',
    text: 'I’ll be a software engineering intern here in the summer of 2027.',
  },
  {
    id: 'graviton',
    title: 'Graviton Research Capital',
    text: 'I’ll be a software engineering intern here for six months in winter 2027.',
  },
  {
    id: 'iicpc',
    menu: 'Achievements',
    title: 'IICPC Regionalist',
    text: 'I do competitive programming, and it took me to the IICPC regionals.',
  },
  {
    id: 'inter',
    title: 'Inter IIT silver',
    text: 'Our team won silver at Inter IIT Tech Meet 14.0 with Viewport, a puzzle game where platforms that line up on screen really do connect.',
    links: [{label: 'The game', href: 'https://github.com/Digis-Studios/gd-inter-iit-25'}],
  },
  {
    id: 'deans',
    title: 'Dean’s List',
    text: 'Awarded at IIT Gandhinagar for Semester I, 2025–26. My CPI so far is 9.34 out of 10.',
  },
  {
    id: 'iitgn',
    menu: 'About',
    title: 'IIT Gandhinagar',
    text: 'I have been studying for a B.Tech. in Computer Science and Engineering here since 2024. I like the layer where software meets the machine, where a design choice shows up as bytes, cycles or page faults.',
  },
  {
    id: 'bloom',
    menu: 'Projects',
    title: 'Learned Bloom filter',
    text: 'A Bloom filter answers “have I seen this before?” in very little memory. I put a small trained model in front of one so it needs even less.',
    result: '71% less memory on 450,000 URLs, at over 3 million queries a second.',
    details: [
      'Logistic regression is trained in Python, then evaluated natively in C++ with no copying between the two.',
      'Anything the model misses goes to a standard filter, so there are still no false negatives.',
      'The cost is latency: about 3.5 times the plain filter.',
    ],
    links: [{label: 'Source', href: 'https://github.com/hemtilva/learnedBloomFilter'}],
  },
  {
    id: 'watchdog',
    title: 'Weaponizing the watchdog',
    text: 'Marketplaces flag sellers who price far above the average. I studied how a learning agent can abuse that rule: drop its own price, drag the average down, and get honest rivals banned.',
    result: 'One learner went from 0.10 to 1.31 profit per period by framing its rivals.',
    details: [
      'An exact best-response solver confirms the attack is optimal under the mean rule.',
      'Comparing against the median, or capping prices, makes honest pricing optimal again.',
      'A deep Q-network finds the same attack, in markets of up to ten sellers.',
    ],
    links: [{label: 'Source and paper', href: 'https://github.com/hemtilva/WeaponzingWatchdog'}],
  },
  {
    id: 'hello',
    menu: 'Contact',
    title: 'Say hello',
    text: 'That’s everything I carry. If you’d like to talk, write to me.',
    links: [
      {label: 'hemytilva@gmail.com', href: 'mailto:hemytilva@gmail.com'},
      {label: 'GitHub', href: 'https://github.com/hemtilva'},
      {label: 'LinkedIn', href: 'https://www.linkedin.com/in/hemtilva/'},
    ],
  },
];
