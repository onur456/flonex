import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, LegalGap, type LegalTocItem } from "@/components/legal/LegalDocument";
import { LEGAL_PLACEHOLDERS } from "@/components/legal/legalMeta";

export const metadata: Metadata = {
  title: "Privacy Policy | Flonex",
  description:
    "How Flonex collects, uses, stores, and shares information when you create content and connect accounts such as TikTok.",
};

const SECTIONS: LegalTocItem[] = [
  { id: "introduction", title: "Introduction" },
  { id: "information-collected", title: "Information we collect" },
  { id: "connected-services", title: "Connected services, including TikTok" },
  { id: "how-we-use", title: "How we use information" },
  { id: "legal-bases", title: "Legal bases" },
  { id: "cookies", title: "Cookies and similar technologies" },
  { id: "sharing", title: "Sharing" },
  { id: "retention", title: "Retention and deletion" },
  { id: "rights", title: "Your rights" },
  { id: "security", title: "Security" },
  { id: "international", title: "International transfers" },
  { id: "children", title: "Children" },
  { id: "changes", title: "Changes" },
  { id: "contact", title: "Contact" },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      description="This policy explains what Flonex does with information when you use the product at flonex.vercel.app. It describes current product behavior, not a guarantee of future features."
      otherHref="/terms"
      otherLabel="Terms of Service"
      sections={SECTIONS}
    >
      <h2 id="introduction">1. Introduction and scope</h2>
      <p>
        Flonex is an AI content studio. You can generate product photos, videos, banners, and 3D
        models, then publish or schedule that media to connected stores and social accounts.
      </p>
      <p>
        This policy applies to the Flonex website and related APIs operated at{" "}
        <Link href="/">flonex.vercel.app</Link>. It covers information processed when you create an
        account, upload files, generate media, buy credits or a plan, or connect a third-party
        service.
      </p>
      <p>
        The operator of Flonex is <LegalGap>{LEGAL_PLACEHOLDERS.entity}</LegalGap>. Until that name
        is filled in, treat “Flonex,” “we,” and “us” as the party that currently hosts this
        application.
      </p>

      <h2 id="information-collected">2. Information collected</h2>
      <h3>Account information</h3>
      <p>If you register or sign in, Flonex (through Supabase Auth) processes:</p>
      <ul>
        <li>email address and password, if you create an email account;</li>
        <li>the display name you enter on sign-up, stored as profile metadata;</li>
        <li>
          Google account identifiers that Google shares during “Sign in with Google,” typically
          including name and email;
        </li>
        <li>a user ID, plan tier, and credit balance on your Flonex profile.</li>
      </ul>

      <h3>Information you choose to provide</h3>
      <ul>
        <li>product photos and other files you upload;</li>
        <li>product titles, categories, prompts, captions, and banner copy;</li>
        <li>publish destinations, schedules, and A/B-test settings;</li>
        <li>Shopify store domain when you connect a shop.</li>
      </ul>
      <p>
        Uploaded product files and many generated assets are stored in Supabase Storage and given a
        public URL so the app, and in some cases a connected platform, can fetch them. Anyone who
        has the URL may be able to open the file.
      </p>

      <h3>Billing</h3>
      <p>
        If you buy credits or a paid plan, Stripe processes payment details on Stripe’s pages. Flonex
        stores related records on your profile (for example Stripe customer or subscription
        identifiers, plan status) and a credit-purchase ledger. Flonex’s application code does not
        store full card numbers.
      </p>

      <h3>Technical information</h3>
      <p>
        Hosting and API routes necessarily receive standard request data such as IP address, user
        agent, and requested URL. Flonex does not currently include a first-party analytics, ads, or
        session-replay SDK in the application code.
      </p>

      <h2 id="connected-services">3. Connected third-party services, including TikTok</h2>
      <p>
        You choose whether to connect a platform. Flonex only requests access after you start that
        flow. Disconnecting a platform from Social Auto-Publish removes the stored connection and
        tokens for that platform in Flonex.
      </p>

      <h3>TikTok</h3>
      <p>
        Connecting TikTok uses TikTok Login Kit (Web). The current Flonex implementation requests
        the Login Kit scope <code className="text-slate-100">user.info.basic</code>. After you
        approve access, Flonex:
      </p>
      <ul>
        <li>
          reads basic profile fields TikTok returns for that scope: TikTok <code className="text-slate-100">open_id</code>,
          display name, and avatar URL;
        </li>
        <li>
          stores those profile fields on your Flonex social-account record so the app can show that
          TikTok is connected;
        </li>
        <li>
          stores the TikTok access token and refresh token on the server in a secrets table that the
          browser client is not meant to read;
        </li>
        <li>
          may set a “tiktok” flag on your Flonex profile so the product knows a social slot is in
          use.
        </li>
      </ul>
      <p>
        If you publish from Flonex to TikTok, Flonex sends TikTok a media URL that TikTok can fetch
        (PULL_FROM_URL), along with the caption or title you provide, and asks TikTok which privacy
        levels are allowed for that account. Unreviewed TikTok apps may only be allowed to post as
        visible to the creator. Flonex does not, in the current code, request TikTok access to your
        direct messages, follower lists, or browsing history.
      </p>
      <p>
        TikTok issues tokens under TikTok’s own rules. Flonex uses them to keep the connection
        working and to publish when you ask. Token lifetime is controlled by TikTok, not by this
        policy.
      </p>
      <p>
        TikTok also processes data under{" "}
        <a href="https://www.tiktok.com/legal/page/row/privacy-policy" rel="noreferrer">
          TikTok’s privacy policy
        </a>
        . Flonex does not control TikTok’s independent processing.
      </p>

      <h3>Meta (Facebook and Instagram)</h3>
      <p>
        If you connect Meta, Flonex uses Facebook Login for Business to list Pages you manage and
        any professional Instagram account linked to a Page. Flonex stores page or account
        identifiers, usernames, avatars, and tokens needed to publish content you send from Flonex.
        Scopes currently requested include Page listing and posting, plus Instagram basic profile
        and content publish permissions.
      </p>

      <h3>Shopify</h3>
      <p>
        If you connect Shopify, Flonex stores the shop domain and an access token (encrypted at rest
        in Flonex’s Shopify credential storage). Flonex can read product images and, when you start
        or apply an A/B test, update a product’s featured image. Shopify scopes currently requested
        are product read/write and file write.
      </p>

      <h3>AI and hosting processors</h3>
      <p>
        Generation and analysis send the inputs you provide (such as an image URL and prompt) to
        subprocessors that perform the work: currently Google Gemini for product analysis, captions,
        and prompt help, and fal.ai for image, video, and 3D generation. The app is hosted on Vercel.
        Auth, database, and file storage run on Supabase.
      </p>

      <h2 id="how-we-use">4. How information is used</h2>
      <p>Flonex uses the information above to:</p>
      <ul>
        <li>create and keep your account, session, credits, and plan;</li>
        <li>generate, store, list, and delete media you request;</li>
        <li>connect accounts and publish or schedule posts you initiate;</li>
        <li>run Shopify A/B tests you start and apply a winning image if you ask;</li>
        <li>process payments through Stripe;</li>
        <li>secure the service, debug failures, and prevent abuse;</li>
        <li>contact you about the account if we have a working email and a reason to write.</li>
      </ul>
      <p>
        Flonex’s application code does not currently use a marketing-pixel or advertising SDK. This
        policy does not claim that hosting logs are never used for operations.
      </p>

      <h2 id="legal-bases">5. Legal bases (where GDPR or similar law applies)</h2>
      <p>Where a legal basis is required, Flonex relies on:</p>
      <ul>
        <li>
          <strong className="font-medium text-slate-100">Contract</strong> — to provide the account,
          generations, publishing, and paid features you request;
        </li>
        <li>
          <strong className="font-medium text-slate-100">Consent</strong> — when you connect TikTok,
          Meta, Shopify, or Google, or otherwise authorize a third-party flow;
        </li>
        <li>
          <strong className="font-medium text-slate-100">Legitimate interests</strong> — keeping the
          service secure, preventing fraud, and understanding operational failures, in ways that we
          consider proportionate;
        </li>
        <li>
          <strong className="font-medium text-slate-100">Legal obligation</strong> — if we must keep
          or disclose records (for example tax or payment records processed via Stripe).
        </li>
      </ul>
      <p>
        If these bases do not match your jurisdiction, local law controls. This section is not legal
        advice.
      </p>

      <h2 id="cookies">6. Cookies, sessions, and similar technologies</h2>
      <p>From the current Flonex frontend:</p>
      <ul>
        <li>
          the signed-in session is kept by the Supabase client, which persists auth tokens in the
          browser (localStorage in this project), not in a first-party Flonex cookie jar implemented
          in our code;
        </li>
        <li>
          a checkout session id may be stored in sessionStorage so a Stripe purchase can be
          confirmed after redirect;
        </li>
        <li>
          scheduled-post drafts may be cached in localStorage as a fallback if the server calendar
          is unavailable.
        </li>
      </ul>
      <p>
        There is no first-party analytics cookie implementation in the Flonex codebase. Third
        parties you visit during Google, TikTok, Meta, Shopify, or Stripe flows may set their own
        cookies on their domains under their policies. Your browser settings control those cookies.
      </p>

      <h2 id="sharing">7. Sharing with service providers and platforms</h2>
      <p>Flonex shares information only as needed to run the product:</p>
      <ul>
        <li>Supabase — accounts, database rows, and stored files;</li>
        <li>Vercel — hosting and request logs;</li>
        <li>Stripe — checkout and subscription events;</li>
        <li>Google (Gemini and Google sign-in) — auth identity and AI requests you trigger;</li>
        <li>fal.ai — media generation jobs you trigger;</li>
        <li>TikTok, Meta, or Shopify — when you connect the account or publish to it;</li>
        <li>
          professional advisers or authorities if we are legally required, or if needed to protect
          the service (this is a standard reservation; the code does not implement extra data-broker
          sharing).
        </li>
      </ul>
      <p>
        Flonex does not, in the current product, sell personal information or run a third-party ad
        network inside the app.
      </p>

      <h2 id="retention">8. Retention and deletion</h2>
      <p>
        Flonex keeps account, generation, connection, and billing records while the account is
        active and as needed to operate credits, plans, and connected publishing. Exact automated
        deletion schedules are not defined in the application code.
      </p>
      <p>You can, in the current product:</p>
      <ul>
        <li>delete individual generations from the Generations library;</li>
        <li>disconnect TikTok, Meta, or Shopify from the relevant product screens;</li>
        <li>sign out, which clears the local session on that browser.</li>
      </ul>
      <p>
        There is no in-app “delete my entire account” control in the current interface. To request
        erasure of remaining profile, billing, or stored files, email{" "}
        <LegalGap>{LEGAL_PLACEHOLDERS.email}</LegalGap>. We may retain information we are required
        to keep (for example payment records held by Stripe) or that we need to resolve disputes or
        abuse.
      </p>
      <p>
        If you disconnect TikTok, Flonex deletes the stored TikTok connection and tokens on our
        side. TikTok may continue to hold data according to TikTok’s own retention rules.
      </p>

      <h2 id="rights">9. Your privacy rights</h2>
      <p>
        Depending on where you live, you may have rights to access, correct, delete, or export
        personal data, to withdraw consent (for example by disconnecting TikTok), to object or
        restrict certain processing, and to lodge a complaint with a supervisory authority.
      </p>
      <p>
        To exercise a right, write to <LegalGap>{LEGAL_PLACEHOLDERS.email}</LegalGap> from the email
        on your Flonex account and describe the request. We may need to verify that you control the
        account. Some data lives only with a processor (Stripe, TikTok, Google); we may need to
        point you to that provider’s tools.
      </p>

      <h2 id="security">10. Security and limitations</h2>
      <p>Flonex uses measures that match how the product is built today, including:</p>
      <ul>
        <li>HTTPS in production;</li>
        <li>server-only handling of TikTok, Meta, Shopify, and Stripe secrets;</li>
        <li>a separate server-side table for social access tokens;</li>
        <li>encryption of stored Shopify access tokens;</li>
        <li>user-scoped database access for many account rows (Supabase RLS where enabled).</li>
      </ul>
      <p>
        No method of transmission or storage is fully secure. Public media URLs, leaked tokens, or
        a compromised third-party account can expose content. Do not upload data you cannot afford
        to have fetched by a processor or by anyone who obtains the URL.
      </p>

      <h2 id="international">11. International transfers</h2>
      <p>
        Flonex is served from Vercel and uses Supabase, Stripe, Google, fal.ai, TikTok, Meta, and
        Shopify. Those providers may process data in the United States and other countries. The
        exact hosting regions used in production are not fully documented in this repository. If
        you use Flonex from the EEA, UK, or another region with transfer rules, your information may
        leave that region. Ask <LegalGap>{LEGAL_PLACEHOLDERS.email}</LegalGap> if you need a more
        specific processor list before relying on this draft.
      </p>

      <h2 id="children">12. Children’s privacy</h2>
      <p>
        Flonex is not directed at children. Do not create an account if you are under 16, or under
        13 where that is the applicable age. We do not knowingly collect personal information from
        children. If you believe a child has created an account, contact{" "}
        <LegalGap>{LEGAL_PLACEHOLDERS.email}</LegalGap> so the account can be removed.
      </p>

      <h2 id="changes">13. Changes to this policy</h2>
      <p>
        We may update this page when the product or the law changes. The “Last updated” date at the
        top will change. Continued use after an update means you are using the service under the
        revised draft, except where applicable law requires notice or consent.
      </p>

      <h2 id="contact">14. Contact</h2>
      <p>Privacy requests:</p>
      <ul>
        <li>
          Email: <LegalGap>{LEGAL_PLACEHOLDERS.email}</LegalGap>
        </li>
        <li>
          Operator: <LegalGap>{LEGAL_PLACEHOLDERS.entity}</LegalGap>
        </li>
        <li>
          Address: <LegalGap>{LEGAL_PLACEHOLDERS.address}</LegalGap>
        </li>
      </ul>
      <p>
        Related: <Link href="/terms">Terms of Service</Link> · <Link href="/">Flonex home</Link>
      </p>
    </LegalDocument>
  );
}
