/** Everything here is invented. The .example domains are reserved and belong to nobody. */
import type { OrgRole } from '../config/permissions.js';
import type { Currency } from '../utils/money.js';

export interface ProductFixture {
  name: string;
  sku: string;
  category: string;
  price: number;
  annualPrice?: number;
  description: string;
}
export interface OrganizationFixture {
  key: string;
  name: string;
  industry: string;
  country: string;
  timezone: string;
  currency: Currency;
  plan: 'starter' | 'professional' | 'enterprise';
  interval: 'month' | 'year';
  billing: 'active' | 'past_due' | 'trialing' | 'switched';
  months: number;
  customers: number;
  sales: number;
  markets: [string, number][];
  products: ProductFixture[];
  team: { name: string; email: string; role: OrgRole; jobTitle: string }[];
}

export const SUPER_ADMIN = { name: 'Morgan Ellery', email: 'superadmin@tessaly.example', jobTitle: 'Platform operations' };

export const ORGANIZATIONS: OrganizationFixture[] = [
  {
    key: 'halcyon',
    name: 'Halcyon Supply Co.',
    industry: 'Workspace equipment',
    country: 'US',
    timezone: 'America/New_York',
    currency: 'USD',
    plan: 'enterprise',
    interval: 'month',
    billing: 'active',
    months: 13,
    customers: 84,
    sales: 240,
    markets: [['US', 42], ['CA', 14], ['GB', 12], ['DE', 10], ['AU', 8], ['NL', 6], ['SG', 4], ['FR', 4]],
    products: [
      { name: 'Oak standing desk', sku: 'DSK-OAK-01', category: 'Furniture', price: 64_900, description: 'Height-adjustable desk with a solid oak top.' },
      { name: 'Mesh task chair', sku: 'CHR-MSH-02', category: 'Furniture', price: 38_900, description: 'Ergonomic chair with lumbar support.' },
      { name: 'Linear desk lamp', sku: 'LMP-LIN-03', category: 'Lighting', price: 12_900, description: 'Dimmable lamp with adjustable color temperature.' },
      { name: 'Monitor arm', sku: 'ACC-ARM-04', category: 'Accessories', price: 14_900, description: 'Gas-spring arm for screens up to 32 inches.' },
      { name: 'Felt desk pad', sku: 'ACC-PAD-05', category: 'Accessories', price: 4_900, description: 'Wool felt pad with a cork base.' },
      { name: 'Care Basic', sku: 'SUB-CARE-B', category: 'Service plans', price: 2_900, annualPrice: 29_000, description: 'Extended warranty and priority support.' },
      { name: 'Care Plus', sku: 'SUB-CARE-P', category: 'Service plans', price: 7_900, annualPrice: 79_000, description: 'Warranty, yearly maintenance and replacements.' },
      { name: 'Office Fleet', sku: 'SUB-FLEET', category: 'Service plans', price: 19_900, annualPrice: 199_000, description: 'Managed equipment for whole offices.' },
    ],
    team: [
      { name: 'Olivia Hartmann', email: 'owner@halcyon.example', role: 'org_admin', jobTitle: 'Chief operating officer' },
      { name: 'Daniel Osei', email: 'analyst@halcyon.example', role: 'analyst', jobTitle: 'Revenue analyst' },
      { name: 'Priya Raman', email: 'viewer@halcyon.example', role: 'viewer', jobTitle: 'Marketing lead' },
      { name: 'Lucas Ferreira', email: 'lucas@halcyon.example', role: 'org_admin', jobTitle: 'Head of finance' },
      { name: 'Hannah Lindqvist', email: 'hannah@halcyon.example', role: 'analyst', jobTitle: 'Data analyst' },
      { name: 'Marcus Bell', email: 'marcus@halcyon.example', role: 'analyst', jobTitle: 'Sales operations' },
      { name: 'Yuki Tanabe', email: 'yuki@halcyon.example', role: 'viewer', jobTitle: 'Product manager' },
      { name: 'Sofia Marchetti', email: 'sofia@halcyon.example', role: 'viewer', jobTitle: 'Customer success' },
      { name: 'Ben Achterberg', email: 'ben@halcyon.example', role: 'viewer', jobTitle: 'Logistics' },
    ],
  },
  {
    key: 'fernhill',
    name: 'Fernhill Outdoor',
    industry: 'Outdoor equipment',
    country: 'DE',
    timezone: 'Europe/Berlin',
    currency: 'EUR',
    plan: 'professional',
    interval: 'year',
    billing: 'active',
    months: 12,
    customers: 32,
    sales: 70,
    markets: [['DE', 50], ['AT', 18], ['CH', 14], ['NL', 10], ['DK', 8]],
    products: [
      { name: 'Ridge 40 backpack', sku: 'BAG-40', category: 'Packs', price: 15_900, description: 'Hiking pack with a ventilated back.' },
      { name: 'Two-person tent', sku: 'TNT-2P', category: 'Shelter', price: 34_900, description: 'Three-season tent, 2.1 kg.' },
      { name: 'Trail Club', sku: 'CLUB', category: 'Membership', price: 1_200, annualPrice: 12_000, description: 'Repairs, rentals and guided tours.' },
    ],
    team: [
      { name: 'Katrin Vogel', email: 'katrin@fernhill.example', role: 'org_admin', jobTitle: 'Founder' },
      { name: 'Emil Sørensen', email: 'emil@fernhill.example', role: 'analyst', jobTitle: 'Controller' },
      { name: 'Lea Brandt', email: 'lea@fernhill.example', role: 'analyst', jobTitle: 'Buying' },
      { name: 'Jonas Keller', email: 'jonas@fernhill.example', role: 'viewer', jobTitle: 'Store manager' },
      { name: 'Mira Novak', email: 'mira@fernhill.example', role: 'viewer', jobTitle: 'Content' },
    ],
  },
  {
    key: 'kestrel',
    name: 'Kestrel Fitness',
    industry: 'Health and fitness',
    country: 'GB',
    timezone: 'Europe/London',
    currency: 'GBP',
    plan: 'professional',
    interval: 'month',
    billing: 'past_due',
    months: 11,
    customers: 30,
    sales: 70,
    markets: [['GB', 80], ['IE', 20]],
    products: [
      { name: 'Personal training block', sku: 'PT-10', category: 'Coaching', price: 42_000, description: 'Ten one-to-one sessions.' },
      { name: 'Body composition scan', sku: 'SCAN', category: 'Assessment', price: 4_500, description: 'Scan with a written report.' },
      { name: 'All-access membership', sku: 'MEM-ALL', category: 'Membership', price: 5_900, annualPrice: 59_000, description: 'Every class at every studio.' },
    ],
    team: [
      { name: 'Aisha Rahman', email: 'aisha@kestrel.example', role: 'org_admin', jobTitle: 'Managing director' },
      { name: 'Tom Whitlock', email: 'tom@kestrel.example', role: 'org_admin', jobTitle: 'Operations' },
      { name: 'Grace Okonkwo', email: 'grace@kestrel.example', role: 'analyst', jobTitle: 'Finance' },
      { name: 'Rhys Morgan', email: 'rhys@kestrel.example', role: 'viewer', jobTitle: 'Studio lead' },
      { name: 'Ella Byrne', email: 'ella@kestrel.example', role: 'viewer', jobTitle: 'Studio lead' },
    ],
  },
  {
    key: 'brightloom',
    name: 'Brightloom Learning',
    industry: 'Education',
    country: 'PK',
    timezone: 'Asia/Karachi',
    currency: 'PKR',
    plan: 'professional',
    interval: 'month',
    billing: 'trialing',
    months: 10,
    customers: 30,
    sales: 65,
    markets: [['PK', 70], ['AE', 18], ['SA', 12]],
    products: [
      { name: 'Data skills bootcamp', sku: 'BOOT-DATA', category: 'Courses', price: 4_500_000, description: 'Eight weeks, live online.' },
      { name: 'Exam preparation pack', sku: 'EXAM', category: 'Materials', price: 650_000, description: 'Workbooks and practice tests.' },
      { name: 'Learner subscription', sku: 'LEARN', category: 'Subscriptions', price: 250_000, annualPrice: 2_500_000, description: 'The full course library.' },
    ],
    team: [
      { name: 'Hamza Qureshi', email: 'hamza@brightloom.example', role: 'org_admin', jobTitle: 'Founder' },
      { name: 'Zainab Malik', email: 'zainab@brightloom.example', role: 'analyst', jobTitle: 'Growth' },
      { name: 'Bilal Ansari', email: 'bilal@brightloom.example', role: 'analyst', jobTitle: 'Finance' },
      { name: 'Noor Siddiqui', email: 'noor@brightloom.example', role: 'viewer', jobTitle: 'Course lead' },
      { name: 'Usman Tariq', email: 'usman@brightloom.example', role: 'viewer', jobTitle: 'Support' },
    ],
  },
  {
    key: 'papertrail',
    name: 'Papertrail Books',
    industry: 'Books and stationery',
    country: 'CA',
    timezone: 'America/Toronto',
    currency: 'CAD',
    plan: 'starter',
    interval: 'month',
    billing: 'switched',
    months: 12,
    customers: 24,
    sales: 55,
    markets: [['CA', 74], ['US', 26]],
    products: [
      { name: 'Hardcover bundle', sku: 'BND-HC', category: 'Books', price: 8_900, description: 'Three hardcovers picked by our staff.' },
      { name: 'Fountain pen set', sku: 'PEN-SET', category: 'Stationery', price: 6_400, description: 'Pen, converter and two inks.' },
      { name: 'Book of the month', sku: 'BOTM', category: 'Membership', price: 2_400, annualPrice: 24_000, description: 'A new book every month.' },
    ],
    team: [{ name: 'Nora Beaumont', email: 'nora@papertrail.example', role: 'org_admin', jobTitle: 'Owner' }],
  },
];

