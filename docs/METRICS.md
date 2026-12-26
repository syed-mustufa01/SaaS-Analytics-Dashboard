# How the figures are calculated

Every figure comes from stored orders, transactions and subscriptions through the aggregation pipelines in `backend/src/services/metrics.service.ts`. Money is stored in whole cents. Days begin and end in the time zone of the organization.

| Figure | Definition |
|---|---|
| **Gross revenue** | All successful charges in the period |
| **Refunds** | All refunds, on the day they were paid out |
| **Net revenue** | Gross revenue minus refunds |
| **Revenue growth** | (net revenue now − before) ÷ net revenue before. "Before" is the period of the same length just ahead. Empty when there is nothing to compare with |
| **MRR** | The monthly value of all paying subscriptions. A yearly price counts as one twelfth. Trials count as zero |
| **ARR** | MRR × 12 |
| **MRR movement** | New, expansion, reactivation, contraction and churn, each stored as an event when it happens. MRR at any past moment is the sum of all events until then |
| **Active subscriptions** | Subscriptions that have started paying and are not canceled |
| **Customer churn rate** | Paying customers at the start of the period who had left by its end ÷ paying customers at the start |
| **Retention rate** | 1 − churn rate |
| **Revenue per customer (ARPU)** | MRR ÷ paying customers |
| **Lifetime value (CLV)** | Revenue per customer ÷ average monthly churn of the last six complete months. Empty without churn |
| **Total sales** | Totals of paid orders by the day they were placed, before refunds |
| **Average order value** | Total sales ÷ paid orders |
| **Cohorts** | Customers grouped by the month they first paid, and the share still paying after each month |
| **Forecast** | A straight line through the net revenue of complete months (at least four). The range is one standard deviation. It knows nothing about seasons |

Two rules avoid common mistakes:

- **Somebody who changes plans, or leaves and returns, is one customer**, not one lost and one new.
- **Orders and revenue answer different questions.** Sales pages count an order on the day it was placed. Revenue pages count money on the day it moved. The two can differ for the same period.

Currencies are not converted. All records of an organization are in its one currency.
