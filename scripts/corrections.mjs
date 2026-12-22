// Corrections made after a guide was read against its provider's pages: `npm run corrections`.
// Run it after anything that replaces public/data/guides.json, such as downloading the live copy before a deploy.
// It can be run any number of times. /checks and CORRECTIONS.md describe these changes, and `npm test` fails without them.
import { fileURLToPath } from "node:url";
import { openLibrary, writeLibrary } from "./lib/library.mjs";
const root = fileURLToPath(new URL("..", import.meta.url)), lib=openLibrary(root), G=(s)=>lib.guides.find(g=>g.slug===s);
const S=(url,note)=>({label:"sourced",url,note}), U=(note,url)=>({label:"uncertain",...(url&&{url}),note}), AT="2026-12-22";
const put=(g)=>{const i=lib.guides.findIndex(x=>x.slug===g.slug);lib.guides[i]=g;};
const REVIEW=(why)=>({by:"Claude (AI), reading the provider's pages directly",at:AT,note:`${why} An AI wrote this version from the pages linked below. No second model compared the claims with the pages, and nobody has completed this setup, so follow the links before you rely on a line.`});
const from=(steps,actor)=>steps.filter(s=>s.actor===actor||s.actor==="both").map(s=>({text:s.title,evidence:s.evidence}));

