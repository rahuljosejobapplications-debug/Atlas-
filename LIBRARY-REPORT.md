# Library run report

Updated 2026-12-22T18:55:01.928Z. Written by `npm run library`.

The library holds **108 guides**: 5 hand-seeded, 103 written by the agent and saved after passing the claim check. The target is 100.

## Left out: 25

### The site refuses automated reading (5)

Look first at: the provider's site.

- **FreshBooks**: www.freshbooks.com is there, but it refused Atlas's automated reader (HTTP 403). Another page on the same site will probably be refused too. If the docs are on a different site, paste that link.
- **Netsuite**: netsuite.com is there, but it refused Atlas's automated reader (HTTP 403). Another page on the same site will probably be refused too. If the docs are on a different site, paste that link.
- **Personio**: personio.com is there, but it refused Atlas's automated reader (HTTP 429). Another page on the same site will probably be refused too. If the docs are on a different site, paste that link.
- **Ticketmaster**: ticketmaster.com is there, but it refused Atlas's automated reader (HTTP 403). Another page on the same site will probably be refused too. If the docs are on a different site, paste that link.
- **Contentful**: www.contentful.com is there, but it refused Atlas's automated reader (HTTP 429). Another page on the same site will probably be refused too. If the docs are on a different site, paste that link.

### Site read, but no page about OAuth or registering an app was found (11)

Look first at: the resolver, or the app has no OAuth.

- **Salesforce**: Reached https://help.salesforce.com/s/?language=en_US but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Instagram**: Reached https://developers.facebook.com/documentation/instagram-platform but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Vimeo**: Reached https://developer.vimeo.com but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **MongoDB**: Reached https://www.mongodb.com/ but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Ramp**: Reached https://docs.ramp.com but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Lever**: Reached https://hire.lever.co/developer/documentation but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Basecamp**: Reached https://basecamp.com but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **SurveyMonkey**: Reached https://developer.surveymonkey.com but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Eventbrite**: Reached https://www.eventbrite.com/platform/ but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Wix**: Reached https://www.wix.com/ but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.
- **Storyblok**: Reached https://www.storyblok.com/docs but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.

### Written, but too little of it is backed, or no setup page was found (8)

Look first at: the resolver, or thin docs.

- **BigCommerce**: the guide says it does not cover registering an OAuth app: "do not contain the full step-by-step registration wizard instructions or token lifetimes"
- **Facebook**: no page explaining how to create an app among: https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/app-review/submission-guide, https://developers.facebook.com/documentation/facebook-login, https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/app-review, https://developers.facebook.com/documentation/resp-plat-initiatives/indi
- **Reddit**: no page explaining how to create an app among: https://www.reddit.com/dev/api (3 tries)
- **Bitbucket**: no page explaining how to create an app among: https://developer.atlassian.com/platform/marketplace/rest/v2/, https://developer.atlassian.com/platform/marketplace/marketplace-api-java-client/, https://developer.atlassian.com/platform/marketplace/atlassian-developer-terms/, https://developer.atlassian.com/platform/marketplace/creating-a-server-app-package/
- **Datadog**: no page explaining how to create an app among: https://docs.datadoghq.com, https://www.datadoghq.com/architecture/monitoring-kubernetes-with-datadog-distribution/, https://www.datadoghq.com/architecture/monitoring-kubernetes-with-datadog-distribution/?lang_pref=en, https://www.datadoghq.com/ja/architecture/monitoring-kubernetes-with-datadog-distribution/?lang_pref=ja (2 tries)
- **Xero**: no page explaining how to create an app among: https://developer.xero.com, https://developer.xero.com/
- **Brex**: no page explaining how to create an app among: https://developer.brex.com, https://www.brex.com/product-announcements/new-transactions-api-capabilities, https://www.brex.com/product-announcements/identity-security-improvements-to-card-applications, https://www.brex.com/journal/vendor-verification-and-payment-controls-for-fast-moving-companies (2 tries)
- **QuickBooks**: the guide says it does not cover registering an OAuth app: "do not explain how to create an OAuth app, as they only contain configuration snippets and infrastructure endpoints" (2 tries)

### The free AI allowance ran out first (1)

Look first at: the AI allowance.

- **DocuSign**: not done: No AI answered. gemini-3.5-flash-lite: free allowance used up | gemini-2.5-flash-lite: 404 NOT_FOUND This model models/gemini-2.5-flash-lite is no longer available to new users. Please update your code to use models/gemini-3.5-flash-lite for the latest features

## Not tried yet: 85

Gorgias, ServiceNow, Bitwarden, Pipedrive, Gong, Zoominfo, Pinecone, eBay, Threads, Workable, Recruitee, Egnyte, Omnisend, Buffer, CrowdStrike Falcon, Microsoft 365, Webex Calling, Infisical, Genesys Cloud, Microsoft Fabric, Azure DevOps, NICE CXone, ServiceTitan, Zoho Projects, ClickFunnels 2.0, Site24x7, Lark, Webex Contact Center, Procore Core, Zoho Inventory, Salesforce Data 360, Jira Service Management, Linode, Zoom Phone, Procore Resource Management, TikTok Ads, Procore Field Operations, Coupa, Amelia, Sophos Central, Roblox, Azure SQL, Zoho Books, Zoom Contact Center, Daytona, Microsoft Dynamics 365 Business Central, Microsoft Power Bi, SAP Ariba, freee, Buddy.Works, Microsoft Intune, PingOne, Deputy, PlanetScale, Zoho SalesIQ, Zoho Billing, OpenText Documentum REST Services, Zoho WorkDrive, Aikido Security, Microsoft Purview, Clover, GoTo Connect, Zoho Analytics, SharePoint Graph, Procore Preconstruction, Zoho FSM, Google BigQuery, Cal, Rillet, Lawmatics, 8x8 Contact Center and Work, Discord Bot, Zelt, Zoho Cliq, Zoho People, Dialogflow CX, Procore Company Admin, Borneo, MailUp, Zoho Expense, Snapchat, Zoho Invoice, Podio, Hugging Face, Polar

