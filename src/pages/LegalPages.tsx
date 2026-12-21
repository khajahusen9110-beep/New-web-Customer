import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/ui';
import { useSession } from '../store/session';

/*
 * sndmart.in/privacy and sndmart.in/terms. Public pages: the app, the website and the Play Store
 * listing all link here.
 *
 * DRAFT: the owner must fill every value in LEGAL below (and read both texts) before this goes live.
 * A value still starting with "[" shows on the page as a visible gap.
 */
const LEGAL = {
  /** The registered business name (proprietorship / LLP / company) that runs Sndmart. */
  businessName: '[Registered business name]',
  /** Postal address of the business. */
  address: '[Registered address], Sindhanur, Karnataka, India',
  /** Grievance Officer (required in India under the IT Rules and the DPDP Act). */
  grievanceOfficer: '[Name of Grievance Officer]',
  email: 'sndmartt@gmail.com',
  whatsapp: '+91 78997 87976',
  /** Courts that handle disputes. */
  jurisdiction: '[City, e.g. Raichur / Bengaluru], Karnataka',
  lastUpdated: '[Date these terms take effect]',
  /** Business rules below: confirm or change each one. */
  minAge: '18',
  complaintWindow: '[24 hours]',
  refundTime: '[5 to 7 working days]',
  grievanceReplyTime: '[15 days]',
};

function LegalShell({ title, children }: { title: string; children: ReactNode }) {
  const isLoggedIn = useSession((s) => s.isLoggedIn);
  return (
    <div className="page">
      <PageHeader title={title} back={isLoggedIn} />
      <article className="content-pad narrow stack legal">
        <p className="muted small">Last updated: {LEGAL.lastUpdated}</p>
        {children}
        <p className="muted small">
          See also: <Link to="/privacy">Privacy Policy</Link> · <Link to="/terms">Terms of Service</Link>
        </p>
      </article>
    </div>
  );
}

const Contact = () => (
  <p>
    {LEGAL.businessName}, {LEGAL.address}. Email: <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>. WhatsApp: {LEGAL.whatsapp}.
  </p>
);

export function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy">
      <p>
        Sndmart (the Sndmart app, the website sndmart.in and shops' own websites on sndmart.in) is run by {LEGAL.businessName} ("we").
        This policy says what personal data we collect when you use Sndmart, why, who we share it with, and the choices you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> your mobile number (used to log in with a one-time code), your name, and your email if you add one.</li>
        <li><strong>Addresses and location:</strong> the delivery addresses you save, and your phone's location when you allow it, to find your city, show nearby shops and the distance to marketplace posts, and to deliver your order.</li>
        <li><strong>Orders and payments:</strong> what you order, from which shop, amounts, coupons, wallet cashback and delivery details. Online payments are handled by Razorpay; we never see or store your card, UPI PIN or bank login.</li>
        <li><strong>Marketplace:</strong> the posts, photos and videos you upload, offers and job applications you send, and, if you become a seller, the selfie video and ID proof you submit for checking. A post shows an approximate location (about 500 m), never your exact address.</li>
        <li><strong>Helper bookings:</strong> the job details, photos and contact number you give for a booking.</li>
        <li><strong>Device and usage:</strong> a notification token so we can send order updates, app crash reports, and which screens and features are used, so we can fix problems and improve Sndmart.</li>
        <li><strong>Messages and calls with us:</strong> what you send our support on WhatsApp or email. Calls between you, a shop or a delivery partner may go through a masked number so neither side sees the other's real number.</li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To create your account, take and deliver your orders, take payments and give refunds.</li>
        <li>To let shops, delivery partners and helpers do the job you asked for. They get only what they need for it, such as your name, delivery address and order.</li>
        <li>To send order updates and, if you agree, offers by notification, SMS or WhatsApp. You can turn offers off in My Account.</li>
        <li>To keep Sndmart safe: stop fraud, fake posts and misuse, and meet legal and tax duties.</li>
      </ul>

      <h2>Who we share it with</h2>
      <p>We do not sell your personal data. We share it only with:</p>
      <ul>
        <li>The shop, delivery partner or helper handling your order or booking.</li>
        <li>Service providers who run parts of Sndmart for us: Supabase (database and login), Cloudflare (website hosting), Google (Maps, Firebase notifications and crash reports), Razorpay (payments), MSG91 and Meta WhatsApp (login codes and messages), and our phone call provider.</li>
        <li>Government or police when the law requires it.</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        We keep your account data while your account is open. Order and payment records are kept for as long as tax and accounting laws
        require, even after you delete your account, but without your name or phone number.
      </p>

      <h2>Your choices and rights</h2>
      <ul>
        <li>See and correct your name, phone and addresses in My Account.</li>
        <li>Turn location, notifications and WhatsApp offers on or off at any time.</li>
        <li>Delete your account in the app or website: My Account, then Delete my account. If you can't log in, write to us and we will delete it.</li>
        <li>Ask us what data we hold about you, or raise a complaint, with the Grievance Officer below.</li>
      </ul>

      <h2>Children</h2>
      <p>Sndmart is for people aged {LEGAL.minAge} and over. We do not knowingly collect data from children.</p>

      <h2>Security</h2>
      <p>Data travels over encrypted connections, and access to it is limited to the people and systems that need it. No system is perfectly secure, so please keep your phone and login codes private.</p>

      <h2>Changes</h2>
      <p>If we change this policy we will update the date above, and tell you in the app for important changes.</p>

      <h2>Grievance Officer and contact</h2>
      <p>Grievance Officer: {LEGAL.grievanceOfficer}. We reply within {LEGAL.grievanceReplyTime}.</p>
      <Contact />
    </LegalShell>
  );
}