export const FIRST_NAMES = ['Amelia', 'Noah', 'Isla', 'Mateo', 'Freya', 'Adrian', 'Leila', 'Oscar', 'Camila', 'Felix', 'Ingrid', 'Rafael', 'Maya', 'Henrik', 'Clara', 'Omar', 'Sienna', 'Theo', 'Anika', 'Julian', 'Paula', 'Kenji', 'Elena', 'Victor', 'Salma', 'Hugo', 'Nadia', 'Simon', 'Tessa', 'Arjun', 'Beatriz', 'Caleb', 'Dina', 'Erik', 'Farah', 'Gavin', 'Helena', 'Imran', 'Jana', 'Karim'];
export const LAST_NAMES = ['Abbott', 'Bergström', 'Castillo', 'Dawson', 'Eriksen', 'Fontaine', 'Greer', 'Haddad', 'Iversen', 'Jensen', 'Kowalski', 'Lambert', 'Moreau', 'Nakamura', 'Olsen', 'Pereira', 'Quinn', 'Rossi', 'Schmidt', 'Tran', 'Ueda', 'Vance', 'Weber', 'Yilmaz', 'Zeller', 'Ashford', 'Blake', 'Cho', 'Dubois', 'Ellison'];
export const COMPANY_FIRST = ['Alder', 'Birch', 'Cobalt', 'Delta', 'Ember', 'Fathom', 'Granite', 'Harbor', 'Indigo', 'Juniper', 'Keystone', 'Lantern', 'Meridian', 'North Pier', 'Orchard', 'Pinecrest', 'Quarry', 'Riverbend', 'Summit', 'Tidewater', 'Umber', 'Vista', 'Willow', 'Yarrow'];
export const COMPANY_LAST = ['Studio', 'Partners', 'Works', 'Labs', 'Group', 'Collective', 'Architects', 'Logistics', 'Digital', 'Consulting'];
export const NOTES = [
  'Prefers invoices on the first of the month.',
  'Asked about volume pricing for a second location.',
  'Main contact is on leave until next month. Write to the office address.',
  'Interested in moving to the annual plan at renewal.',
  'Had a delivery problem in the spring. Resolved with a partial refund.',
  'Happy to be asked for product feedback.',
];
export const FAILURE_REASONS = ['Insufficient funds', 'Card expired', 'Card declined by the bank', 'Authentication not completed'];
export const CANCEL_REASONS = ['Too expensive', 'No longer needed', 'Switched to another provider', 'Closing the business', 'Missing features'];
