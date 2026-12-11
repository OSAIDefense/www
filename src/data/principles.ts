export const fourPillars = [
  {
    key: 'prices',
    title: 'Competition Keeps Prices Down',
    body: 'Open-weight models give businesses and developers alternatives to expensive proprietary AI platforms. Competition creates pricing pressure, reduces dependency, and expands consumer choice.',
    detail:
      'When anyone can host, tune or resell an openly available model, a closed provider can no longer set prices alone. The same dynamic made web servers, databases and operating systems affordable for everyone: open software set a floor that proprietary vendors had to beat.',
    icon: 'price',
  },
  {
    key: 'permission',
    title: 'Innovation Shouldn’t Require Permission',
    body: 'Open technology enables independent developers, startups, universities, and businesses to build on existing advances rather than needing permission from a small number of gatekeepers.',
    detail:
      'A developer building on a closed API works under someone else’s terms of service, pricing changes and product roadmap. A developer building on open weights can inspect the model, adapt it, run it on their own hardware and keep building even if a vendor changes course.',
    icon: 'key',
  },
  {
    key: 'hands',
    title: 'AI Belongs in Everyone’s Hands',
    body: 'Powerful AI should be accessible to small businesses, independent creators, students, researchers, and people who cannot afford premium enterprise services.',
    detail:
      'Open models can run on a local server, a laptop or a rented machine, so a rural clinic, a two-person shop or a high-school robotics team can use capable AI without an enterprise contract and without sending sensitive data to a third party.',
    icon: 'hands',
  },
  {
    key: 'power',
    title: 'Prevent Dangerous Concentration of Power',
    body: 'An AI ecosystem dominated by a handful of companies creates economic dependencies and concentrates influence over technology that will increasingly shape society.',
    detail:
      'Infrastructure that everyone depends on should not answer to a few boardrooms. Openness spreads capability, scrutiny and bargaining power across many hands, which is how a free economy keeps any single actor honest.',
    icon: 'balance',
  },
] as const;

export const policyPrinciples = [
  {
    n: 1,
    title: 'Protect the right to develop and distribute open-weight AI models.',
    body: 'Publishing model weights is publishing knowledge. Rules should target harmful uses and conduct, not the act of sharing a model with the public.',
  },
  {
    n: 2,
    title: 'Preserve open-source software development.',
    body: 'Open-source maintainers, many of them volunteers, should not inherit liability or compliance duties designed for the largest commercial deployers.',
  },
  {
    n: 3,
    title: 'Protect independent developers and small businesses from disproportionate regulatory burdens.',
    body: 'Compliance costs that a trillion-dollar company absorbs easily can end a startup. Obligations should scale with real risk and with the resources of whoever bears them.',
  },
  {
    n: 4,
    title: 'Promote competition and prevent anticompetitive market concentration.',
    body: 'Antitrust and procurement policy should keep the AI market contestable: interoperable, portable and open to new entrants at every layer from chips to applications.',
  },
  {
    n: 5,
    title: 'Support sensible, evidence-based AI safety policy.',
    body: 'Real risks deserve real answers. We support safety measures grounded in measured evidence, targeted at demonstrated harms and designed with technical experts, including the open research community.',
  },
  {
    n: 6,
    title: 'Promote transparency and accountability in government AI policymaking.',
    body: 'Who drafted a rule, who lobbied for it and what evidence supports it should be public. AI policy made behind closed doors invites capture.',
  },
  {
    n: 7,
    title: 'Prevent regulatory capture and ensure incumbent companies do not dictate the rules governing their future competitors.',
    body: 'When the companies with the most to gain from limiting competition write the rules, the public loses. Lawmakers should hear from startups, researchers, open-source communities and ordinary users, not only from incumbents.',
  },
  {
    n: 8,
    title: 'Preserve America’s leadership in open innovation.',
    body: 'America led the internet, open-source software and modern AI research by keeping its doors open to builders. Restricting open development at home would cede that ground, not secure it.',
  },
] as const;
