# Phone test checklist: live site

Run this on **https://the-scout-two.vercel.app** before the pilot tournament. It covers what the 16 Dec check skipped: everything that needs a signed-in user.

**You need:**

- **Phone A:** Android, Chrome. Signs up as the organiser.
- **Phone B:** iPhone, Safari. Signs up as a player.
- Two real email addresses, each readable on its phone.
- About 1.5 hours with both phones in the same room.

Tick each box as you go. When something fails, write down the phone, the browser, the page and what happened, take a screenshot, and add a row to [KNOWN_ISSUES.md](../development/KNOWN_ISSUES.md).

---

## 0. Before you start (dashboards, once)

- [ ] **Supabase → Authentication → URL Configuration:** Site URL is `https://the-scout-two.vercel.app`. Redirect URLs include `https://the-scout-two.vercel.app/**`. Closes KI-105.
- [ ] **Vercel → Settings → Environment Variables (Production):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL=https://the-scout-two.vercel.app`, `NEXT_PUBLIC_FEATURE_SOCIAL=false`. Redeploy after any change: `NEXT_PUBLIC_` values are baked in at build time.
- [ ] **Vercel → Settings → Git:** note which branch is production (`main` or `v2`). The landing page should read "Your career. On the record."
- [ ] `https://the-scout-two.vercel.app/api/health` shows app and db ok.

## 1. Sign up and sign in (both phones)

- [ ] Sign up. The confirmation email arrives. Note how many minutes it took: \_\_\_\_
- [ ] The link in the email opens **the live site**, not `localhost`, and lands on onboarding.
- [ ] Onboarding rejects a birth date under 18 and accepts an adult one.
- [ ] Log out, then log in with the password.
- [ ] Forgot password: the email arrives and the link opens the reset page. The new password works.
- [ ] Only if `NEXT_PUBLIC_FEATURE_CODE_LOGIN=true`: log in with the 6-digit code from the email.
- [ ] Open a page that needs sign-in (e.g. `/settings`) in a fresh tab. It redirects to log-in and returns you there afterwards.

## 2. Profile (both phones)

- [ ] Edit name and position in Settings → Profile. The changes show on your public profile.
- [ ] Upload a profile photo, from the camera and from the gallery. It shows on the profile and in the header.
- [ ] The profile header (team-colour banner and card) fits the screen. No sideways scrolling.

## 3. Teams and invites

- [ ] **A:** create Team 1 and upload a logo.
- [ ] **A:** invite B by @handle. Suggestions appear as you type.
- [ ] **B:** the bell shows the invite **without a refresh**. Accept it. B appears in Team 1's squad.
- [ ] **B:** create Team 2 (needed as an opponent below).

## 4. Tournament (A is the organiser)

- [ ] Create a tournament. Add Team 1 and Team 2 (invite → accept on B).
- [ ] Generate fixtures. The table, the teams page and (for a knockout) the bracket all load on the phone.
- [ ] Tournament pages fit the screen width. Tables scroll inside themselves, not the whole page.

## 5. Live scoring: the most important section

- [ ] **A:** open a fixture → **Open Tap-Pad**. The screen **does not dim or lock** while you wait about 2 minutes (wake lock).
- [ ] Record a Goal with a scorer and an assist, a Goal with "No assist", an Own goal, a Pen goal, a Yellow and a Red.
- [ ] **Undo** removes only the last event.
- [ ] Double-tap Goal as fast as you can. **Only one goal** is recorded.
- [ ] **B:** has the match page open on the other phone. The score updates within about 2 seconds with no refresh.
- [ ] **A:** turn on airplane mode, record a goal, turn it off. The goal is saved once, not lost and not doubled.
- [ ] **A:** Full time → **Lock result**. The trust badge shows Verified.
- [ ] **B:** the goals and cards show in the player's profile stats and match history.
- [ ] Lock the phone mid-match and unlock it again. The Tap-Pad is still in sync.

## 6. Friendly

- [ ] **B:** Log a friendly for Team 2 against Team 1.
- [ ] **A:** gets a confirm request in the bell. Confirm it. The result shows as Confirmed on both phones.
- [ ] Log a second friendly and **Dispute** it. It shows as disputed and does not count as confirmed.

## 7. Share cards (both phones)

- [ ] From a finished match, open the share card. Try full-time and player, and both formats (9:16 and 4:5).
- [ ] Add your own photo and zoom it. It looks right on the card.
- [ ] Share to **WhatsApp** and to **Instagram Stories**. The image arrives sharp and the right way up.
- [ ] Download saves the image to the gallery or Photos.
- [ ] Scan the QR code on the card with the other phone. It opens the right page.
- [ ] Paste a match link into WhatsApp. A link preview with an image appears.

## 8. Install as an app

- [ ] **Android:** the "Install The Scout" prompt appears. Install it. The icon is on the home screen and the app opens full-screen with no browser bar.
- [ ] **iPhone:** follow the in-app guide (Safari → Share → Add to Home Screen). The icon and full-screen launch work.
- [ ] In the installed app, you stay signed in after closing and reopening it.
- [ ] Turn on airplane mode and open a page you haven't visited. The offline page shows instead of a browser error.

## 9. Look and feel

- [ ] The signed-out landing page reads well at phone width. (Not yet checked on a phone.)
- [ ] Switch dark mode on in Settings. Every page you visited above is readable.
- [ ] No page scrolls sideways. Buttons are big enough to tap with a thumb.

---

## Results

| Date | Tester | Phones | Sections passed | Issues logged |
| ---- | ------ | ------ | --------------- | ------------- |
|      |        |        |                 |               |

**Ready for the pilot when:** sections 0, 1, 3, 4 and 5 pass on both phones, with no open issue that loses or doubles a score.
