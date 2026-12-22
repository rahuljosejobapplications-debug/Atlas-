# Library run report

Updated 2026-12-22T18:13:29.601Z. Written by `npm run library`.

The library holds **58 guides**: 5 hand-seeded, 53 written by the agent and saved after passing the claim check. The target is 100.

## Left out: 33

### The site refuses automated reading (3)

Look first at: the provider's site.

- **Snowflake**: snowflake.com is there, but it refused Atlas's automated reader (HTTP 403). Another page on the same site will probably be refused too. If the docs are on a different site, paste that link.
- **FreshBooks**: www.freshbooks.com is there, but it refused Atlas's automated reader (HTTP 403). Another page on the same site will probably be refused too. If the docs are on a different site, paste that link.
- **Netsuite**: netsuite.com is there, but it refused Atlas's automated reader (HTTP 403). Another page on the same site will probably be refused too. If the docs are on a different site, paste that link.

### No readable page at the address (1)

Look first at: the resolver.

- **SharePoint**: https://sharepoint.com redirected more than 4 times; https://sharepoint.io fetch failed: fetch failed: ENOTFOUND; https://sharepoint.app fetch failed: fetch failed: ENOTFOUND; https://sharepoint.dev fetch failed: fetch failed: ENOTFOUND; https://sharepoint.ai fetch failed: fetch failed: ENOTFOUND

### Site read, but no page about OAuth or registering an app was found (10)

Look first at: the resolver, or the app has no OAuth.

- **Salesforce**: Reached https://help.salesforce.com/s/?language=en_US but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **HubSpot**: Reached https://developers.hubspot.com but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **OneDrive**: Reached https://onedrive.io but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Canva**: Reached https://www.canva.dev/docs/ but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Zoom**: Reached https://www.zoom.com/ but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Dialpad**: Reached https://www.dialpad.com/ but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Instagram**: Reached https://developers.facebook.com/documentation/instagram-platform but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Vimeo**: Reached https://developer.vimeo.com but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **MongoDB**: Reached https://www.mongodb.com/ but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Ramp**: Reached https://docs.ramp.com but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.

### Written, but too little of it is backed, or no setup page was found (13)

Look first at: the resolver, or thin docs.

- **Airtable**: no page explaining how to create an app among: https://airtable.com/developers/agents
- **Jira**: no page explaining how to create an app among: https://developer.atlassian.com/platform/marketplace/rest/v2/, https://developer.atlassian.com/developer-guide/auth/, https://developer.atlassian.com/platform/marketplace/atlassian-developer-terms/, https://developer.atlassian.com/platform/marketplace/creating-a-server-app-package/
- **Confluence**: no page explaining how to create an app among: https://developer.atlassian.com/platform/marketplace/rest/v2/, https://developer.atlassian.com/developer-guide/auth/, https://developer.atlassian.com/platform/marketplace/atlassian-developer-terms/, https://developer.atlassian.com/platform/marketplace/creating-a-server-app-package/
- **Paypal**: no page explaining how to create an app among: https://developer.paypal.com/platforms/get-started, https://developer.paypal.com, https://www.paypal.com/us/brc/article/how-to-sell-on-facebook-marketplace, https://www.paypal.com/us/brc/case-study/southwest-airlines-used-hyperwallet-to-compensate-customers
- **Twilio**: no page explaining how to create an app among: https://www.twilio.com/en-us/user-authentication-identity, https://www.twilio.com/en-us/use-cases/user-verification-identity, https://www.twilio.com/en-us/use-cases/fraud-prevention, https://www.twilio.com/docs
- **Twitter**: no page explaining how to create an app among: https://docs.x.com/overview, https://docs.x.com/fundamentals/authentication/overview, https://docs.x.com/fundamentals/authentication/oauth-2-0/overview, https://docs.x.com/developer-guidelines
- **LinkedIn**: no page explaining how to create an app among: https://learn.microsoft.com/en-us/linkedin/shared/authentication/authentication, https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access, https://learn.microsoft.com/en-us/linkedin/
- **Facebook**: no page explaining how to create an app among: https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/app-review/submission-guide, https://developers.facebook.com/documentation/facebook-login, https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/app-review, https://developers.facebook.com/documentation/resp-plat-initiatives/indi
- **YouTube**: no page explaining how to create an app among: https://developers.google.com/youtube?hl=pt-br
- **Reddit**: no page explaining how to create an app among: https://www.reddit.com/dev/api
- **Bitbucket**: no page explaining how to create an app among: https://developer.atlassian.com/cloud/bitbucket/rest/intro/, https://developer.atlassian.com/platform/marketplace/rest/v2/, https://developer.atlassian.com/developer-guide/auth/, https://developer.atlassian.com/cloud/bitbucket/
- **Xero**: no page explaining how to create an app among: https://developer.xero.com, https://developer.xero.com/
- **Brex**: no page explaining how to create an app among: https://developer.brex.com, https://www.brex.com/product-announcements/new-transactions-api-capabilities, https://www.brex.com/product-announcements/identity-security-improvements-to-card-applications, https://www.brex.com/journal/vendor-verification-and-payment-controls-for-fast-moving-companies

