// Everything the site says lives in this file. Edit here; the cloth follows.

export type StopId =
  | 'hem' | 'shaw' | 'graviton' | 'iicpc' | 'deans' | 'cpi' | 'iitgn'
  | 'bloom' | 'watchdog' | 'portal' | 'kube' | 'hello';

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
    menu: 'Next',
    title: 'D. E. Shaw & Co.',
    text: 'I’ll be a software engineering intern here in the summer of 2027.',
  },
  {
    id: 'graviton',
    title: 'Graviton Research Capital',
    text: 'I’ll be a software engineering intern here for six months over the winter.',
  },
  {
    id: 'iicpc',
    menu: 'Achievements',
    title: 'IICPC Regionalist',
    text: 'I do competitive programming, and it took me to the IICPC regionals.',
  },
  {
    id: 'deans',
    title: 'Dean’s List',
    text: 'Awarded at IIT Gandhinagar for Semester I, 2025–26.',
  },
  {
    id: 'cpi',
    title: '9.34 out of 10',
    text: 'My CPI so far.',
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
    id: 'portal',
    title: 'Academic doubt portal',
    text: 'A place for students to ask course questions. Professors answer directly or hand a question to a teaching assistant, and can see which topics people struggle with.',
    result: 'Live now, with separate views for students, professors and TAs.',
    details: [
      'Students can attach images and documents to a question.',
      'TAs see only the questions assigned to them, and reply in a one-to-one chat.',
    ],
    links: [
      {label: 'Open the portal', href: 'https://acadportal.vercel.app/'},
      {label: 'Source', href: 'https://github.com/hemtilva/Academic_Portal'},
    ],
  },
  {
    id: 'kube',
    title: 'Self-healing Kubernetes',
    text: 'An agent that watches a three-node Raspberry Pi cluster. When pods stop reaching each other it works out which layer broke, applies a safe fix, and checks that the app answers again.',
    result: 'Labelled 42 of 42 test runs correctly and healed 30 of 33 injected faults.',
    details: [
      'Covers ten faults, from DNS and selector mistakes to blocked VXLAN traffic and MTU black holes.',
      'If a fix does not help, it is undone. If the cause is unclear, it goes to a person.',
      'Built with a team of five.',
    ],
    links: [{label: 'Source', href: 'https://github.com/hemtilva/KuberSelfHeal'}],
  },
  {
    id: 'hello',
    menu: 'Contact',
    title: 'Say hello',
    text: 'That’s the whole cloth. If you’d like to talk, write to me.',
    links: [
      {label: 'hemytilva@gmail.com', href: 'mailto:hemytilva@gmail.com'},
      {label: 'GitHub', href: 'https://github.com/hemtilva'},
      {label: 'LinkedIn', href: 'https://www.linkedin.com/in/hemtilva/'},
    ],
  },
];
