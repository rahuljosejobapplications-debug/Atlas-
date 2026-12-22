// Well-known providers: so a bare name goes straight to the right site instead of a guessed one, and a misspelt name
// is recognised. Only addresses are kept here. Every fact in a guide still comes from the pages read on the day.
// [name, where to start, other names]. If the start page is down, the site's home page is tried.
const LIST = [
  ["GitHub", "docs.github.com", "gh"], ["Google", "developers.google.com", "google workspace|gsuite|g suite|gmail|google drive|google calendar"],
  // learn.microsoft.com renders much of its content client-side, so the site root yields nothing to a plain fetch.
  // These two Entra pages are served as real HTML and link on to the app-registration docs.
  ["Microsoft", "learn.microsoft.com/en-us/graph/auth-register-app-v2|learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow|learn.microsoft.com/en-us/entra/identity-platform/|learn.microsoft.com", "microsoft entra|entra|entra id|azure ad|azure active directory|microsoft graph|ms graph|office 365|outlook|ms teams|microsoft teams|onedrive|sharepoint"],
  ["Slack", "docs.slack.dev|slack.com", "slack api"], ["Spotify", "developer.spotify.com", ""],
  ["Notion", "developers.notion.com|notion.com", "notion so"], ["Linear", "linear.app/developers", ""], ["Dropbox", "www.dropbox.com/developers", ""],
  ["Atlassian", "developer.atlassian.com/cloud/jira/platform/oauth-2-3lo-apps/|developer.atlassian.com", "jira|confluence"], ["Asana", "developers.asana.com", ""], ["ClickUp", "developer.clickup.com/docs/authentication|developer.clickup.com", ""],
  ["monday", "developer.monday.com/apps/docs/oauth|developer.monday.com", "monday com"], ["Airtable", "airtable.com/developers/web/guides/oauth-integrations|airtable.com/developers", ""], ["Figma", "developers.figma.com|figma.com", ""], ["Canva", "www.canva.dev/docs/connect/creating-integrations/|www.canva.dev|canva.com", ""],
  ["Canvas", "developerdocs.instructure.com|instructure.com", "canvas lms|instructure"], ["Miro", "developers.miro.com", ""], ["Zoom", "developers.zoom.us/docs/integrations/create/|developers.zoom.us", ""], ["Webex", "developer.webex.com", "cisco webex"],
  ["Discord", "docs.discord.com|discord.com/developers", ""], ["Twitch", "dev.twitch.tv", ""], ["Reddit", "reddit.com/dev/api", ""], ["X", "docs.x.com/fundamentals/developer-apps|docs.x.com|developer.x.com", "twitter"],
  ["LinkedIn", "learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow|learn.microsoft.com/en-us/linkedin", ""], ["Meta", "developers.facebook.com", "whatsapp"], ["TikTok", "developers.tiktok.com/doc/login-kit-web/|developers.tiktok.com", ""], ["Pinterest", "developers.pinterest.com", ""], ["Snapchat", "developers.snap.com", "snap"],
  ["YouTube", "developers.google.com/youtube/registering_an_application|developers.google.com/youtube", ""], ["Salesforce", "developer.salesforce.com|help.salesforce.com", "sfdc"], ["HubSpot", "developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/oauth/working-with-oauth|developers.hubspot.com", ""], ["Pipedrive", "developers.pipedrive.com", ""], ["Zoho", "www.zoho.com/accounts/protocol/oauth.html", ""],
  ["Zendesk", "developer.zendesk.com", ""], ["Intercom", "developers.intercom.com", ""], ["Freshdesk", "developers.freshdesk.com", ""], ["Mailchimp", "mailchimp.com/developer", ""], ["Klaviyo", "developers.klaviyo.com", ""],
  ["Stripe", "docs.stripe.com/stripe-apps/api-authentication/oauth|docs.stripe.com", ""], ["PayPal", "developer.paypal.com/api/rest/|developer.paypal.com", ""], ["Square", "developer.squareup.com", "squareup"], ["Shopify", "shopify.dev/docs/apps/build/authentication-authorization/access-tokens/authorization-code-grant|shopify.dev", ""], ["QuickBooks", "developer.intuit.com", "intuit"], ["Xero", "developer.xero.com", ""], ["FreshBooks", "www.freshbooks.com/api", ""],
  ["GitLab", "docs.gitlab.com", ""], ["Bitbucket", "support.atlassian.com/bitbucket-cloud/docs/use-oauth-on-bitbucket-cloud/|developer.atlassian.com/cloud/bitbucket", ""], ["Vercel", "vercel.com/docs", ""], ["Netlify", "docs.netlify.com", ""], ["DigitalOcean", "docs.digitalocean.com", ""], ["Heroku", "devcenter.heroku.com/articles/oauth|devcenter.heroku.com", ""], ["Sentry", "docs.sentry.io", ""], ["PagerDuty", "developer.pagerduty.com", ""],
  ["Box", "developer.box.com", ""], ["DocuSign", "developers.docusign.com/platform/configure-app.md|developers.docusign.com", ""], ["Calendly", "developer.calendly.com", ""], ["Typeform", "www.typeform.com/developers/get-started/applications/|www.typeform.com/developers", ""], ["Webflow", "developers.webflow.com", ""], ["Todoist", "developer.todoist.com/guides/|developer.todoist.com", ""], ["Evernote", "dev.evernote.com", ""],
  ["Strava", "developers.strava.com/docs/getting-started/|developers.strava.com", ""], ["Fitbit", "dev.fitbit.com", ""], ["Okta", "developer.okta.com", ""], ["Auth0", "auth0.com/docs", ""], ["Gusto", "docs.gusto.com", ""], ["Eventbrite", "www.eventbrite.com/platform", ""], ["Wrike", "developers.wrike.com", ""],
  // Added for the hundred-guide library. "~" keeps a short name from attracting misspellings of other words.
  ["Trello", "developer.atlassian.com/cloud/trello/guides/rest-api/authorization", ""], ["Facebook", "developers.facebook.com/docs/facebook-login", "facebook login"], ["Instagram", "developers.facebook.com/docs/instagram-platform", ""],
  ["~Plaid", "plaid.com/docs", ""], ["Cloudflare", "developers.cloudflare.com/fundamentals/oauth/create-an-oauth-client/|developers.cloudflare.com", ""], ["Twilio", "www.twilio.com/docs/iam/oauth-apps/org-oauth-apps|www.twilio.com/docs", ""], ["SendGrid", "www.twilio.com/docs/sendgrid", "twilio sendgrid"], ["Mailgun", "documentation.mailgun.com", ""], ["Postmark", "postmarkapp.com/developer", ""],
  ["Telegram", "core.telegram.org", ""], ["Vimeo", "developer.vimeo.com", ""], ["SoundCloud", "developers.soundcloud.com", ""], ["Dailymotion", "developers.dailymotion.com", ""], ["Apple", "developer.apple.com/documentation/signinwithapple", "sign in with apple"], ["Amazon", "developer.amazon.com/docs/login-with-amazon/documentation-overview.html", "login with amazon"],
  ["~eBay", "developer.ebay.com/api-docs/static/oauth-tokens.html", ""], ["~Etsy", "developers.etsy.com/documentation/essentials/authentication/|developers.etsy.com", ""], ["WooCommerce", "developer.woocommerce.com", ""], ["BigCommerce", "developer.bigcommerce.com", ""], ["~Wix", "dev.wix.com/docs", ""], ["Squarespace", "developers.squarespace.com", ""],
  ["Contentful", "www.contentful.com/developers/docs", ""], ["Sanity", "www.sanity.io/docs", ""], ["Storyblok", "www.storyblok.com/docs", ""], ["Algolia", "www.algolia.com/doc", ""], ["Elastic", "www.elastic.co/docs", "elasticsearch"], ["Datadog", "docs.datadoghq.com", ""], ["New Relic", "docs.newrelic.com", ""],
  ["Opsgenie", "docs.opsgenie.com", ""], ["Splunk", "dev.splunk.com", ""], ["Grafana", "grafana.com/docs", ""], ["CircleCI", "circleci.com/docs", ""], ["LaunchDarkly", "launchdarkly.com/docs", ""], ["Optimizely", "docs.developers.optimizely.com", ""],
  ["Segment", "segment.com/docs", ""], ["Amplitude", "amplitude.com/docs", ""], ["Mixpanel", "developer.mixpanel.com", ""], ["~Heap", "developers.heap.io", ""], ["~Braze", "www.braze.com/docs", ""], ["Iterable", "iterable.com", ""],
  ["ServiceNow", "www.servicenow.com/docs", ""], ["Workday", "developer.workday.com", ""], ["BambooHR", "documentation.bamboohr.com/docs/getting-started|documentation.bamboohr.com", ""], ["Rippling", "developer.rippling.com", ""], ["~Deel", "developer.deel.com", ""], ["Greenhouse", "developers.greenhouse.io", ""],
  ["~Lever", "hire.lever.co/developer/documentation", ""], ["~Ashby", "developers.ashbyhq.com", ""], ["Workable", "workable.readme.io", ""], ["~Cal.com", "cal.com/docs", ""], ["SurveyMonkey", "developer.surveymonkey.com", ""], ["Qualtrics", "api.qualtrics.com", ""],
  ["~Lucid", "developer.lucid.co", "lucidchart"], ["~Adobe", "developer.adobe.com", ""], ["PandaDoc", "developers.pandadoc.com", ""], ["Dropbox Sign", "developers.hellosign.com", "hellosign"], ["Expensify", "integrations.expensify.com", ""], ["~Brex", "developer.brex.com", ""], ["~Ramp", "docs.ramp.com", ""],
  ["Coinbase", "docs.cdp.coinbase.com", ""], ["Binance", "developers.binance.com", ""], ["Kraken", "docs.kraken.com", ""], ["Alpaca", "docs.alpaca.markets", ""], ["Withings", "developer.withings.com", ""], ["Philips Hue", "developers.meethue.com", ""], ["~Nest", "developers.google.com/nest/device-access", "google nest"],
  ["SmartThings", "developer.smartthings.com", ""], ["~IFTTT", "ifttt.com/docs", ""], ["Zapier", "docs.zapier.com", ""], ["~Make", "developers.make.com", ""], ["~n8n", "docs.n8n.io", ""], ["Retool", "docs.retool.com", ""], ["~Supabase", "supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration|supabase.com/docs", ""], ["Firebase", "firebase.google.com/docs", ""],
  // Added 22 Dec 2026. Each address was opened and read first: it is the page on registering an app or setting up OAuth.
  ["Dialpad", "developers.dialpad.com/docs/oauth", ""], ["Snowflake", "docs.snowflake.com/en/user-guide/oauth-custom", ""], ["Databricks", "docs.databricks.com/aws/en/integrations/enable-disable-oauth", ""],
  ["Razorpay", "razorpay.com/docs/partners/technology-partners/onboard-businesses/integrate-oauth/integration-steps/", ""], ["~Front", "dev.frontapp.com/docs/create-and-manage-apps", ""], ["~Railway", "docs.railway.com/integrations/oauth/creating-an-app", ""],
  ["~Mural", "developers.mural.co/public/docs/register-your-app", ""], ["~Harvest", "help.getharvest.com/api-v2/authentication-api/authentication/authentication/", ""], ["Hugging Face", "huggingface.co/docs/hub/oauth", ""],
].map(([name, starts, other]) => ({ name: name.replace("~", ""), key: flat(name), exactOnly: name.startsWith("~"), starts: starts.split("|").map((s) => `https://${s}`), names: [name.replace("~", ""), ...other.split("|")].map(flat).filter(Boolean), others: other.split("|").filter(Boolean) }));

