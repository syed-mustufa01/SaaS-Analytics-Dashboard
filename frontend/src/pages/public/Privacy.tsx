import { Legal } from './Legal';

export default function Privacy() {
  return (
    <Legal
      title="Privacy policy"
      sections={[
        ['Who is responsible', <p key="a">[Company name], [address], [contact for privacy questions].</p>],
        [
          'What we store',
          <ul key="b" className="grid gap-1.5">
            <li>Your account: name, email address, job title, picture if you add one, and a hash of your password. The password itself is never stored.</li>
            <li>Your sessions: the browser, network address and time of each sign-in, so that you can recognize and end them.</li>
            <li>Your organization: its profile, members, and the customers, products, orders and subscriptions your team records.</li>
            <li>A log of important actions, such as changed roles and exports.</li>
            <li>Your plan, invoices and payment results. Card details go straight to Stripe and never reach our servers.</li>
          </ul>,
        ],
        ['Why we store it', <p key="c">To provide the service you signed up for, to keep accounts secure and to charge for paid plans. We do not sell data and show no advertising. [Legal basis for each purpose.]</p>],
        ['Data of your customers', <p key="d">The records your organization keeps about its own customers belong to it. We process them only on its instructions. [Data processing agreement.]</p>],
        ['Cookies', <p key="e">We use two cookies, both needed to keep you signed in. Your theme and sidebar choice stay in your browser. There are no tracking cookies.</p>],
        ['Who receives data', <p key="f">Stripe for payments, [email provider] for messages and [hosting provider] for running the service. [Locations and safeguards.]</p>],
        ['How long we keep it', <p key="g">Until you delete your account or your organization. Invoices are kept for [period required by law]. [Retention of backups.]</p>],
        ['Your rights', <p key="h">You can download your data and delete your account under Settings. For access, correction or complaints, write to [contact] or to [supervisory authority].</p>],
      ]}
    />
  );
}
