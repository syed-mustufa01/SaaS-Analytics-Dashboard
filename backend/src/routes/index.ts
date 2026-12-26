import { accountEndpoints } from '../controllers/account.controller.js';
import { adminEndpoints } from '../controllers/admin.controller.js';
import { analyticsEndpoints } from '../controllers/analytics.controller.js';
import { authEndpoints } from '../controllers/auth.controller.js';
import { billingEndpoints } from '../controllers/billing.controller.js';
import { customerEndpoints, productEndpoints, saleEndpoints, subscriptionEndpoints, transactionEndpoints } from '../controllers/commerce.controller.js';
import { organizationEndpoints } from '../controllers/organization.controller.js';
import type { EndpointDefinition } from '../utils/endpoint.js';

/** Every endpoint of /api/v1. The server, the API documentation and the browser demo are all built from this list. */
export const endpoints: EndpointDefinition[] = [
  ...authEndpoints,
  ...accountEndpoints,
  ...organizationEndpoints,
  ...analyticsEndpoints,
  ...customerEndpoints,
  ...productEndpoints,
  ...saleEndpoints,
  ...transactionEndpoints,
  ...subscriptionEndpoints,
  ...billingEndpoints,
  ...adminEndpoints,
];
