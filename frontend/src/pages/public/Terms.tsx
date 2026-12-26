import { Legal } from './Legal';

export default function Terms() {
  return (
    <Legal
      title="Terms of service"
      sections={[
        ['The agreement', <p key="a">These terms apply between [company name] and the organization that uses Tessaly. Whoever registers an organization confirms that they may do so on its behalf.</p>],
        ['Accounts', <p key="b">Keep your password to yourself and give each person an account of their own. Administrators decide who joins an organization and what each member may do.</p>],
        ['Trial and plans', <p key="c">A trial ends by itself and costs nothing. Paid plans renew each month or year until they are canceled. A cancellation takes effect at the end of the period that was paid. [Refund policy.]</p>],
        ['Prices', <p key="d">The prices on the pricing page apply per organization, [with or without tax]. We announce changes at least [number] days before they apply to you.</p>],
        ['Your data', <p key="e">Your records stay yours. You allow us to store and process them so that the service works. You are responsible for being allowed to record them.</p>],
        ['Fair use', <p key="f">Do not use the service for anything illegal, do not try to get around its limits or its security, and do not disturb other customers.</p>],
        ['Estimates', <p key="g">Forecasts are estimates based on past records. They are no promise and no financial advice. Check important decisions against your accounting.</p>],
        ['Availability and liability', <p key="h">[Service level.] [Limits of liability under the law that applies.]</p>],
        ['Ending the agreement', <p key="i">You can leave at any time by deleting your account. We can suspend an organization that breaks these terms or does not pay, and we say why.</p>],
        ['Law', <p key="j">[Governing law and place of jurisdiction.]</p>],
      ]}
    />
  );
}
