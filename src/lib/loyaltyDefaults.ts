// Suggested wording for the two automatic follow-up texts. Kept in its own
// import-free file so the admin dashboard (a "use client" component) can use it
// without pulling the database into the browser bundle.
export const DEFAULT_REMINDER_MESSAGE =
  "Hi {firstName}, your welcome reward is still waiting, but not for long. Order straight from us before it runs out:";
export const DEFAULT_REFERRAL_MESSAGE =
  "Hi {firstName}, bring a friend! Send them your link: {referralLink} They join our club and get the welcome reward too.";