### Written, but the claim check did not run on every claim (1)

Look first at: the AI services.

- **Stripe**: not done: took too long

### The claim check found too much that the pages do not back (3)

Look first at: the writing model.

- **Trello**: the summary is not backed: Not backed by the pages read: The pages describe a legacy Trello Auth route and basic OAuth 1.0, as well as an OAuth 2.0 flow for confidential/public clients, but never state that Trello supports a 'modern OAuth 2.0 flow' alongside a 'legacy token flow' in these exact combined terms, nor…
- **BigCommerce**: the summary is not backed: Not backed by the pages read: The claim stating that specific setup steps for OAuth app registration are not fully detailed is contradicted by the documentation which covers creating apps, generating credentials, and configuring scopes.
- **Railway**: the summary is not backed: Not backed by the pages read: The page does not explicitly state that workspace admins are the only ones who can manage apps *via Dynamic Client Registration*; it says dynamic clients are managed exclusively through the API.

### No model returned a guide that fits the schema (2)

Look first at: the writing model.

- **Tiktok**: The model's output did not pass the guide schema twice, so it was not shown. Errors: split.agent[0].text: missing; split.human[0].text: missing
- **Datadog**: The model's output did not pass the guide schema twice, so it was not shown. Errors: split.agent[0].text: missing; split.human[0].text: missing

## Not tried yet: 116

BambooHR, Deel, Greenhouse, Lever, Personio, ClickUp, Basecamp, Todoist, Mural, Typeform, SurveyMonkey, Eventbrite, Ticketmaster, Wix, Contentful, Storyblok, LaunchDarkly, Mollie, Razorpay, Front, Gorgias, ServiceNow, Bitwarden, Pipedrive, Gong, Zoominfo, Pinecone, eBay, Monday, Threads, Workable, Recruitee, Canvas, Blackboard, Egnyte, Omnisend, Buffer, CrowdStrike Falcon, Microsoft 365, Webex Calling, Infisical, Genesys Cloud, Microsoft Fabric, Azure DevOps, SendPulse, NICE CXone, ServiceTitan, Zoho Projects, ClickFunnels 2.0, Site24x7, Lark, Webex Contact Center, Procore Core, Zoho Inventory, Salesforce Data 360, Jira Service Management, Linode, Zoom Phone, Procore Resource Management, TikTok Ads, Procore Field Operations, Coupa, Amelia, Sophos Central, Roblox, Azure SQL, Zoho Books, Zoom Contact Center, SignNow, Daytona, bexio, Microsoft Dynamics 365 Business Central, Microsoft Power Bi, SAP Ariba, freee, Buddy.Works, Microsoft Intune, PingOne, Deputy, PlanetScale, Zoho SalesIQ, Crowdin, Zoho Billing, OpenText Documentum REST Services, Zoho WorkDrive, Aikido Security, GetResponse, Microsoft Purview, Clover, GoTo Connect, Harvest, Zoho Analytics, SharePoint Graph, Procore Preconstruction, Zoho FSM, Google BigQuery, Cal, Rillet, Lawmatics, 8x8 Contact Center and Work, Dynatrace, Discord Bot, Smokeball, Zelt, Zoho Cliq, Zoho People, Dialogflow CX, Procore Company Admin, Borneo, MailUp, Zoho Expense, Snapchat, Zoho Invoice, Podio, Hugging Face, Polar