function flat(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ""); }

// Edits needed to turn one word into the other, where swapping two neighbouring letters is one edit.
export function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

const looksLikeUrl = (q) => /^https?:\/\//i.test(q) || (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(q) && !/\s/.test(q));

// { name, key, starts, corrected } for a known provider, or null. An address is never "corrected".
export function lookUp(query, exact = false) {
  // "Monday.com" and "Cal.com" are names as well as addresses.
  if (looksLikeUrl(query)) { const p = !query.includes("/") && LIST.find((x) => x.names.includes(flat(query))); return p ? { ...p, corrected: false } : null; }
  const whole = flat(query), short = flat(String(query).replace(/\b(oauth2?|api|apis|app|apps|login|developers?|docs?|integration)\b/gi, " "));
  for (const q of [whole, short]) { const p = q && LIST.find((x) => x.names.includes(q)); if (p) return { ...p, corrected: false }; }
  if (exact || short.length < 4) return null;
  // One slip in a short name, two in a long one. A tie between two providers is not a match.
  let best = null, tie = false;
  for (const p of LIST) if (!p.exactOnly) for (const n of p.names) {
    if (n.length < 4 || Math.abs(n.length - short.length) > 2) continue;
    const score = distance(short, n), allowed = Math.min(n.length, short.length) >= 7 ? 2 : 1;
    if (score > allowed) continue;
    if (!best || score < best.score) { best = { p, score }; tie = false; } else if (score === best.score && best.p !== p) tie = true;
  }
  return best && !tie ? { ...best.p, corrected: true } : null;
}

