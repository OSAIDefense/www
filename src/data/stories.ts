/**
 * Illustrative composite scenarios. These are NOT real people and must
 * always render with the "Illustrative scenario" label.
 */
export interface Story {
  slug: string;
  name: string;
  role: string;
  sector: string;
  setting: string;
  wants: string[];
  open: string;
  closed: string;
  accent: string;
  glyph: 'cart' | 'wrench' | 'utensils' | 'code' | 'book' | 'sprout' | 'gear' | 'cap' | 'pulse';
}

export const stories: Story[] = [
  {
    slug: 'debbie',
    name: 'Debbie',
    role: 'The Grocery Store Clerk',
    sector: 'Retail',
    setting:
      'Debbie works at a neighborhood grocery store. Her employer wants to introduce AI for inventory management, scheduling, customer service, and administrative work.',
    wants: ['Inventory and reordering', 'Shift scheduling', 'Customer questions', 'Back-office paperwork'],
    open: 'If affordable open AI tools are available, independent software developers can build solutions for small grocery stores without expensive enterprise contracts.',
    closed: 'If the market is controlled by a handful of closed providers, Debbie’s employer has fewer choices and less negotiating power.',
    accent: '#1f5fff',
    glyph: 'cart',
  },
  {
    slug: 'jack',
    name: 'Jack',
    role: 'The Independent Plumber',
    sector: 'Trades',
    setting:
      'Jack owns a small plumbing business. He wants an AI assistant that can answer customer calls, prepare estimates, schedule appointments, manage invoices, and help his employees.',
    wants: ['Answering calls after hours', 'Estimates and invoices', 'Scheduling', 'Training new hires'],
    open: 'Open models allow independent developers to build affordable tools for businesses like Jack’s.',
    closed: 'Closed, expensive AI ecosystems could make these tools less accessible and put smaller businesses at a disadvantage.',
    accent: '#c4362b',
    glyph: 'wrench',
  },
  {
    slug: 'maria',
    name: 'Maria',
    role: 'The Restaurant Owner',
    sector: 'Hospitality',
    setting:
      'Maria operates a family-owned restaurant. She wants AI to help with inventory, purchasing, payroll administration, marketing, and customer communication.',
    wants: ['Inventory and purchasing', 'Payroll administration', 'Marketing', 'Customer messages and reviews'],
    open: 'Competing tools built on open models give Maria real options at prices that fit a restaurant’s margins.',
    closed: 'She shouldn’t need a massive technology budget to benefit from artificial intelligence.',
    accent: '#a86a00',
    glyph: 'utensils',
  },
  {
    slug: 'david',
    name: 'David',
    role: 'The Independent Developer',
    sector: 'Software',
    setting:
      'David has an idea for a new AI product. He wants to build a company, but his business depends on API pricing and access controlled by a handful of providers.',
    wants: ['Predictable costs', 'Control over model behavior', 'Freedom to ship', 'A business no vendor can switch off'],
    open: 'Open-weight models give him the ability to run models independently, optimize costs, customize behavior, and compete.',
    closed: 'One pricing change or policy update from his provider could erase his margins or his product overnight.',
    accent: '#1d7a4e',
    glyph: 'code',
  },
  {
    slug: 'angela',
    name: 'Angela',
    role: 'The Public-School Teacher',
    sector: 'Education',
    setting:
      'Angela teaches eighth-grade science in a district with a tight budget. She wants AI that helps her differentiate lessons, give faster feedback and support students who are learning English.',
    wants: ['Lesson differentiation', 'Feedback on student writing', 'Translation support', 'Student data kept in the district'],
    open: 'An open model running on district-controlled infrastructure can serve every classroom without per-seat fees and without student data leaving the district.',
    closed: 'Per-student subscriptions priced for wealthy districts could widen the gap between schools that can pay and schools that cannot.',
    accent: '#5a3fb0',
    glyph: 'book',
  },
  {
    slug: 'ray',
    name: 'Ray',
    role: 'The Family Farmer',
    sector: 'Agriculture',
    setting:
      'Ray farms corn and soybeans with his daughter. He wants AI to help read crop imagery, plan planting, track equipment maintenance and handle grant and insurance paperwork.',
    wants: ['Crop and soil analysis', 'Equipment maintenance', 'Paperwork', 'Tools that work with patchy rural internet'],
    open: 'Open models can run locally on a farm computer, working even when the connection drops, and local co-ops can tune them for regional crops.',
    closed: 'If every tool requires a constant connection to a distant provider, rural operators get worse service at higher prices.',
    accent: '#3e7d2a',
    glyph: 'sprout',
  },
  {
    slug: 'tom',
    name: 'Tom',
    role: 'The Small Manufacturer',
    sector: 'Manufacturing',
    setting:
      'Tom runs a 40-person machine shop that supplies parts to larger manufacturers. He wants AI to catch defects, forecast demand and help his team write quotes faster.',
    wants: ['Quality inspection', 'Quoting', 'Demand forecasting', 'Protecting customer designs'],
    open: 'With open models, Tom can keep proprietary customer drawings on his own servers while still using modern AI.',
    closed: 'If his only options require uploading confidential designs to a third party, he may have to choose between AI and his customers’ trust.',
    accent: '#2a4470',
    glyph: 'gear',
  },
  {
    slug: 'priya',
    name: 'Priya',
    role: 'The Computer-Science Student',
    sector: 'Students',
    setting:
      'Priya is a community-college student who wants to understand how AI actually works, not just how to call someone else’s product.',
    wants: ['Hands-on learning', 'Inspecting real models', 'Affordable experiments', 'A path into the industry'],
    open: 'Open-weight models let her study, fine-tune and experiment with the same kinds of systems used in industry, on hardware she can afford.',
    closed: 'If capable models are only available behind paid APIs, the next generation of builders learns to be customers instead of creators.',
    accent: '#1749cc',
    glyph: 'cap',
  },
  {
    slug: 'marcus',
    name: 'Marcus',
    role: 'The Healthcare Entrepreneur',
    sector: 'Healthcare',
    setting:
      'Marcus is a nurse who started a company to help small rural clinics with intake, documentation and patient follow-up.',
    wants: ['Clinical documentation', 'Patient follow-up', 'Privacy compliance', 'Costs a small clinic can bear'],
    open: 'Open models can be deployed inside a clinic’s own secure environment, which can simplify protecting patient privacy.',
    closed: 'If he must route patient information through a few large providers, compliance gets harder and costs climb for the clinics that can least afford it.',
    accent: '#b23a7a',
    glyph: 'pulse',
  },
];