{ // QuickBooks
const O="https://developer.intuit.com/app/developer/qbo/docs/develop/authentication-and-authorization/oauth-2.0", P="https://developer.intuit.com/app/developer/qbo/docs/go-live/publish-app";
const steps=[
{title:"Create an app on the Intuit Developer Portal",detail:"Sign in to your Intuit developer account, create an app, and select the QuickBooks Online Accounting scope.",actor:"human",evidence:S(O,"Step 1 of Intuit's OAuth 2.0 page.")},
{title:"Copy the development credentials",detail:"In the app, open the Development section, then Keys & OAuth, for the Client ID and Client secret. These work with a sandbox company.",actor:"human",evidence:S(O,"Step 5: Development for sandbox testing, Production for live apps.")},
{title:"Add a redirect URI",detail:"Add at least one redirect URI to the app. The one you send later has to match it exactly.",actor:"human",evidence:S(O,"Steps 7 and 8.")},
{title:"Send the user to Intuit",detail:"Redirect to https://appcenter.intuit.com/connect/oauth2 with client_id, scope=com.intuit.quickbooks.accounting, redirect_uri, response_type=code and state. All five are required.",actor:"agent",evidence:S(O,"Steps 8 and 9, including Intuit's example address.")},
{title:"Exchange the code and keep the company ID",detail:"The callback brings code, state and realmId. realmId is the QuickBooks company ID, and API addresses need it. POST the code once to https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer with a Basic header made from client ID and secret.",actor:"agent",evidence:S(O,"Steps 11 and 12.")},
{title:"Fill in the production app details",detail:"In My Hub, open the App dashboard, then the app, then Keys and credentials, then Production. App Details asks for an email, EULA and privacy policy links, a host domain, launch, connect and disconnect links, categories, regulated industries and hosting regions.",actor:"human",evidence:S(P,"Intuit's page on publishing an app.")},
{title:"Complete the App Assessment Questionnaire",detail:"Under Production, open Compliance and start the questionnaire. The switch that shows production credentials appears only after it is approved.",actor:"human",evidence:S(P,"Production Client ID and secret come after approval.")}];
put({slug:"quickbooks",name:"QuickBooks",category:"Accounting API",docsUrl:O,tagline:"Sandbox keys as soon as the app exists. Production keys come after Intuit approves a questionnaire.",
summary:"You create an app on the Intuit Developer Portal and get development keys for testing with a sandbox company. Production keys appear only after Intuit approves an App Assessment Questionnaire. A QuickBooks App Store listing is separate and optional.",
difficulty:{score:3,label:"Medium",why:"The OAuth flow is standard, but live keys need legal links, app details and an approved questionnaire.",evidence:U("A judgement from the documented steps, not a figure Intuit gives.",P)},
time:{handsOn:"not published",handsOnWhy:"Intuit says the App Details part alone takes about 30 minutes. It gives no figure for the whole setup.",approvalWait:"not published",approvalWaitWhy:"The questionnaire must be approved before you get production keys. The page gives no time for that.",evidence:U("Intuit's publishing page describes the approval but states no turnaround.",P),
otherCompanies:{text:"No. Production keys come only after the questionnaire is approved. After that you can share the app's link with users, and an App Store listing is optional.",evidence:S(P,"Production credentials follow approval; listing is a separate step.")}},
requirements:[
{text:"An Intuit developer account.",evidence:S(O,"Step 1.")},
{text:"At least one redirect URI.",evidence:S(O,"Step 7.")},
{text:"For production: links to your end-user licence agreement and privacy policy, a host domain, and launch and disconnect links.",evidence:S(P,"Asked for in App Details.")},
{text:"TLS 1.2 or higher.",evidence:S(O,"Note at the top of the page.")}],
gotchas:[
{text:"Development and production have separate keys. Production keys stay hidden until the questionnaire is approved.",evidence:S(P,"The page describes the switch that appears after approval.")},
{text:"The redirect URI must match in letter case, scheme and trailing slash.",evidence:S(O,"Description of redirect_uri in Step 8.")},
{text:"Changing scopes sends every connected user through authorization again.",evidence:S(O,"Step 9.")},
{text:"Access tokens last 60 minutes. When a refresh token expires, the user has to connect again.",evidence:S(O,"Steps 4 and 14.")},
{text:"Send the code exchange once. Repeating it may invalidate the tokens.",evidence:S(O,"Step 12.")}],
steps,
blockers:[
{problem:"The callback returns access_denied.",action:"The user said no. Let them start the connection again.",evidence:S(O,"Step 11.")},
{problem:"The callback returns invalid_scope.",action:"Check the scope names and that they are separated by spaces.",evidence:S(O,"Steps 8 and 11.")},
{problem:"There are no production keys in the portal.",action:"Finish App Details and the questionnaire, then wait for approval.",evidence:S(P,"The switch appears after approval.")}],
split:{agent:from(steps,"agent"),human:from(steps,"human")},
notes:"Intuit's documentation pages need JavaScript, so Atlas's own reader sees an empty page there. That is why the first version of this guide had nothing useful in it.",
sources:[{title:"Set up OAuth 2.0",url:O},{title:"Publish your app",url:P}],
meta:{generatedBy:"agent",generatedAt:AT,reviewed:REVIEW("The generated version said Intuit's docs hold no setup steps. They do.")}});
}
{ // DocuSign
const A="https://developers.docusign.com/platform/auth/confidential-authcode-get-token/",L="https://developers.docusign.com/platform/go-live/",C="https://developers.docusign.com/platform/configure-app/",B="https://www.docusign.com/blog/developers/the-trenches-go-live-failures";
const steps=[
{title:"Create an integration key",detail:"In a developer account, open Apps and Keys, add an app and name it. Docusign assigns the integration key, which is the OAuth client ID.",actor:"human",evidence:S(C,"Get an integration key.")},
{title:"Add a secret key",detail:"Edit the app, set User Application to Yes, choose Add Secret Key, copy it, then save. It is shown once.",actor:"human",evidence:S(C,"After you save, the secret cannot be shown again.")},
{title:"Add a redirect URI",detail:"Edit the app, choose Add URI, enter the address and save. A change can take up to five minutes to work.",actor:"human",evidence:S(C,"Set a redirect URI.")},
{title:"Send the user to Docusign",detail:"Redirect to https://account-d.docusign.com/oauth/auth with response_type=code, scope, client_id, redirect_uri and state.",actor:"agent",evidence:S(A,"The -d host is the developer environment.")},
{title:"Exchange the code within two minutes",detail:"POST the code to https://account-d.docusign.com/oauth/token with a Basic header made from the integration key and secret key.",actor:"agent",evidence:S(A,"The code is valid for two minutes.")},
{title:"Look up the account and its address",detail:"Call /oauth/userinfo with the access token. It returns the account_id and base_uri that API calls need.",actor:"agent",evidence:S(A,"The userinfo step.")},
{title:"Pass the go-live review",detail:"Make at least 20 API calls with no errors in the most recent 20, then submit the key for review. Do not poll the same envelope more than once in 15 minutes.",actor:"both",evidence:S(B,"Docusign's article on why go-live reviews fail.")},
{title:"Set up the production key",detail:"Promotion copies the key to a production account, but not the secrets or redirect URIs. Add those again, and change the host to account.docusign.com.",actor:"human",evidence:S(L,"Secrets and redirect URIs are not copied.")}];
put({slug:"docusign",name:"DocuSign",category:"esignature",docsUrl:C,tagline:"Free to build in a developer account. Going live needs a review and a production account.",
summary:"You create an integration key in a developer account, add a secret and a redirect URI, and build against Docusign's developer environment. To use it with real accounts, the key must pass a go-live review and be promoted to a production account. An app that several Docusign customers authorize also has to join the Partner Program.",
difficulty:{score:3,label:"Medium",why:"The OAuth flow is standard, but going live needs a clean run of API calls, a production account and, for a public app, the Partner Program.",evidence:U("A judgement from the documented steps, not a figure Docusign gives.",L)},
time:{handsOn:"not published",handsOnWhy:"Docusign gives no figure for the setup.",approvalWait:"24-48 hours when a person has to review it",approvalWaitWhy:"Much of the go-live review is automatic. Docusign says manual reviews are typically finished within 24 to 48 hours.",evidence:S(L,"Typical time for a manual review. It does not cover joining the Partner Program."),
otherCompanies:{text:"No. The key has to pass the go-live review first, and an app that more than one Docusign customer authorizes must join the Docusign Partner Program.",evidence:S(L,"Classification of public integrations.")}},
requirements:[
{text:"A Docusign developer account.",evidence:S(C,"Where the integration key is created.")},
{text:"An integration key, a secret key and a redirect URI.",evidence:S(A,"Listed as prerequisites.")},
{text:"For go-live: a paid production account, with admin or developer access.",evidence:S(L,"Partners may be given a free management account.")},
{text:"For an app used by several Docusign customers: membership of the Docusign Partner Program.",evidence:S(L,"Required for public integrations.")}],
gotchas:[
{text:"The secret key is shown once. If you lose it, delete it and add another.",evidence:S(C,"It cannot be shown again after saving.")},
{text:"An app and its key cannot be deleted once created.",evidence:S(C,"Stated on the page.")},
{text:"The production key starts with no secret and no redirect URI.",evidence:S(L,"Neither is copied on promotion.")},
{text:"A trial account does not count as the production account for go-live.",evidence:S(B,"One of the listed reasons a review fails.")},
{text:"Refresh tokens typically last about 30 days. Ask for the extended scope to renew the full period at each refresh.",evidence:S(A,"The page's note on refresh tokens.")}],
steps,
blockers:[
{problem:"The go-live review fails.",action:"Fix any call that returned an error, stop frequent polling, then make 20 clean calls and submit again.",evidence:S(B,"The two rules on the most recent calls and on polling.")},
{problem:"A new redirect URI is rejected.",action:"Wait five minutes, then compare it with the one you send.",evidence:S(C,"Changes can take up to five minutes.")}],
split:{agent:from(steps,"agent"),human:from(steps,"human")},
notes:"Developer and production are separate environments with different hosts: account-d.docusign.com and account.docusign.com.",
sources:[{title:"Configure your app",url:C},{title:"Confidential Authorization Code Grant",url:A},{title:"Go-live",url:L},{title:"Go-live failures (Docusign developer blog)",url:B}],
meta:{generatedBy:"agent",generatedAt:AT,reviewed:REVIEW("The generated version was about signing in to Docusign's command-line tool, not registering an app.")}});
}
const fix=(s,what,f)=>{const g=G(s);f(g);g.meta.corrections=[{at:AT,what}];};
fix("asana","The approval line said no review is needed to use the app. Asana's own pages disagree about that, so this guide now says it is unclear. That part was not run through the claim check.",(g)=>{
 const P="https://developers.asana.com/docs/publish-your-app",Q="https://developers.asana.com/docs/share-your-app";
 g.summary="To register an OAuth app, create it in Asana's developer console to get a client ID and secret. A listing in Asana's app directory needs a review. Asana's pages disagree on whether other companies can use an unlisted app without one.";
 Object.assign(g.time,{approvalWait:"first reply aimed for within a week, if you need a review",approvalWaitWhy:"This is Asana's goal for a first reply after you submit, not for a final decision.",evidence:S(P,"Asana aims to give a first response to a submission within one week."),
 otherCompanies:{text:"Unclear. One Asana page says you must submit the app before people outside your organization can use it. Another says that with the Any workspace setting, users in any workspace can authorize it if you give them the link. Test it from a second workspace.",evidence:U(`${P} and ${Q} say different things.`,Q)}});
 g.notes="Test from a second workspace before you promise a launch date. Keep the client secret out of source control.";
 if(!g.sources.some(x=>x.url===Q)) g.sources.push({title:"Share your app",url:Q});});
