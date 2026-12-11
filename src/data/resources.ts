export interface Resource {
  title: string;
  url: string;
  desc: string;
  org: string;
  internal?: boolean;
}

export const resourceGroups: { id: string; title: string; intro: string; items: Resource[] }[] = [
  {
    id: 'official-sources',
    title: 'Official legislative and regulatory sources',
    intro: 'Where the official record lives. Our tracker cites these directly.',
    items: [
      { title: 'Congress.gov', url: 'https://www.congress.gov/', org: 'Library of Congress', desc: 'Bill text, status, sponsors, cosponsors, committee actions and summaries for every bill in Congress.' },
      { title: 'GovInfo', url: 'https://www.govinfo.gov/', org: 'U.S. Government Publishing Office', desc: 'Authenticated bill texts, the Congressional Record, public laws and bulk bill-status data.' },
      { title: 'Federal Register', url: 'https://www.federalregister.gov/', org: 'Office of the Federal Register', desc: 'Executive orders, proposed and final agency rules, and notices, published daily.' },
      { title: 'Regulations.gov', url: 'https://www.regulations.gov/', org: 'General Services Administration', desc: 'Read proposed federal rules and submit public comments to agencies.' },
      { title: 'Presidential actions', url: 'https://www.whitehouse.gov/presidential-actions/', org: 'The White House', desc: 'Executive orders, memoranda and proclamations as released by the White House.' },
      { title: 'CRS Reports', url: 'https://crsreports.congress.gov/', org: 'Congressional Research Service', desc: 'Nonpartisan research prepared for Members of Congress, including many reports on AI policy.' },
      { title: 'State legislatures', url: '/policy-tracker/state/', org: 'OSAI Defense state tracker', desc: 'Links to all 50 state legislatures’ official sites, plus the state AI bills we track.', internal: true },
    ],
  },
  {
    id: 'contact',
    title: 'Contacting your lawmakers',
    intro: 'Official directories and our own lookup tool.',
    items: [
      { title: 'Find your representatives by ZIP', url: '/take-action/find-your-representatives/', org: 'OSAI Defense', desc: 'U.S. representative, senators and state legislative districts, built from official House, Senate and Census data.', internal: true },
      { title: 'Find your representative', url: 'https://www.house.gov/representatives/find-your-representative', org: 'U.S. House of Representatives', desc: 'The House’s own lookup by ZIP code and address.' },
      { title: 'Contacting U.S. senators', url: 'https://www.senate.gov/senators/senators-contact.htm', org: 'U.S. Senate', desc: 'Official phone numbers, offices and contact forms for every senator.' },
      { title: 'Find your elected officials', url: 'https://www.usa.gov/elected-officials', org: 'USAGov', desc: 'Federal, state and local officials, with guidance on how to contact them.' },
      { title: 'Campaign scripts and talking points', url: '/campaigns/', org: 'OSAI Defense', desc: 'Phone scripts, email language and shareable graphics for active campaigns.', internal: true },
    ],
  },
  {
    id: 'definitions',
    title: 'Definitions and key reports',
    intro: 'Primary documents worth reading in full.',
    items: [
      { title: 'The Open Source Definition', url: 'https://opensource.org/osd', org: 'Open Source Initiative', desc: 'The long-standing definition of open-source software licenses.' },
      { title: 'The Open Source AI Definition 1.0', url: 'https://opensource.org/ai/open-source-ai-definition', org: 'Open Source Initiative', desc: 'What it takes for an AI system to count as open source: weights, code and data information.' },
      {
        title: 'Dual-Use Foundation Models with Widely Available Model Weights',
        url: 'https://www.ntia.gov/issues/artificial-intelligence/open-model-weights-report',
        org: 'NTIA, U.S. Department of Commerce (July 2024)',
        desc: 'The federal government’s review of the risks and benefits of open-weight models, informed by 332 public comments.',
      },
      { title: 'Artificial intelligence at NIST', url: 'https://www.nist.gov/artificial-intelligence', org: 'National Institute of Standards and Technology', desc: 'NIST’s AI standards, risk-management framework and evaluation work.' },
    ],
  },
  {
    id: 'data',
    title: 'Open data for builders and researchers',
    intro: 'The public data feeds behind our tracker. Build your own tools.',
    items: [
      { title: 'Congress.gov API', url: 'https://api.congress.gov/', org: 'Library of Congress', desc: 'Programmatic access to bills, actions, members and committees.' },
      { title: 'GovInfo bulk data', url: 'https://www.govinfo.gov/bulkdata', org: 'U.S. Government Publishing Office', desc: 'Bill status XML and bill texts in bulk.' },
      { title: 'Federal Register API', url: 'https://www.federalregister.gov/developers/documentation/api/v1', org: 'Office of the Federal Register', desc: 'Search executive orders, rules and notices.' },
      { title: 'Regulations.gov API', url: 'https://open.gsa.gov/api/regulationsgov/', org: 'General Services Administration', desc: 'Dockets, documents and public comments.' },
      { title: 'OSAI Defense site source code', url: 'https://github.com/OSAIDefense/www', org: 'GitHub', desc: 'This website is open source. Read how the tracker and lookup work.' },
    ],
  },
];

