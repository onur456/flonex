import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, LegalGap, type LegalTocItem } from "@/components/legal/LegalDocument";
import { LEGAL_PLACEHOLDERS } from "@/components/legal/legalMeta";

export const metadata: Metadata = {
  title: "Terms of Service | Flonex",
  description:
    "The rules for using Flonex, including accounts, AI-generated content, credits, and connected services such as TikTok.",
};

const SECTIONS: LegalTocItem[] = [
  { id: "acceptance", title: "Acceptance" },
  { id: "service", title: "The service" },
  { id: "eligibility", title: "Eligibility and accounts" },
  { id: "acceptable-use", title: "Acceptable use" },
  { id: "your-content", title: "Your content and accounts" },
  { id: "third-parties", title: "Third-party integrations" },
  { id: "availability", title: "Availability and changes" },
  { id: "ip", title: "Intellectual property" },
  { id: "disclaimers", title: "Disclaimers and liability" },
  { id: "termination", title: "Termination" },
  { id: "changes", title: "Changes to these terms" },
  { id: "law", title: "Governing law" },
  { id: "contact", title: "Contact" },
];

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms of Service"
      description="These terms are a draft contract for using Flonex. They must be reviewed by counsel and completed with the operator’s legal details before you treat them as binding."
      otherHref="/privacy"
      otherLabel="Privacy Policy"
      sections={SECTIONS}
    >
      <h2 id="acceptance">1. Acceptance of the terms</h2>
      <p>
        By creating an account or using Flonex at <Link href="/">flonex.vercel.app</Link>, you agree
        to these Terms of Service and to the <Link href="/privacy">Privacy Policy</Link>. If you do
        not agree, do not use the service.
      </p>
      <p>
        The service is offered by <LegalGap>{LEGAL_PLACEHOLDERS.entity}</LegalGap> (“Flonex,” “we,”
        “us”). Until that placeholder is replaced, these terms describe the product currently hosted
        at the URL above; they are not a finished agreement.
      </p>

      <h2 id="service">2. Description of Flonex</h2>
      <p>Flonex is an AI CMO engine. Depending on your plan and credits, you may:</p>
      <ul>
        <li>upload a product photo and generate studio-style images, motion video, banners, or 3D models;</li>
        <li>save generations, edit banners, and schedule posts;</li>
        <li>connect Shopify and run simple image A/B tests on a product;</li>
        <li>connect TikTok, Instagram, or Facebook and publish media you select.</li>
      </ul>
      <p>
        Some features cost credits or require a paid plan (Free, Pro, or Scale, as shown in the
        app). Prices and credit costs displayed in the product control what you are charged through
        Stripe. We may change packs, plans, or costs; the app will show the amount before you pay.
      </p>
      <p>
        Flonex is not TikTok, Meta, Shopify, Stripe, Google, or fal.ai. Those companies provide
        their own services under their own terms.
      </p>

      <h2 id="eligibility">3. Eligibility and account responsibilities</h2>
      <p>
        You must be at least 18 years old, or the age of majority in your country if it is higher,
        and able to form a contract. You must provide accurate account information and keep your
        password and connected-account access under your control.
      </p>
      <p>
        You are responsible for activity on your Flonex account, including publishes that go out
        through a connected TikTok, Meta, or Shopify login. If you think the account is compromised,
        sign out, rotate the third-party connection, and contact{" "}
        <LegalGap>{LEGAL_PLACEHOLDERS.email}</LegalGap>.
      </p>
      <p>
        One person or business should own the account. Do not share credentials or buy, sell, or
        sublicense access except as we expressly allow.
      </p>

      <h2 id="acceptable-use">4. Acceptable use and prohibited activities</h2>
      <p>You may use Flonex only for lawful marketing and content work you have the right to do. You must not:</p>
      <ul>
        <li>upload or generate content that is illegal, infringing, or that you do not have rights to;</li>
        <li>impersonate others, or publish to an account you do not control;</li>
        <li>
          attempt to probe, scrape, overload, or reverse engineer the service, or bypass credit,
          plan, or authentication limits;
        </li>
        <li>use Flonex to send spam, malware, or deceptive advertising;</li>
        <li>
          submit personal data of children, or sensitive data of others, unless you have a lawful
          basis and the product is actually designed for that use (it is not);
        </li>
        <li>interfere with another user’s account or with TikTok, Meta, Shopify, or Stripe.</li>
      </ul>
      <p>
        We may refuse, rate-limit, or reverse an action that looks like abuse, including a publish
        or generation job.
      </p>

      <h2 id="your-content">5. Your content and connected accounts</h2>
      <p>
        You retain whatever rights you already have in files you upload and in outputs the law
        assigns to you. Flonex needs a license to host, process, transcode, display, and transmit
        that material so the product can work — including sending a public media URL to TikTok or
        another platform when you click publish.
      </p>
      <p>
        You represent that you have the rights and permissions needed for the product photos,
        logos, claims, music-free video, and social accounts you use. AI output can be wrong,
        similar to other work, or unusable on a given platform. You are responsible for reviewing
        it before you publish or sell.
      </p>
      <p>
        Uploaded and generated files may be stored at public URLs. Do not upload confidential
        material. Disconnecting a platform or deleting a generation in the app is the way to stop
        new use of that item in Flonex; copies already posted to TikTok or Shopify remain under
        those platforms’ rules.
      </p>

      <h2 id="third-parties">6. Third-party integrations, including TikTok</h2>
      <p>
        Optional connections are initiated by you. Each provider’s terms and privacy policy apply
        in addition to these terms.
      </p>
      <h3>TikTok</h3>
      <p>
        TikTok Login Kit is used so you can authorize Flonex to read basic profile information and,
        when you publish, to send media to TikTok’s posting API. TikTok may limit posting (for
        example to self-only visibility) until an app completes TikTok’s review. Flonex is not
        responsible for TikTok outages, rejected posts, token expiry, or changes to TikTok’s API or
        policies. You must comply with TikTok’s terms, community guidelines, and developer terms.
      </p>
      <h3>Meta, Shopify, payments, and AI vendors</h3>
      <p>
        Meta (Facebook/Instagram), Shopify, Stripe, Google, fal.ai, Supabase, and Vercel may process
        data or complete a job you start in Flonex. If a provider suspends your account or their
        API, the related Flonex feature may stop. Refunds for third-party fees, ads, or shop
        revenue are not provided by Flonex unless required by law.
      </p>

      <h2 id="availability">7. Availability, changes, and suspension</h2>
      <p>
        We provide Flonex on an “as available” basis. Generation models, APIs, and hosting can fail
        or change. Credits spent on a job that errors may or may not be returned, according to what
        the app actually refunds in that flow; the product is the source of truth for a given
        charge.
      </p>
      <p>
        We may modify, suspend, or discontinue features, including social publishing, if a provider
        or the law requires it, or if we reasonably believe your account is abusing the service. We
        may also refuse a generation or publish that appears to violate these terms.
      </p>

      <h2 id="ip">8. Intellectual property</h2>
      <p>
        Flonex’s name, logo, UI, and software are owned by us or our licensors. You may not copy
        the product, scrape its models, or use Flonex branding in a way that suggests partnership
        without permission.
      </p>
      <p>
        You grant Flonex a worldwide, non-exclusive license to use your uploads and generations
        solely to operate, secure, and improve the features you use (including showing them in your
        library and sending them to a platform you select). We do not claim ownership of your
        product photography.
      </p>
      <p>
        If you believe content on Flonex infringes your copyright, write to{" "}
        <LegalGap>{LEGAL_PLACEHOLDERS.email}</LegalGap> with the URL, a description of the work, and
        a statement that you are authorized to act. This is not a DMCA agent designation until that
        contact is formally appointed.
      </p>

      <h2 id="disclaimers">9. Disclaimers and limitation of liability</h2>
      <p>
        Flonex is provided “as is” and “as available,” without warranties of merchantability, fitness
        for a particular purpose, uninterrupted access, or error-free AI output, to the maximum
        extent permitted by law. We do not warrant that generated media will convert, rank, or be
        accepted by TikTok, Meta, or Shopify.
      </p>
      <p>
        To the maximum extent permitted by applicable law, Flonex and its operators will not be
        liable for indirect, incidental, special, consequential, or punitive damages, or for lost
        profits, lost data, or lost goodwill, arising from the service or from a connected platform.
      </p>
      <p>
        To the maximum extent permitted by law, our aggregate liability for claims relating to
        Flonex is limited to the greater of (a) the amounts you paid to Flonex for the service in
        the three months before the claim or (b) USD $50. Some places do not allow these limits;
        in those places, the limit is the minimum allowed.
      </p>
      <p>
        Nothing in these terms excludes liability that cannot be excluded, including liability for
        fraud or for death or personal injury caused by negligence, where that rule applies.
      </p>

      <h2 id="termination">10. Termination and account deletion</h2>
      <p>
        You may stop using Flonex at any time, disconnect third-party accounts, and delete
        generations in the library. To request full account deletion, email{" "}
        <LegalGap>{LEGAL_PLACEHOLDERS.email}</LegalGap>.
      </p>
      <p>
        We may suspend or close an account that violates these terms, that we cannot bill, or that
        a provider requires us to disable. After closure, we may delete or anonymize data as
        described in the Privacy Policy, subject to legal retention.
      </p>
      <p>
        Unused credits have no cash value except where law requires otherwise. Paid subscriptions
        are managed through Stripe; cancellation timing follows the Stripe subscription on the
        account.
      </p>

      <h2 id="changes">11. Changes to the terms</h2>
      <p>
        We may update these terms by posting a new version on this page and changing the “Last
        updated” date. If a change is material, we will try to provide additional notice where we
        have a practical way to do so (for example an in-app banner or email, once a contact
        address is in place). Continued use after the update constitutes acceptance, unless
        applicable law says otherwise.
      </p>

      <h2 id="law">12. Governing law and dispute resolution</h2>
      <p>
        These terms are governed by the laws of <LegalGap>{LEGAL_PLACEHOLDERS.law}</LegalGap>,
        excluding conflict-of-law rules, except where mandatory consumer law in your country says
        otherwise.
      </p>
      <p>
        Courts of <LegalGap>{LEGAL_PLACEHOLDERS.venue}</LegalGap> will have jurisdiction over
        disputes, except that you may bring a qualifying consumer claim in your home courts where
        the law gives you that right. Optional arbitration or small-claims procedures are not
        defined in this draft.
      </p>
      <p>
        Before filing a claim, please write to <LegalGap>{LEGAL_PLACEHOLDERS.email}</LegalGap> and
        allow 30 days to try to resolve the issue.
      </p>

      <h2 id="contact">13. Contact</h2>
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
        Related: <Link href="/privacy">Privacy Policy</Link> · <Link href="/">Flonex home</Link>
      </p>
    </LegalDocument>
  );
}