fix("webflow","The approval line said there is no wait to use the app. That holds only inside your own Workspace, so the guide now says so. That part was not run through the claim check.",(g)=>{
 const R="https://developers.webflow.com/apps/data/docs/register-an-app",P="https://developers.webflow.com/apps/docs/publishing-your-app";
 Object.assign(g.time,{approvalWait:"a few days, for anyone outside your Workspace",approvalWaitWhy:"The app works in your own Workspace at once. Everyone else waits for the Marketplace review.",evidence:S(P,"Webflow says the review can take a few days."),
 otherCompanies:{text:"No, apart from test users you invite. By default, people outside your Workspace cannot install the app until it is approved and published in the Webflow Marketplace.",evidence:S(R,"The default for new apps.")}});});
fix("squarespace","The approval line said there is no wait to use the app. New apps start in Demo Mode and need a review to leave it, so the guide now says so. That part was not run through the claim check.",(g)=>{
 const R="https://developers.squarespace.com/changes/self-service-oauth-credential-management";
 Object.assign(g.time,{approvalWait:"review needed to leave Demo Mode; time not published",approvalWaitWhy:"New apps start in Demo Mode. Squarespace does not say how long the review takes.",evidence:U("The page describes the review but gives no time.",R),
 otherCompanies:{text:"Unclear. A new app starts in Demo Mode until Squarespace approves it, and the page does not say who can connect while it is in Demo Mode.",evidence:U("Demo Mode is named but its limits are not described.",R)}});});