export function TermsPage() {
  return (
    <LegalShell title="Terms of Service">
      <p>
        These terms apply when you use Sndmart (the app, sndmart.in and shops' websites on sndmart.in), run by {LEGAL.businessName}.
        By creating an account or placing an order you agree to them.
      </p>

      <h2>What Sndmart is</h2>
      <p>
        Sndmart connects you with local shops, restaurants, delivery partners and helpers in your city. Products and food are sold by the
        shop or restaurant; we take the order, collect payment where you pay online, and arrange delivery. The Marketplace lets people
        post items, property, vehicles and jobs; deals there are between the buyer and the seller.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You must be {LEGAL.minAge} or older and use your own mobile number.</li>
        <li>Keep your login codes private. You are responsible for orders placed from your account.</li>
        <li>We may suspend an account that is used for fraud, abuse, fake orders or fake posts.</li>
      </ul>

      <h2>Orders, prices and payment</h2>
      <ul>
        <li>Prices, delivery fees and taxes are shown before you place an order. The price at checkout is the one you pay.</li>
        <li>A shop may reject or cancel an order, for example when an item is out of stock. If you paid online, you get a refund.</li>
        <li>You can pay online (through Razorpay) or by cash on delivery where it is offered. We may ask for part payment in advance or turn off cash on delivery for an account.</li>
        <li>Coupons and wallet cashback follow the conditions shown with them, can expire, and have no cash value.</li>
      </ul>

      <h2>Cancellations and refunds</h2>
      <ul>
        <li>You can cancel an order while it is still pending or confirmed, before the shop starts preparing it.</li>
        <li>If an item is missing, damaged or wrong, tell us through Help & Support within {LEGAL.complaintWindow} of delivery, with photos where you can.</li>
        <li>Approved refunds go back to the way you paid. Bank refunds usually take {LEGAL.refundTime}.</li>
      </ul>

      <h2>Delivery</h2>
      <p>Delivery times shown are estimates. Someone must be available at the address to receive the order.</p>

      <h2>Marketplace and helpers</h2>
      <ul>
        <li>Post only things you own or are allowed to offer, with true details and your own photos. Illegal, unsafe, adult and fake posts are removed.</li>
        <li>Meet in a public place, check the item before paying, and never pay in advance to someone you don't know. Sndmart is not a party to deals between buyers and sellers.</li>
        <li>Helpers are independent. Follow the booking rules shown before you book.</li>
      </ul>

      <h2>Things you must not do</h2>
      <p>Misuse Sndmart: place fake orders, abuse shops, delivery partners or helpers, copy or scrape the app or website, try to break its security, or use it for anything illegal.</p>

      <h2>Our responsibility</h2>
      <p>
        We work to keep Sndmart running and accurate, but it is offered as it is. Shops are responsible for the quality and safety of what
        they sell. Our responsibility for any order is limited to the amount you paid for that order, except where the law does not allow
        such a limit.
      </p>

      <h2>Changes and law</h2>
      <p>
        We may update these terms; the date above shows the latest version. These terms are governed by the laws of India, and courts in{' '}
        {LEGAL.jurisdiction} handle any dispute.
      </p>

      <h2>Contact</h2>
      <p>Grievance Officer: {LEGAL.grievanceOfficer}.</p>
      <Contact />
    </LegalShell>
  );
}
