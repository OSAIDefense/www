/**
 * Plain-English first, technical second. Each answer carries a claim
 * label so readers can tell facts from arguments.
 */
export type ClaimKind = 'fact' | 'research' | 'argument' | 'prediction' | 'hypothetical' | 'position';

export interface Explainer {
  id: string;
  q: string;
  short: string;
  plain: { kind: ClaimKind; text: string }[];
  technical?: string;
  sources?: { label: string; url: string }[];
}

export const SOURCES = {
  osd: { label: 'Open Source Initiative, The Open Source Definition', url: 'https://opensource.org/osd' },
  osaid: { label: 'Open Source Initiative, The Open Source AI Definition 1.0', url: 'https://opensource.org/ai/open-source-ai-definition' },
  ntia: {
    label: 'NTIA, Dual-Use Foundation Models with Widely Available Model Weights (July 30, 2024)',
    url: 'https://www.ntia.gov/issues/artificial-intelligence/open-model-weights-report',
  },
};

export const explainers: Explainer[] = [
  {
    id: 'open-source-software',
    q: 'What is open-source software?',
    short: 'Software whose source code anyone may use, study, change and share.',
    plain: [
      {
        kind: 'fact',
        text: 'Open-source software is software released under a license that lets anyone use it, read how it works, change it and share it, including for commercial purposes. The Open Source Initiative maintains the most widely used definition.',
      },
      {
        kind: 'fact',
        text: 'Much of the modern internet runs on it: the Linux operating system, most web servers and many of the programming languages and databases businesses rely on every day.',
      },
    ],
    technical:
      'The Open Source Definition sets ten criteria for a license, including free redistribution, access to source code, permission for derived works, and no discrimination against persons, groups or fields of endeavor.',
    sources: [SOURCES.osd],
  },
  {
    id: 'open-weight',
    q: 'What are open-weight AI models?',
    short: 'AI models whose trained “weights” are published so anyone can download and run them.',
    plain: [
      {
        kind: 'fact',
        text: 'An AI model is, at its core, a very large set of numbers called weights. Those numbers are what the model learned during training. When a company publishes the weights, anyone can download the model and run it on their own computers instead of renting access through the company’s website or API.',
      },
      {
        kind: 'fact',
        text: 'Open-weight models can be run privately, adapted (“fine-tuned”) for a specific job and hosted by competing providers. Their licenses vary: some allow almost any use, others restrict certain commercial uses or very large companies.',
      },
    ],
    technical:
      'Weights are the learned parameters of a neural network, typically billions of floating-point values. Releasing weights enables local inference and fine-tuning. It does not by itself release the training data, the training code or the full recipe used to produce the model.',
    sources: [SOURCES.ntia],
  },
  {
    id: 'open-weight-vs-open-source',
    q: 'What is the difference between open-weight and fully open-source AI?',
    short: 'Open weights means you get the model. Open source means you get the model and the freedom and information to rebuild and change it.',
    plain: [
      {
        kind: 'fact',
        text: 'These terms are often used interchangeably, but they are not the same. An open-weight model gives you the finished model. It may come with a restrictive license, and it usually does not include the data or code used to build it.',
      },
      {
        kind: 'fact',
        text: 'Under the Open Source Initiative’s Open Source AI Definition (version 1.0, released in 2024), an AI system counts as open source only if it grants the freedoms to use, study, modify and share it, and makes available the weights, the complete code used for training and running it, and detailed enough information about the training data that a skilled person could build a substantially equivalent system.',
      },
      {
        kind: 'position',
        text: 'OSAI Defense defends both. Open weights alone already deliver competition, privacy and independence. Fully open-source AI goes further and enables deep scientific scrutiny. We use the terms precisely and expect lawmakers to do the same.',
      },
    ],
    technical:
      'In practice, “open” forms a spectrum: closed API only; weights released under a restrictive license; weights under a permissive license; and fully open source per OSAID 1.0, with weights, training and inference code, and data information.',
    sources: [SOURCES.osaid, SOURCES.osd],
  },
  {
    id: 'open-vs-closed',
    q: 'How are open models different from closed models?',
    short: 'With a closed model you rent access. With an open model you can own your copy.',
    plain: [
      {
        kind: 'fact',
        text: 'A closed model is only available through its maker’s app or API. You send your data to the company, they run the model, and they set the price, the rules and the features. They can change any of these at any time.',
      },
      {
        kind: 'fact',
        text: 'An open-weight model can be downloaded. You can run it on your own hardware or pick from many hosting companies, keep your data in-house, and keep using the same version for as long as you like.',
      },
      {
        kind: 'argument',
        text: 'Both kinds of models have a place. The danger comes when policy, pricing power or exclusive deals leave closed models as the only practical option.',
      },
    ],
  },
  {
    id: 'competition',
    q: 'Why does model competition matter?',
    short: 'Competition is what keeps prices fair, quality rising and any one company from setting the terms.',
    plain: [
      {
        kind: 'argument',
        text: 'When businesses can switch providers or run a model themselves, providers must compete on price, quality, privacy and service. Without that option, customers take whatever terms they are offered.',
      },
      {
        kind: 'argument',
        text: 'Open-weight models act as a competitive floor: a closed product must be worth more than the open alternative a customer could run for the cost of computing alone.',
      },
    ],
  },
  {
    id: 'inference-cost',
    q: 'What does AI inference cost?',
    short: 'Every time an AI answers a question, someone pays for the computing. That cost is called inference.',
    plain: [
      {
        kind: 'fact',
        text: '“Inference” is the work an AI model does each time it produces an answer. It runs on specialized chips in a data center or on your own computer, and it costs money in hardware, electricity and operations.',
      },
      {
        kind: 'fact',
        text: 'With a closed model, you pay the provider’s price, usually per word processed (“per token”) or per seat. With an open model, you can shop among many hosting providers or run it yourself and pay only for the computing.',
      },
      {
        kind: 'argument',
        text: 'For a small business that uses AI all day, the difference between a competitive market and a locked-in one adds up to real money every month.',
      },
    ],
  },
  {
    id: 'dependency',
    q: 'Why do open models reduce dependency on major providers?',
    short: 'Because nobody can take away a model you already have.',
    plain: [
      {
        kind: 'fact',
        text: 'Closed providers can raise prices, retire a model your product depends on, change their usage policies or suspend an account. With an open-weight model, the version you built on keeps working on hardware you choose.',
      },
      {
        kind: 'argument',
        text: 'That independence matters for businesses, for hospitals and schools that must protect sensitive data, and for the country as a whole: critical systems should not depend on a few vendors’ terms of service.',
      },
    ],
  },
  {
    id: 'commercial',
    q: 'Can open AI be commercially successful?',
    short: 'Yes. Open source is already one of the most successful business models in software.',
    plain: [
      {
        kind: 'fact',
        text: 'Companies build large businesses on open-source software by selling support, hosting, security, customization and products built on top. Linux and the broader open-source ecosystem underpin much of today’s commercial computing.',
      },
      {
        kind: 'fact',
        text: 'Several major AI developers, including large technology companies and well-funded startups in the United States and abroad, publish open-weight models while running commercial businesses.',
      },
      {
        kind: 'argument',
        text: 'Openness also creates markets: every company that hosts, fine-tunes, secures or builds applications on open models is a business that would not exist in a closed-only world.',
      },
    ],
  },
  {
    id: 'safety',
    q: 'Does open AI mean there are no safety protections?',
    short: 'No. Open models can be built and released responsibly, and openness helps researchers find and fix problems.',
    plain: [
      {
        kind: 'fact',
        text: 'Open-weight models are commonly trained with safety measures and released with usage policies, documentation and evaluations. It is also true that safeguards built into a model can be weakened by people who modify it, which is a real concern and deserves a serious answer.',
      },
      {
        kind: 'research',
        text: 'After a public comment process, the U.S. Commerce Department’s NTIA concluded in July 2024 that current evidence was not sufficient to justify restricting open-weight models, and recommended that the government actively monitor risks and be prepared to act if heightened risks emerge.',
      },
      {
        kind: 'argument',
        text: 'Openness lets thousands of independent researchers test models, publish flaws and build defenses. Many security experts consider that kind of open scrutiny a strength, not a weakness. The right response to genuine risks is targeted, evidence-based policy, not blanket restrictions on publishing models.',
      },
    ],
    sources: [SOURCES.ntia],
  },
  {
    id: 'restriction-risks',
    q: 'What are the risks of excessive restrictions on model development?',
    short: 'Higher prices, fewer competitors, less research, and power concentrated in the few companies big enough to comply.',
    plain: [
      {
        kind: 'prediction',
        text: 'Licensing regimes, pre-approval requirements or liability rules written for the largest labs would likely fall hardest on startups, universities and open-source projects, which have the least capacity to absorb compliance costs.',
      },
      {
        kind: 'prediction',
        text: 'Restricting open development in the United States would not stop it elsewhere. It would shift research, talent and influence to other countries while leaving American businesses more dependent on a few domestic incumbents.',
      },
      {
        kind: 'position',
        text: 'OSAI Defense supports rules that are proportionate to evidence of risk, focused on harmful conduct and uses, and designed so that small developers can comply.',
      },
    ],
  },
];
