// Everything the site says lives in this file. Edit here; the layout follows.

export type PartId = 'bloom' | 'ksm' | 'kube' | 'market' | 'portal';

export interface Project {
  id: PartId;
  title: string;
  summary: string;
  result: string;
  details: string[];
  stack: string;
  links: {label: string; href: string}[];
}

export const PERSON = {
  name: 'Hem Tilva',
  intro:
    'I study computer science at IIT Gandhinagar and build low-level systems: kernels, compact data structures, and software that repairs itself.',
  hint: 'Every part on this board is a project you can operate. Scroll to follow the traces.',
};

export const PROJECTS: Project[] = [
  {
    id: 'bloom',
    title: 'Learned Bloom filter',
    summary:
      'A Bloom filter answers “have I seen this before?” in very little memory. I put a small trained model in front of one, with inference written in C++, so it needs even less.',
    result: '71% less memory on 450,000 URLs, at 3.2 to 3.4 million queries a second.',
    details: [
      'Logistic regression is trained in Python, then evaluated natively in C++ with no copying between the two.',
      'A custom rolling hash extracts 3-grams and 4-grams as each URL is read.',
      'Anything the model misses goes to a standard filter, so there are still no false negatives.',
      'The cost is latency: about 3.5 times the plain filter.',
    ],
    stack: 'C++, Python, Pybind11',
    links: [{label: 'Source', href: 'https://github.com/hemtilva/learnedBloomFilter'}],
  },
  {
    id: 'ksm',
    title: 'Page merging in xv6',
    summary:
      'Processes often hold identical pages of memory. I taught the xv6 kernel to find them, keep one shared copy, and quietly split it again when someone writes.',
    result: 'Modelled on Linux KSM and built for xv6’s RISC-V paging.',
    details: [
      'Candidates are matched by hash, then confirmed byte by byte before any merge.',
      'Write access is revoked and the contents checked again, so a concurrent write cannot slip through.',
      'A reserved page-table bit marks shared pages; the trap handler makes the private copy.',
      'Each physical frame is reference counted, and freed only when nobody uses it.',
    ],
    stack: 'C, xv6, RISC-V',
    links: [{label: 'Source', href: 'https://github.com/hemtilva/xv6-KSM'}],
  },
  {
    id: 'kube',
    title: 'Self-healing Kubernetes',
    summary:
      'An agent that watches a three-node Raspberry Pi cluster. When pods stop reaching each other it works out which layer broke, applies a safe fix, and checks that the app answers again.',
    result: 'Labelled 42 of 42 test runs correctly and healed 30 of 33 injected faults.',
    details: [
      'Covers ten faults, from DNS and selector mistakes to blocked VXLAN traffic and MTU black holes.',
      'If a fix does not help, it is undone. If the cause is unclear, it goes to a person.',
      'Made no changes in all nine runs where it should have left the cluster alone.',
      'Built with a team of five.',
    ],
    stack: 'Python, k3s, Raspberry Pi 5',
    links: [{label: 'Source', href: 'https://github.com/hemtilva/KuberSelfHeal'}],
  },
  {
    id: 'market',
    title: 'Weaponizing the watchdog',
    summary:
      'Marketplaces flag sellers who price far above the average. I studied how a learning agent can abuse that rule: drop its own price, drag the average down, and get honest rivals banned.',
    result: 'One learner went from 0.10 to 1.31 profit per period by framing its rivals.',
    details: [
      'An exact best-response solver confirms the attack is optimal under the mean rule.',
      'Comparing against the median, or capping prices, makes honest pricing optimal again.',
      'A deep Q-network finds the same attack, in markets of up to ten sellers.',
    ],
    stack: 'Python, Q-learning, DQN',
    links: [{label: 'Source and paper', href: 'https://github.com/hemtilva/WeaponzingWatchdog'}],
  },
  {
    id: 'portal',
    title: 'Academic doubt portal',
    summary:
      'A place for students to ask course questions. Professors answer directly or hand a question to a teaching assistant, and can see which topics people struggle with.',
    result: 'Live now, with separate views for students, professors and TAs.',
    details: [
      'Students can attach images and documents to a question.',
      'TAs see only the questions assigned to them.',
      'TAs reply in a one-to-one chat with the student.',
    ],
    stack: 'JavaScript, SQL, REST API',
    links: [
      {label: 'Open the portal', href: 'https://acadportal.vercel.app/'},
      {label: 'Source', href: 'https://github.com/hemtilva/Academic_Portal'},
    ],
  },
];

export const ABOUT = {
  title: 'The processor',
  text: 'I like the layer where software meets the machine, where a design choice shows up as bytes, cycles or page faults.',
  facts: [
    ['Upcoming internships', 'D. E. Shaw & Co. and Graviton'],
    ['Studying', 'B.Tech. in Computer Science and Engineering, IIT Gandhinagar, 2024 to present'],
    ['CPI', '9.34 out of 10'],
    ['Awards', 'Dean’s List, Semester I, 2025–26'],
    ['Competing', 'IICPC Regionalist'],
  ],
};

export const CONTACT = {
  title: 'Plug in',
  text: 'Working on something close to the metal, or want to talk about any of these projects? Write to me.',
  email: 'hemytilva@gmail.com',
  links: [
    {label: 'GitHub', href: 'https://github.com/hemtilva'},
    {label: 'LinkedIn', href: 'https://www.linkedin.com/in/hemtilva/'},
  ],
};