const scope={
sendpulse:"It covers API access to your own SendPulse account. The pages read do not describe an app that other companies can authorize.",
bigcommerce:"It covers signing a shopper in to one store. It leaves out how to register the app that merchants install.",
zeplin:"It covers signing users in once you have a client ID. The pages read do not say how to register the app and get one.",
sentry:"It covers signing users in once you have a client ID. The pages read do not say how to register the app and get one.",
databricks:"It covers identity federation, not registering an app. Databricks documents that on its page about enabling partner OAuth applications: in the account console, Settings, App connections, Add connection.",
auth0:"It gives an overview and leaves out the setup. Auth0's own docs start it at Dashboard, Applications, Create Application.",
airtable:"It misses the setup steps. Airtable's OAuth page says to open airtable.com/create/oauth and choose Register new OAuth integration.",
workday:"It covers Workday signing in to another company's service. It does not cover registering an app that signs users in with Workday.",dailymotion:"It covers a private API key for your own Dailymotion account. The pages read do not describe an app that other companies can authorize.",
messagebird:"It covers API keys for your own workspace. The pages read do not describe an app that other companies can authorize.",
bandwidth:"It covers server-to-server access to your own Bandwidth account. The pages read do not describe an app that other companies can authorize.",
optimizely:"It covers an app inside Optimizely's platform that signs in to another company's service. It does not cover registering an app that signs users in with Optimizely.",
shopify:"It covers customers signing in to one store's own storefront. It does not cover the usual Shopify app that merchants install, which is registered in Shopify's Dev Dashboard."};
for(const [s,t] of Object.entries(scope)) G(s).meta.scope=t;
writeLibrary(root,lib);
console.log("Corrections applied to public/data. Now run: npm test");