export const glossary: { term: string; def: string; see?: string }[] = [
  { term: 'Artificial intelligence (AI)', def: 'Computer systems that perform tasks that normally take human judgment, such as understanding language, recognizing images or making predictions. Laws define it in different, sometimes very broad, ways.' },
  { term: 'Foundation model', def: 'A large AI model trained on broad data that can be adapted to many tasks, such as writing, coding or analysis. Most chatbots and AI assistants are built on one.' },
  { term: 'Frontier model', def: 'A term for the most capable AI models at a given time. Several laws define it by training compute, most often more than 10²⁶ operations.' },
  { term: 'Model weights', def: 'The learned numbers inside an AI model. Whoever has the weights can run the model.', see: 'open-weight-model' },
  { term: 'Open-weight model', def: 'An AI model whose weights are published for anyone to download and run. Its license may still restrict some uses, and training data and code are often not released.' },
  { term: 'Open-source software', def: 'Software whose license lets anyone use, study, modify and share it, including commercially, as defined by the Open Source Initiative.' },
  { term: 'Open-source AI', def: 'Under the OSI’s Open Source AI Definition 1.0, an AI system that grants the freedoms to use, study, modify and share it, and releases its weights, full code, and detailed data information. A stricter standard than open weights.' },
  { term: 'Closed model', def: 'A model whose weights are kept private. It is available only through its maker’s products or API, on the maker’s terms.' },
  { term: 'API (application programming interface)', def: 'A way for software to talk to other software. Closed AI models are usually sold as API access, priced per use.' },
  { term: 'Inference', def: 'Running a trained model to produce an answer. Every AI response costs inference computing, paid by someone.' },
  { term: 'Token', def: 'A small chunk of text, roughly part of a word, that AI models read and write. API prices are usually quoted per million tokens.' },
  { term: 'Training', def: 'The computing-intensive process of building a model from data. Training compute is the main measure some laws use to decide which models they cover.' },
  { term: 'Compute', def: 'The processing power used to train or run AI, usually on specialized chips in data centers. Access to compute is a major factor in who can build AI.' },
  { term: 'FLOP / operations threshold', def: 'A count of the mathematical operations used to train a model. Laws such as California SB 53 and New York’s RAISE Act use a threshold of more than 10²⁶ operations.' },
  { term: 'Fine-tuning', def: 'Further training an existing model on new data to specialize it, for example for medical notes or legal documents. Open weights make fine-tuning possible for anyone.' },
  { term: 'Developer vs. deployer', def: 'A developer builds or substantially modifies an AI system; a deployer puts it to use, for example a business using it to make decisions. Good laws assign duties to whichever party actually controls the risk.' },
  { term: 'Deploy / release', def: 'How a law defines making a model available. Whether "deploy" includes publishing weights decides whether open-weight developers are covered.' },
  { term: 'Licensing regime', def: 'A rule requiring government permission before developing or releasing a model. Licensing tends to favor large incumbents who can afford the process.' },
  { term: 'Preemption', def: 'When a federal law overrides state laws on the same subject. Federal AI preemption could replace a patchwork of state laws with one national standard, for better or worse depending on that standard.' },
  { term: 'Regulatory capture', def: 'When the industries being regulated end up shaping the rules in their own favor, often by raising barriers for smaller competitors.' },
  { term: 'Regulatory sandbox', def: 'A program that lets companies test new products under temporary, supervised relief from certain rules.' },
  { term: 'Algorithmic discrimination', def: 'Unlawful differential treatment of people caused by an automated system, for example in hiring, lending or housing. The focus of several state AI laws, including Colorado’s.' },
  { term: 'NAIRR', def: 'The National Artificial Intelligence Research Resource, a proposed national program to give researchers and students access to AI computing, data and tools.' },
  { term: 'Chapter amendment', def: 'A follow-up bill, common in New York, that changes a newly signed law before it takes effect, often as part of a deal with the governor.' },
];