const site = (u) => { try { return new URL(/^https?:/i.test(u) ? u : `https://${u}`).hostname.toLowerCase().split(".").slice(-2).join("."); } catch { return ""; } };

const entry = (name) => LIST.find((p) => p.names.includes(flat(name))) || null;

// One product on a site that belongs to several: Trello on atlassian.com, Nest on google.com.
export const sharesSite = (p) => !!p && p.starts.some((u) => new URL(u).pathname.length > 1 && LIST.some((q) => q.key !== p.key && q.starts.some((v) => site(v) === site(u))));

// The library guide for this request, if there is one: by name, or by an address on the provider's own site.
export function inLibrary(guides, query, known) {
  if (known) return guides.find((g) => g.slug === known.key || (known.names || [known.key]).includes(flat(g.name))) || null;
  if (!looksLikeUrl(query)) { const q = flat(query); return guides.find((g) => g.slug === q || flat(g.name) === q) || null; }
  const s = site(query);
  // A site shared by several providers (YouTube on google.com, LinkedIn on microsoft.com) is matched by its own start page.
  const own = LIST.find((p) => p.starts.some((u) => new URL(u).pathname.length > 1 && query.toLowerCase().replace(/^https?:\/\//, "").startsWith(u.slice(8).toLowerCase())));
  if (own) return guides.find((g) => own.names.includes(flat(g.name)) || g.slug === own.key) || null;
  return guides.find((g) => (site(g.docsUrl) === s && !sharesSite(entry(g.name))) || LIST.some((p) => p.key === g.slug && !sharesSite(p) && p.starts.some((u) => site(u) === s))) || null;
}
