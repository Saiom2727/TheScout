import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'What The Scout collects, why, who can see it and how to delete it.',
}

/** Where people send privacy requests. Must be a mailbox that is read. */
const CONTACT_EMAIL = 'thescouttfootball@gmail.com'
const UPDATED = '26 December 2026'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-2xl font-extrabold uppercase">{title}</h2>
      {children}
    </section>
  )
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="ml-5 flex list-disc flex-col gap-1.5 marker:text-ink/40">{children}</ul>
}

/** Public: anyone (and Google's sign-in review) can read it without an account. */
export default function PrivacyPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10 leading-relaxed sm:px-6 [&_a]:font-semibold [&_a]:underline [&_a]:underline-offset-2">
      <header className="flex flex-col gap-2">
        <p className="font-display text-sm font-bold uppercase tracking-[0.25em] text-ink/65">The Scout</p>
        <h1 className="font-display text-5xl font-extrabold uppercase italic leading-none tracking-tight">
          Privacy Policy
        </h1>
        <p className="text-sm text-ink/65">Last updated {UPDATED}</p>
        <p className="mt-2">
          The Scout (<Link href="/">thescout.in</Link>) is a website and app for grassroots football: player
          profiles, teams, tournaments, live scores and match photos. This page explains what we collect, why,
          who can see it, and the choices you have. We have tried to keep it short and plain.
        </p>
      </header>

      <Section title="What we collect">
        <List>
          <li>
            <strong>Account:</strong> your email address and a password (stored only as a secure hash). If you
            sign in with Google, we receive your Google email address, name and profile picture.
          </li>
          <li>
            <strong>Profile:</strong> your display name, handle, roles (such as player or coach), photo and
            the football details you add. Your date of birth is collected once to check you are old enough and
            is never shown to other people.
          </li>
          <li>
            <strong>Football activity:</strong> the teams you join or run, tournaments you enter or organise,
            matches, goals, assists, cards and the stats built from them.
          </li>
          <li>
            <strong>Photos you upload:</strong> your profile photo, team and tournament logos, and match and
            tournament photos with their captions.
          </li>
          <li>
            <strong>Contact details you give a tournament:</strong> when you ask to join a tournament, the
            contact name and phone number you enter.
          </li>
          <li>
            <strong>Posts and messages:</strong> if you use the feed or direct messages.
          </li>
          <li>
            <strong>Technical data:</strong> our host and database providers log basic request data such as IP
            address, device and browser type, to keep the service running and secure. We log errors without
            personal details.
          </li>
        </List>
      </Section>

      <Section title="Who can see it">
        <List>
          <li>
            <strong>Public:</strong> your name, handle, photo, roles, teams, match results and stats, and any
            photos you post on a public team, match or tournament page. Treat these as visible to anyone,
            including people without an account.
          </li>
          <li>
            <strong>Only you:</strong> your email address and date of birth.
          </li>
          <li>
            <strong>Tournament organisers:</strong> the contact name and phone number in a join request you
            send them.
          </li>
          <li>
            <strong>The people in a conversation:</strong> direct messages.
          </li>
        </List>
      </Section>

      <Section title="How we use it">
        <List>
          <li>To create your account, sign you in and keep your account secure.</li>
          <li>
            To run the service: teams, fixtures, scoring, tables, awards, share cards and notifications.
          </li>
          <li>To send emails you need, such as sign-up confirmation and password reset.</li>
          <li>To fix problems, prevent abuse and improve the app.</li>
        </List>
        <p>
          We do not sell your personal data, and we do not show advertising or use third-party advertising or
          analytics trackers.
        </p>
      </Section>

      <Section title="Sign in with Google">
        <p>
          If you choose “Continue with Google”, Google tells us your email address, name and profile picture.
          We use them only to create and sign in to your account. We do not ask for access to your Gmail,
          contacts, Drive, calendar or any other Google data, and we do not share what Google sends us with
          anyone else. You can still sign in with email and password instead.
        </p>
      </Section>

      <Section title="Who handles data for us">
        <p>
          We use a small number of providers to run The Scout. They process data only to provide their service
          to us:
        </p>
        <List>
          <li>
            <strong>Supabase</strong>: database, sign-in and file storage for photos.
          </li>
          <li>
            <strong>Vercel</strong>: hosting and delivery of the website.
          </li>
          <li>
            <strong>Google</strong>: “Continue with Google” sign-in.
          </li>
          <li>
            <strong>GoDaddy</strong>: our domain name.
          </li>
        </List>
        <p>
          These providers may store data in data centres outside your country. We may also share information
          if the law requires it.
        </p>
      </Section>

      <Section title="Cookies and local storage">
        <p>
          We use a cookie to keep you signed in. Your browser also stores your light or dark theme choice, and
          the installed app keeps a cache so pages open offline. We do not use advertising cookies.
        </p>
      </Section>

      <Section title="How long we keep it">
        <p>
          We keep your data while your account is open. You can ask us to delete your account at any time (see
          below). Match results and stats that other people’s records depend on, for example a match both
          teams confirmed, may be kept without your name where we can. Backups are removed on the providers’
          normal schedule.
        </p>
      </Section>

      <Section title="Your choices">
        <p>
          You can edit your profile and photo in <Link href="/settings">Settings</Link>, change your password,
          remove photos you uploaded, and leave teams and tournaments. You can also ask us to:
        </p>
        <List>
          <li>send you a copy of the data we hold about you,</li>
          <li>correct anything that is wrong,</li>
          <li>delete your account and personal data.</li>
        </List>
        <p>
          Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> from the address on your account and
          we will reply within 30 days. You may also have rights under the data protection law where you live,
          including India’s Digital Personal Data Protection Act, 2023, and you can complain to the authority
          there.
        </p>
      </Section>

      <Section title="Age">
        <p>
          The Scout is for people who meet the minimum age shown when you create your profile. If you believe
          someone below that age has an account, tell us and we will remove it.
        </p>
      </Section>

      <Section title="Security">
        <p>
          Connections are encrypted, passwords are hashed, and the database only lets each person read or
          change the data they are allowed to. No online service is perfectly secure, so please use a strong,
          unique password.
        </p>
      </Section>

      <Section title="Changes">
        <p>
          If we change this policy we will update the date above and, for important changes, tell you in the
          app or by email.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions about privacy? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </Section>
    </div>
  )
}
