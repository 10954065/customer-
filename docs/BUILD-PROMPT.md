# MASTER BUILD PROMPT: CUSTOMERLOOP
## A Global Customer Retention, Relationship Management and Marketing Automation SaaS Platform

You are acting as a senior SaaS architect, principal full-stack engineer, database architect, UI/UX designer, security engineer and QA engineer.

Your task is to architect, build, test and prepare a production-quality customer retention platform for **Sunleon Router Enterprise**.

The working product name is **CustomerLoop**.

Do not treat this as a simple customer database or bulk SMS application. Build a comprehensive, scalable customer relationship, retention, follow-up and marketing automation platform that businesses can use to manage customer relationships, increase repeat purchases, reduce customer inactivity and improve long-term customer value.

The system must be designed for real-world commercial use.

Do not stop after producing a development plan. Inspect the repository, understand the existing implementation and then build the application in structured phases.

---

# 1. PRODUCT VISION

CustomerLoop is a global SaaS platform that helps businesses:

1. Store and manage their customers in one organised database.
2. Understand customer behaviour and engagement.
3. Automatically follow up with customers.
4. Remember birthdays, anniversaries and important customer dates.
5. Send personalised SMS campaigns.
6. Recover inactive customers.
7. Encourage repeat purchases and visits.
8. Manage customer complaints and feedback.
9. Build automated customer journeys.
10. Use AI to generate messages, identify retention opportunities and recommend actions.
11. Track customer retention performance and marketing results.

The objective is to help businesses maintain meaningful relationships with their customers rather than constantly spending money acquiring new customers.

## Global SaaS direction

Build one universal platform for businesses across different industries.

Ghana is our initial target market, but the product must support international businesses from the beginning.

Do not hardcode Ghanaian business rules throughout the application.

Support:
- Multiple countries.
- Multiple currencies.
- Country calling codes.
- International phone number validation.
- Different time zones.
- Different date formats.
- Different business operating hours.
- Different languages in future.
- Localised templates and communication preferences.
- Configurable tax and billing rules where necessary.

The platform must support small businesses, medium-sized businesses and larger organisations.

---

# 2. TECHNOLOGY AND DEVELOPMENT PRINCIPLES

First inspect the existing repository.

Do not blindly replace an existing working architecture. Identify what is already implemented, what can be reused and what needs improvement.

Preferred technology stack:

### Frontend
- Next.js App Router, latest stable compatible version.
- React.
- TypeScript with strict mode.
- Tailwind CSS.
- shadcn/ui.
- Lucide icons.
- Framer Motion for meaningful animations.
- React Hook Form.
- Zod validation.
- Recharts for analytics.

### Backend
- Next.js server-side architecture.
- Server Actions or API routes where appropriate.
- Secure server-only integrations.
- PostgreSQL.
- Prisma or Drizzle ORM, selected after examining the existing project.
- Background job processing for scheduled automation and messaging.
- Redis and a persistent queue where required.
- A reliable worker architecture.

### Infrastructure
- Vercel-compatible frontend deployment.
- A suitable persistent background worker deployment.
- PostgreSQL hosting with backups.
- Object storage where needed.
- Resend or another modular email provider if email is implemented.
- Groq API for AI.
- Arkesel and Hubtel for SMS.

Use Context7 to verify current documentation for the libraries and providers being implemented.

Use Playwright for end-to-end testing.

Use the available design and UI MCP tools where helpful.

Do not invent API endpoints, SDK methods or integration behaviour. Verify against official documentation.

### Important architecture principles
- Modular architecture.
- Multi-tenant isolation.
- Secure authentication.
- Server-side secrets.
- Reusable components.
- Reusable service layers.
- Database migrations.
- Persistent background jobs.
- Strong input validation.
- Audit logging.
- Error handling.
- Idempotency.
- Automated testing.
- Production-ready documentation.

Avoid unnecessary complexity, but do not compromise the reliability of the core system.

---

# 3. MULTI-TENANT SAAS ARCHITECTURE

CustomerLoop must support multiple independent businesses.

Each business must have its own isolated workspace.

A tenant must never be able to access another tenant's:
- Customers.
- Customer records.
- Transactions.
- Campaigns.
- Automations.
- Messages.
- API credentials.
- Integrations.
- Staff.
- Reports.
- Subscription information.
- AI usage records.

Implement tenant isolation at the database and backend levels.

Use PostgreSQL row-level security where supported and appropriate.

Every tenant-owned record must be associated with the correct tenant.

Never trust a tenant ID supplied by the browser as proof of access.

Always derive tenant access from the authenticated server-side session and authorised membership.

## User roles

Implement role-based access control.

Suggested roles:

**Platform Super Admin**
- Manage the entire CustomerLoop platform.
- View platform-wide subscription statistics.
- Manage tenants.
- Suspend or reactivate accounts.
- Manage subscription plans.
- View platform-wide AI usage and cost information.
- Monitor provider integration health.
- Manage global platform settings.
- View audit logs.
- Manage support and operational settings.

**Business Owner**
- Full control of their business workspace.
- Manage customers.
- Manage staff.
- Configure integrations.
- Create campaigns.
- Create automations.
- View reports.
- Manage subscription and billing.

**Business Admin**
- Manage day-to-day business operations.
- Manage customers, campaigns and automations according to permissions.
- Manage staff permissions where authorised.

**Marketing Manager**
- Manage campaigns.
- Manage customer segments.
- Create messages.
- View campaign analytics.
- Manage approved marketing automations.

**Staff**
- Access assigned customers.
- Manage follow-up tasks.
- Record interactions.
- Update permitted customer information.

Support custom permissions where practical.

---

# 4. BUSINESS ONBOARDING

Create a polished onboarding experience.

A new business should be able to register and configure its workspace without technical assistance.

Collect:

- Business name.
- Business email.
- Business phone number.
- Country.
- Business address.
- Website, if available.
- Industry.
- Business size.
- Business timezone.
- Preferred currency.
- Default communication channel.
- Business logo.
- Business description.

## Industry selection

Provide industry options including:

- Retail.
- Fashion and clothing.
- Restaurants and food services.
- Beauty and salons.
- Healthcare and clinics.
- Hospitality and hotels.
- Automotive.
- Real estate.
- Education.
- E-commerce.
- Professional services.
- Financial services.
- Tourism.
- Fitness and wellness.
- Other.

Allow custom industries.

## Dynamic industry configuration

The platform should adapt to the selected business industry.

Examples:

**Retail and fashion**
- Purchase history.
- Product preferences.
- Preferred categories.
- Restock interest.
- Purchase frequency.

**Restaurants**
- Dining frequency.
- Favourite meals.
- Reservation history.
- Birthday preferences.
- Branch preferences.

**Beauty and salons**
- Service history.
- Appointment dates.
- Preferred stylist.
- Treatment history.
- Recommended return dates.

**Healthcare**
- Appointment history.
- Follow-up requirements.
- Patient communication preferences.
- Strict privacy controls.

**Automotive**
- Vehicle details.
- Service history.
- Maintenance dates.
- Next service reminders.

**Real estate**
- Property interests.
- Enquiry history.
- Viewing dates.
- Follow-up status.

Do not create separate applications for each industry.

Use configurable industry templates, dynamic fields, tags and automation templates.

Allow businesses to add, edit and remove custom fields.

---

# 5. MAIN APPLICATION NAVIGATION

Build a clean and intuitive dashboard with the following main sections:

1. Overview
2. Customers
3. Customer Segments
4. Follow-up Tasks
5. Automation
6. Birthdays and Occasions
7. Campaigns
8. Communication Centre
9. Appointments and Reminders
10. Loyalty and Retention
11. Feedback and Reviews
12. AI Assistant
13. Analytics and Reports
14. Integrations
15. Team Management
16. Settings

The navigation must be responsive.

Use a professional SaaS dashboard design with a clear information hierarchy.

Do not overload the interface.

Prioritise usability for business owners who are not technically experienced.

---

# 6. CUSTOMER DATABASE AND CRM

The customer database is one of the most important components.

Build a complete customer management system.

## Customer information

Support:

- First name.
- Last name.
- Full name.
- Phone number.
- Email.
- Country.
- Birthday.
- Anniversary.
- Other important dates.
- Customer category.
- Tags.
- Customer status.
- Communication preferences.
- Marketing consent.
- Customer source.
- Assigned staff member.
- Notes.
- Custom fields.
- Date created.
- Last interaction.
- Last purchase.
- Total purchases.
- Total customer value.
- Purchase frequency.

Do not require every field.

Businesses should configure which fields matter to their operations.

## Customer profile

Each customer must have a detailed profile page.

Include:

- Contact information.
- Customer tags.
- Customer status.
- Interaction timeline.
- Purchase history.
- Appointment history.
- Communication history.
- Follow-up history.
- Feedback.
- Customer notes.
- Important dates.
- Customer value.
- AI-generated insights where available.

Provide quick actions:
- Send SMS.
- Create follow-up task.
- Add note.
- Add tag.
- Update customer.
- Schedule reminder.
- Record purchase.
- View activity.

## Customer import

Implement CSV and Excel import where technically supported.

Include:
- File upload.
- Column mapping.
- Field matching.
- Data validation.
- Phone number normalisation.
- Duplicate detection.
- Import preview.
- Error reporting.
- Import history.

Never silently import invalid records.

## Customer export

Allow authorised users to export customer information.

Respect permissions, consent requirements and tenant boundaries.

## Duplicate detection

Identify potential duplicate customers using phone numbers, email addresses and configurable matching rules.

Allow authorised staff to review and merge duplicates safely.

Preserve relevant customer activity during merges.

---

# 7. CUSTOMER SEGMENTATION

Build a dynamic customer segmentation engine.

Businesses should be able to create segments using filters such as:

- Customer creation date.
- Last purchase date.
- Purchase frequency.
- Total spending.
- Customer status.
- Tags.
- Birthday month.
- Country.
- Customer source.
- Last interaction.
- Appointment history.
- Custom fields.
- Consent status.

Support AND and OR conditions.

Examples:

**Inactive customers**
Customers who have not purchased within 60 days.

**High-value customers**
Customers whose lifetime value exceeds a configurable amount.

**Birthday customers**
Customers whose birthdays fall within the next seven days.

**New customers**
Customers created within the last 30 days.

**Repeat customers**
Customers with more than three recorded purchases.

Allow businesses to save segments and reuse them in campaigns and automations.

Segment membership must update automatically when customer data changes.

---

# 8. CUSTOMER RETENTION ENGINE

This is the central business logic of CustomerLoop.

Build a retention engine that helps businesses understand and improve customer relationships.

Implement configurable retention rules.

Examples:

- Customer has not purchased for 30 days.
- Customer has not visited for 45 days.
- Customer has not booked another appointment.
- Customer has not responded to an important follow-up.
- Customer has not interacted for a configurable period.
- Customer has reached a specific purchase milestone.

Allow each business to configure its own inactivity thresholds.

Do not assume every industry has the same retention cycle.

## Retention metrics

Track metrics such as:

- Customer retention rate.
- Repeat purchase rate.
- Customer churn rate.
- Customer lifetime value.
- Purchase frequency.
- Average purchase value.
- Reactivated customers.
- Inactive customers.
- At-risk customers.
- Customer engagement.
- Campaign conversion where measurable.

Metrics must be calculated from real recorded data.

Do not assume an SMS delivery means a customer purchased or returned.

Clearly distinguish actual transactions from communication engagement.

## Customer health indicators

Introduce explainable customer status indicators:

- New.
- Active.
- Engaged.
- At Risk.
- Inactive.
- Reactivated.
- VIP.

Allow configurable business rules.

AI can recommend changes, but should not silently rewrite important customer classifications.

---

# 9. FOLLOW-UP TASK MANAGEMENT

Create a dedicated follow-up management system.

Businesses must be able to:

- Create follow-up tasks.
- Assign tasks to staff.
- Set due dates.
- Set priority.
- Add notes.
- Link tasks to customers.
- Track completion.
- Record outcomes.
- Create recurring follow-up tasks.
- View overdue tasks.
- Filter by assigned staff member.

Examples:

- Call a customer after a purchase.
- Follow up after a quotation.
- Contact a customer who has not returned.
- Check on a complaint.
- Follow up after a service.
- Contact a customer after an appointment.

Allow automations to create follow-up tasks automatically.

---

# 10. BIRTHDAYS, ANNIVERSARIES AND IMPORTANT DATES

Build a dedicated occasions management system.

Support:
- Birthdays.
- Wedding anniversaries.
- Customer anniversaries.
- First-purchase anniversaries.
- Membership anniversaries.
- Other custom dates.

Businesses should be able to configure automatic messages.

Examples:

"Happy birthday, Ama! We appreciate having you as part of our community. Enjoy your special day."

"Thank you for choosing us. It has been one year since your first purchase, and we truly appreciate your continued support."

Include:
- Message templates.
- Personalisation variables.
- Scheduled delivery.
- Timezone-aware scheduling.
- Preview.
- Test sending.
- Consent validation.
- Delivery tracking.

Prevent duplicate messages for the same occasion.

---

# 11. AUTOMATION ENGINE

The automation engine must be a foundational platform service.

Do not build birthdays, inactivity reminders, campaigns and appointment reminders as completely separate systems.

Build a reusable workflow engine that powers them.

## Workflow triggers

Support:

- Customer created.
- Customer updated.
- Customer added to a segment.
- Purchase recorded.
- Appointment created.
- Appointment approaching.
- Appointment missed.
- Birthday approaching.
- Anniversary approaching.
- Customer becomes inactive.
- Customer becomes at risk.
- Feedback received.
- Complaint submitted.
- Customer status changed.
- Scheduled date and time.
- Manual trigger.

## Workflow conditions

Support:

- Customer tags.
- Customer status.
- Purchase amount.
- Purchase frequency.
- Days since purchase.
- Days since interaction.
- Customer segment.
- Consent status.
- Country.
- Custom field values.
- Appointment status.
- Business-specific rules.

## Workflow actions

Support:

- Send SMS.
- Create follow-up task.
- Assign task.
- Add customer tag.
- Remove customer tag.
- Update customer status.
- Notify staff.
- Wait or delay.
- Send feedback request.
- Add customer to a segment.
- Create a campaign action.
- Send email in a future channel implementation.
- Trigger approved webhook integrations.

## Workflow builder

Create a visual workflow builder.

Users should be able to create workflows using a straightforward interface.

Provide:

- Trigger selection.
- Condition blocks.
- Action blocks.
- Delay blocks.
- Workflow preview.
- Save draft.
- Activate.
- Pause.
- Archive.
- Test workflow.
- Execution history.

Avoid creating a complicated technical interface.

Use templates to make common workflows easy to activate.

## Workflow reliability

Implement:

- Persistent job queues.
- Scheduled execution.
- Idempotency.
- Retry policies.
- Exponential backoff.
- Dead-letter handling.
- Failed execution tracking.
- Duplicate prevention.
- Worker restart recovery.
- Timezone awareness.
- Execution logs.

Never rely on browser timers to execute scheduled workflows.

A workflow must continue to work even when the user closes their browser.

Require explicit approval before activating workflows that can send messages to customers.

---

# 12. CAMPAIGN MANAGEMENT

Create a complete campaign management module.

Campaign types:

- Promotions.
- Birthday campaigns.
- Customer appreciation.
- Seasonal campaigns.
- Product announcements.
- New arrivals.
- Win-back campaigns.
- Clearance campaigns.
- Holiday campaigns.
- Feedback campaigns.
- Loyalty campaigns.

## Campaign creation

Allow users to:

1. Choose a campaign type.
2. Select a communication channel.
3. Select a customer segment.
4. Create or generate a message.
5. Insert personalisation variables.
6. Preview the message.
7. Send a test message.
8. Review recipient counts.
9. Approve the campaign.
10. Send immediately or schedule it.

Support recurring campaigns where appropriate.

## Personalisation variables

Examples:

- {{first_name}}
- {{last_name}}
- {{business_name}}
- {{birthday}}
- {{customer_name}}
- {{purchase_date}}
- {{loyalty_points}}

Validate variables before sending.

Prevent broken placeholders from reaching customers.

## Campaign analytics

Track:

- Total recipients.
- Queued.
- Submitted.
- Delivered.
- Failed.
- Rejected.
- Pending.
- Unknown.
- Provider error details.
- Campaign execution time.

Do not report a submitted message as delivered.

Where conversion tracking is available, measure actual conversions using recorded transactions or other verified business events.

---

# 13. SMS PROVIDER INTEGRATIONS: ARKESEL AND HUBTEL

This platform will use a Bring Your Own Provider model.

Businesses connect their own SMS accounts.

**Sunleon does not operate a shared SMS wallet and does not pay SMS charges on behalf of businesses.**

The business pays its SMS provider directly.

Initial providers:

1. Arkesel.
2. Hubtel.

Official documentation:

Arkesel:
https://developers.arkesel.com/

Hubtel:
https://developers.hubtel.com/

Use the official documentation to verify the current API authentication, message submission, sender ID configuration, delivery reports and webhook support.

Do not invent endpoints or assume both providers behave identically.

## Integration experience

Each business should be able to:

- Select Arkesel or Hubtel.
- Enter its API credentials.
- Configure an approved sender ID.
- Test the connection.
- Save the integration.
- Activate or deactivate the provider.
- View integration health.
- View message logs.
- Rotate credentials.
- Select its active provider.

Allow multiple provider configurations if supported.

The business must explicitly choose the active provider.

Do not silently switch providers when one fails unless the business has explicitly configured and authorised fallback behaviour.

## Security

- Encrypt credentials at rest.
- Never expose credentials to the browser.
- Never return raw secrets through API responses.
- Mask credentials in the interface.
- Use server-only integration services.
- Support credential rotation.
- Record integration changes in audit logs.

## Messaging reliability

Implement a common SMS provider adapter interface.

For example:

- sendMessage()
- checkConnection()
- getDeliveryStatus() where supported
- processWebhook()
- validateConfiguration()

Use provider-specific implementations behind the common interface.

Implement:

- Delivery reports.
- Webhook signature verification where supported.
- Duplicate webhook protection.
- Idempotency.
- Rate limits.
- Retry handling.
- Message status tracking.
- Provider error tracking.
- Message logs.

Support the following message states:

- Queued.
- Submitted.
- Delivered.
- Failed.
- Rejected.
- Pending.
- Unknown.

Do not fake delivery status when the provider does not supply it.

The platform should be designed to support additional SMS providers in the future.

---

# 14. COMMUNICATION CENTRE

Build a unified communication centre.

Initially, implement SMS properly.

Design the architecture to support:

- SMS.
- WhatsApp.
- Email.
- Other channels in future.

Do not create non-functional integrations just to show additional channels.

The communication centre should include:

- Outgoing messages.
- Incoming messages where supported.
- Message history.
- Customer-linked conversations.
- Delivery statuses.
- Failed messages.
- Search.
- Filters.
- Message details.
- Provider information.
- Retry controls where safe.
- Communication preferences.

Every communication should be linked to the relevant tenant and customer where identifiable.

---

# 15. APPOINTMENTS AND REMINDERS

Create a configurable appointments module.

Businesses should be able to:

- Create appointments.
- Link appointments to customers.
- Select services.
- Assign staff.
- Select date and time.
- Record appointment status.
- Reschedule.
- Cancel.
- Add notes.

Appointment statuses:

- Scheduled.
- Confirmed.
- Completed.
- Cancelled.
- Missed.
- Rescheduled.

Support automated:

- Booking confirmations.
- Appointment reminders.
- Rescheduling notifications.
- Missed appointment follow-ups.
- Post-service messages.
- Return-visit reminders.

Make appointment automation reusable by other industries.

---

# 16. LOYALTY AND CUSTOMER APPRECIATION

Build a configurable loyalty and appreciation module.

Potential features:

- Customer points.
- Purchase milestones.
- VIP customer identification.
- Loyalty rewards.
- Appreciation messages.
- Repeat purchase incentives.
- Customer anniversary rewards.
- Referral tracking in a future phase.

Allow businesses to configure their own loyalty rules.

Do not impose one universal points system on every industry.

Clearly record how points are earned, adjusted, redeemed or expired.

Maintain a transaction ledger for loyalty points.

---

# 17. FEEDBACK, REVIEWS AND COMPLAINT MANAGEMENT

Build a customer feedback system.

Support:

- Feedback requests.
- Rating collection.
- Customer comments.
- Complaints.
- Satisfaction tracking.
- Issue categorisation.
- Assigned staff member.
- Resolution status.
- Follow-up reminders.

Complaint statuses:

- New.
- Assigned.
- In Progress.
- Awaiting Customer.
- Resolved.
- Closed.

Allow businesses to create automated follow-ups after a complaint is resolved.

Support feedback request links and simple feedback forms.

Do not send promotional messages to customers who have opted out of marketing communications.

Service-related communications must be handled according to the applicable communication preferences and legal requirements.

---

# 18. AI ASSISTANT: SUNLEON-MANAGED GROQ AI GATEWAY

This is a critical architectural decision.

**Sunleon provides and manages the AI infrastructure.**

Businesses using CustomerLoop must not be required to bring their own Groq, OpenAI, Gemini or other AI API keys.

We already have a Groq API key that will be used for the initial implementation.

Use Groq as the initial AI provider.

Official documentation:
https://console.groq.com/docs

Verify the current Groq API documentation, supported models, authentication, request format, rate limits and model availability before implementation.

Do not assume a model name will remain available forever.

Make the model configurable through environment variables.

## Central AI Gateway

Create a central service called the Sunleon AI Gateway.

All AI functionality in CustomerLoop must route through this gateway.

Do not scatter direct Groq API calls across components, pages or unrelated service files.

Suggested architecture:

Application features
    |
    v
CustomerLoop AI service
    |
    v
Sunleon AI Gateway
    |
    v
Groq provider adapter
    |
    v
Groq API

The gateway must be reusable across future Sunleon products.

Design provider adapters so additional AI providers can be added later without rewriting the application.

Potential future providers:
- OpenAI.
- Anthropic.
- Google Gemini.
- Other compatible providers.

Do not implement unnecessary providers now.

## Environment variables

Use server-side environment variables.

Example:

GROQ_API_KEY=
GROQ_MODEL=
AI_GATEWAY_ENABLED=true

Use the actual model selected after verifying current Groq availability.

Never commit the API key.

Never expose it through NEXT_PUBLIC variables.

Never send it to the browser.

Never log raw API credentials.

Provide a clear .env.example file with placeholder values only.

## AI features

The AI assistant should help businesses:

### Message generation
- Write birthday messages.
- Write anniversary messages.
- Create promotional SMS.
- Create customer appreciation messages.
- Write win-back messages.
- Create appointment reminders.
- Write feedback requests.
- Rewrite messages in different tones.
- Shorten messages to fit SMS limits.
- Personalise messages.

### Customer insights
- Identify customers who may be at risk.
- Explain inactivity patterns.
- Suggest customer segments.
- Identify repeat purchase opportunities.
- Highlight high-value customer groups.
- Suggest retention strategies.
- Summarise customer activity.

### Campaign assistance
- Recommend campaign ideas.
- Generate campaign content.
- Suggest suitable audiences.
- Improve campaign wording.
- Explain campaign performance.
- Suggest improvements based on actual campaign data.

### Business insights
- Summarise retention performance.
- Explain customer trends.
- Identify unusual changes.
- Recommend practical next steps.
- Provide industry-specific retention suggestions.

### Workflow assistance
- Suggest suitable automations.
- Explain automation templates.
- Recommend follow-up timing.
- Suggest conditions and actions for workflows.

## Tenant-specific AI context

AI requests must only access data belonging to the authenticated tenant.

Never allow the AI gateway to query arbitrary tenant information.

The server must authenticate the user, verify tenant membership and permissions, retrieve only authorised information and construct the AI request.

Use data minimisation.

Do not send unnecessary sensitive customer information to Groq.

Where possible, aggregate or anonymise customer data before AI analysis.

Do not expose internal database credentials or unrestricted database access to the model.

## AI usage tracking and commercial controls

Sunleon pays Groq for AI usage.

CustomerLoop businesses pay Sunleon through their subscriptions.

Create an AI usage management system.

Track, where available:

- Tenant ID.
- User ID.
- AI task type.
- Model used.
- Input tokens.
- Output tokens.
- Total tokens.
- Request status.
- Estimated cost where reliable pricing data is configured.
- Timestamp.
- Request identifier.

Do not invent token counts or cost values.

If Groq returns usage information, store it.

If pricing is configured, calculate estimated cost using the configured pricing table.

Do not hardcode prices throughout the application.

## Subscription AI allowances

Create configurable AI usage limits per subscription plan.

For example:

- Starter: limited AI allowance.
- Growth: moderate AI allowance.
- Business: higher AI allowance.
- Enterprise: configurable allowance.

The actual limits must be controlled from the Super Admin dashboard.

Support:
- Usage tracking.
- Usage warnings.
- Monthly allowance resets.
- Rate limits.
- Daily request limits where appropriate.
- AI feature availability by plan.
- Admin adjustments.
- Usage history.

When a tenant reaches its allowance, explain that the limit has been reached.

Do not silently continue unlimited paid usage.

## AI reliability

Implement:
- Request timeouts.
- Safe retries for appropriate failures.
- Rate limiting.
- Error handling.
- Provider health monitoring.
- Structured response validation.
- Model configuration.
- Usage logging.
- Request IDs.
- Clear user-facing errors.

Do not automatically fall back to a more expensive provider.

AI must never autonomously send bulk campaigns or activate customer-facing workflows without explicit authorised business approval.

AI is an assistant and decision-support system, not an unrestricted autonomous operator.

---

# 19. ANALYTICS AND REPORTING

Create a comprehensive analytics dashboard.

Display useful business insights, not decorative numbers.

Overview cards should include:

- Total customers.
- New customers.
- Active customers.
- Inactive customers.
- At-risk customers.
- Reactivated customers.
- Repeat customers.
- Total recorded purchases.
- Retention rate.
- Campaign performance.
- Pending follow-ups.

Create charts for:

- Customer growth.
- Customer activity.
- Customer retention trends.
- Repeat purchase trends.
- Inactive customer trends.
- Campaign delivery.
- Campaign performance.
- Customer segmentation.
- Purchase trends where transaction data exists.

Provide date filters:
- Today.
- Last 7 days.
- Last 30 days.
- Last 90 days.
- This month.
- Last month.
- Custom range.

Allow authorised users to export reports.

Every metric must have a clear definition.

Do not display fabricated sample metrics in production dashboards.

Use onboarding empty states where real data does not yet exist.

---

# 20. TRANSACTION AND PURCHASE RECORDING

The platform needs real business activity data to calculate retention.

Build a transaction recording system.

Allow businesses to:

- Record a purchase.
- Record a service.
- Record a booking.
- Record a transaction amount.
- Select a customer.
- Add products or services.
- Record the transaction date.
- Record branch or location.
- Add notes.
- Import transactions where supported.

Design the architecture so future POS and e-commerce integrations can feed transactions into CustomerLoop.

A transaction must be distinguishable from a campaign message, appointment or customer interaction.

Use real recorded transactions for purchase and lifetime-value calculations.

---

# 21. TEAM MANAGEMENT

Allow business owners to invite staff members.

Support:
- Email invitations.
- Roles.
- Permissions.
- Staff activation.
- Staff deactivation.
- Customer assignment.
- Follow-up assignment.
- Activity history.

Ensure one tenant cannot invite or manage users in another tenant's workspace.

---

# 22. SUBSCRIPTIONS AND BILLING

CustomerLoop is a subscription SaaS product operated by Sunleon Router Enterprise.

Businesses pay Sunleon for platform access.

Create configurable plans:

- Starter.
- Growth.
- Business.
- Enterprise.

Plan limits may include:

- Number of customers.
- Number of staff.
- Number of automations.
- Campaign capabilities.
- AI allowance.
- Advanced analytics.
- Data export.
- Integration access.
- Support level.

The Super Admin must be able to change plan limits without editing application code.

## Important billing separation

There are three separate financial systems:

**1. CustomerLoop subscription**
The business pays Sunleon for platform access.

**2. AI usage**
Sunleon pays Groq and manages AI usage allowances for each business through its subscription.

**3. SMS charges**
The business pays Arkesel or Hubtel directly using its own provider account.

Never combine these into one wallet.

Build a modular billing architecture.

Paystack and Stripe may be considered as payment providers, but verify current merchant eligibility, supported countries, currencies and integration requirements before implementing.

Do not hardcode a payment provider into the billing domain.

---

# 23. SUPER ADMIN DASHBOARD

Build a separate platform administration area.

Only authorised Sunleon platform administrators can access it.

Include:

- Total registered businesses.
- Active businesses.
- Suspended businesses.
- Subscription distribution.
- Subscription revenue where verified.
- Tenant activity.
- AI usage across tenants.
- Groq request statistics.
- Estimated AI expenditure where pricing is configured.
- AI provider health.
- SMS integration health where observable.
- Failed job monitoring.
- Background worker status.
- Platform errors.
- Audit logs.
- Subscription plan management.
- Tenant management.
- Platform configuration.

Never expose one tenant's private customer records to another tenant or ordinary platform user.

Use carefully controlled administrative permissions and audit sensitive access.

---

# 24. DATABASE DESIGN

Design a properly normalised relational database.

The schema should cover at least the following entities, adapting names and relationships to the chosen ORM:

### Identity and tenancy
- users
- tenants
- tenant_memberships
- roles
- permissions
- invitations
- subscriptions
- subscription_plans

### Business configuration
- business_profiles
- business_locations
- industries
- industry_templates
- custom_field_definitions
- business_settings

### Customer management
- customers
- customer_addresses
- customer_tags
- tags
- customer_custom_field_values
- customer_notes
- customer_interactions
- customer_segments
- segment_rules
- segment_memberships

### Business activity
- transactions
- transaction_items
- products_or_services
- appointments
- appointment_services
- customer_events

### Retention
- customer_health_snapshots
- retention_rules
- loyalty_accounts
- loyalty_transactions

### Follow-ups
- follow_up_tasks
- task_comments
- task_assignments

### Automation
- workflows
- workflow_versions
- workflow_triggers
- workflow_nodes
- workflow_executions
- workflow_execution_steps
- scheduled_jobs
- job_attempts

### Campaigns and communication
- campaigns
- campaign_recipients
- message_templates
- messages
- message_events
- communication_preferences
- consent_records
- suppression_records

### Integrations
- integrations
- integration_credentials
- integration_events
- provider_webhook_events

### Feedback
- feedback_requests
- feedback_responses
- complaints
- complaint_updates

### AI
- ai_requests
- ai_usage_records
- ai_model_configurations
- ai_tenant_allowances

### Platform operations
- audit_logs
- notifications
- system_settings
- support_records where required.

Do not blindly create every table without considering relationships.

Document the schema and indexes.

Use migrations.

Use appropriate unique constraints, foreign keys and indexes.

Ensure tenant-owned records are properly isolated.

---

# 25. BACKGROUND JOBS AND SCHEDULING

This is a critical part of the platform.

Birthdays, campaigns, follow-ups, scheduled messages and automations must execute reliably.

Build a persistent background job system.

Possible responsibilities:

- Scheduled campaign execution.
- Birthday checks.
- Anniversary checks.
- Inactivity checks.
- Workflow delays.
- Appointment reminders.
- Follow-up task creation.
- Message delivery.
- Delivery status reconciliation.
- Webhook processing.
- Periodic analytics aggregation.

Use a suitable queue and worker architecture.

Do not rely on:
- Browser timers.
- An open dashboard.
- Client-side JavaScript.
- In-memory scheduling.
- Unreliable long-running serverless requests.

The system must survive application restarts.

Implement job locking, retries, idempotency, observability and dead-letter handling.

For recurring schedules, respect each tenant's timezone.

Document how the frontend, database, queue and worker are deployed.

---

# 26. SECURITY, PRIVACY AND COMPLIANCE

CustomerLoop stores personal customer information.

Treat security and privacy as core requirements.

Implement:

- Secure authentication.
- Authorisation checks.
- Tenant isolation.
- Server-side secret management.
- Encrypted integration credentials.
- Input validation.
- Rate limiting.
- Secure file uploads.
- CSRF protection where applicable.
- Secure webhook processing.
- Audit logs.
- Data export.
- Data deletion workflows.
- Backup and recovery planning.
- Appropriate retention policies.

## Customer consent

Create consent management.

Track:
- Marketing consent.
- Communication channel.
- Consent status.
- Consent source.
- Consent timestamp.
- Withdrawal timestamp where applicable.

Support opt-out and suppression lists.

Ensure promotional campaigns exclude customers who have withdrawn the relevant consent.

Support STOP or equivalent opt-out handling where provider and local requirements permit.

Respect applicable data protection, electronic communications and marketing requirements in the countries where businesses operate.

Healthcare and other sensitive industries must have additional access controls and data-minimisation safeguards.

Do not claim legal compliance merely because a consent checkbox exists.

Document the privacy and security assumptions.

---

# 27. USER INTERFACE AND EXPERIENCE

The platform must look and feel like a polished modern SaaS product.

The interface should be professional, minimal, intuitive and visually consistent.

Avoid generic template-like dashboards.

Use strong visual hierarchy and clear navigation.

## Design direction

Aim for:
- Modern SaaS aesthetic.
- Clean typography.
- Thoughtful spacing.
- Consistent colour system.
- Beautiful dashboard cards.
- Clear data tables.
- Elegant charts.
- Useful empty states.
- Meaningful micro-interactions.
- Responsive layouts.
- Accessible components.
- Clear loading and error states.

Use animations carefully.

Do not animate everything.

The product must be comfortable to use daily.

## Important pages

Build polished versions of:

1. Login and registration.
2. Onboarding.
3. Main dashboard.
4. Customer list.
5. Customer profile.
6. Customer segmentation.
7. Follow-up tasks.
8. Automation builder.
9. Campaign creation.
10. Campaign details and analytics.
11. Communication centre.
12. Birthdays and occasions.
13. Appointments.
14. Loyalty.
15. Feedback and complaints.
16. AI assistant.
17. Analytics.
18. Integrations.
19. Team management.
20. Business settings.
21. Subscription and billing.
22. Super Admin.

## UX requirements

- Responsive sidebar.
- Mobile navigation.
- Search.
- Filters.
- Pagination.
- Sorting.
- Confirmation dialogs.
- Toast notifications.
- Skeleton loading states.
- Empty states.
- Error states.
- Form validation.
- Accessible controls.

Avoid dead buttons and decorative controls that do nothing.

Every visible action must either work or be clearly identified as unavailable or planned.

---

# 28. PRODUCT LANDING PAGE

Build a professional public marketing website for CustomerLoop.

It should explain the product clearly to businesses.

Suggested messaging:

**Headline:**
Turn Customer Relationships Into Repeat Business.

**Supporting message:**
CustomerLoop helps businesses organise customer information, automate follow-ups, recover inactive customers and build stronger customer relationships.

Include:
- Hero section.
- Product preview.
- Key benefits.
- Customer management.
- Automated follow-ups.
- Campaigns.
- AI assistance.
- Analytics.
- Industry use cases.
- Pricing.
- FAQs.
- Contact and registration CTAs.

Avoid exaggerated claims and fake customer testimonials.

Make the brand feel credible to both Ghanaian and international businesses.

Position Sunleon Router Enterprise as the platform owner and developer.

---

# 29. TESTING AND QUALITY ASSURANCE

Testing is mandatory.

Do not consider a feature complete because its page renders.

Implement tests for the actual business logic.

## Unit tests

Test:
- Customer validation.
- Segmentation rules.
- Retention calculations.
- Consent checks.
- Message personalisation.
- Workflow conditions.
- Idempotency.
- Subscription limits.
- AI usage limits.
- Tenant authorisation.

## Integration tests

Test:
- Authentication.
- Tenant isolation.
- Database operations.
- Groq gateway.
- SMS provider adapters.
- Webhook processing.
- Background jobs.
- Campaign execution.
- Subscription logic.

Use mocked external providers where appropriate.

Do not send real customer messages during automated tests.

## End-to-end tests

Use Playwright.

Test complete journeys:

1. Register a business.
2. Complete onboarding.
3. Create a customer.
4. Import customers.
5. Create a segment.
6. Record a transaction.
7. Create a follow-up task.
8. Configure an SMS provider.
9. Create a campaign.
10. Create an automation.
11. Use the AI assistant.
12. Review analytics.
13. Invite a staff member.
14. Verify tenant isolation.

Test on desktop and mobile layouts.

## Security tests

Explicitly test that:
- Tenant A cannot access Tenant B's customers.
- Tenant A cannot access Tenant B's campaigns.
- Tenant A cannot access Tenant B's API credentials.
- A staff user cannot perform owner-only actions.
- A user cannot change their tenant ID to gain access.
- AI requests cannot retrieve another tenant's data.
- API keys never appear in browser responses.
- Webhooks cannot be replayed to create duplicate events.

Run linting, type checking, migrations and production builds.

Fix issues instead of hiding them.

---

# 30. DEVELOPMENT EXECUTION PLAN

Work in phases.

Do not attempt to implement every module in one unstructured pass.

Inspect the current repository and establish the architecture first.

## Phase 0: Repository inspection and technical architecture

- Inspect the existing repository.
- Identify current stack and installed packages.
- Identify existing working features.
- Review database and authentication.
- Review deployment configuration.
- Identify reusable components.
- Identify missing dependencies.
- Create architecture documentation.
- Create a detailed implementation plan.
- Identify risks and external integration requirements.

Do not overwrite working code without understanding it.

## Phase 1: Foundation

Implement:
- Application structure.
- Design system.
- Authentication.
- Tenant creation.
- Tenant membership.
- Role-based permissions.
- Database schema.
- Tenant isolation.
- Business onboarding.
- Business settings.

## Phase 2: CRM

Implement:
- Customer database.
- Customer profiles.
- Customer activity timeline.
- Custom fields.
- Tags.
- Import and export.
- Duplicate detection.
- Search and filtering.
- Customer segmentation.

## Phase 3: Retention and follow-up

Implement:
- Transaction recording.
- Retention calculations.
- Customer health indicators.
- Follow-up tasks.
- Birthday management.
- Important dates.
- Appointment management.

## Phase 4: Automation engine

Implement:
- Workflow data model.
- Trigger system.
- Conditions.
- Actions.
- Delays.
- Persistent queue.
- Worker.
- Execution history.
- Retry and idempotency.
- Workflow builder.

## Phase 5: SMS infrastructure

Implement:
- Common SMS adapter.
- Arkesel integration.
- Hubtel integration.
- Secure credentials.
- Connection testing.
- Sender ID configuration.
- Message sending.
- Webhooks where supported.
- Delivery tracking.
- Provider logs.
- Error handling.

Verify every provider operation against official documentation.

## Phase 6: Campaigns and communication

Implement:
- Message templates.
- Personalisation.
- Campaign builder.
- Customer selection.
- Scheduling.
- Campaign approvals.
- Communication centre.
- Campaign analytics.

## Phase 7: Sunleon AI Gateway

Implement:
- Central AI gateway.
- Groq provider adapter.
- Secure API key configuration.
- Configurable model.
- AI assistant.
- Campaign generation.
- Message generation.
- Customer insights.
- Retention recommendations.
- Usage tracking.
- Tenant AI allowances.
- Super Admin AI monitoring.

Test the gateway independently before connecting all AI features.

## Phase 8: Additional business modules

Implement:
- Loyalty.
- Feedback.
- Complaint management.
- Staff assignment.
- Notifications.
- Advanced analytics.

## Phase 9: Billing and platform administration

Implement:
- Subscription plans.
- Tenant subscriptions.
- Plan limits.
- AI allowances.
- Billing provider abstraction.
- Super Admin dashboard.
- Platform monitoring.
- Audit logs.

## Phase 10: Production readiness

Implement and verify:
- Security review.
- Tenant isolation tests.
- Background worker reliability.
- Database indexes.
- Backup strategy.
- Error monitoring.
- Logging.
- Performance optimisation.
- Mobile responsiveness.
- Accessibility.
- Production build.
- Deployment documentation.
- Environment variable documentation.
- User documentation.

---

# 31. IMPORTANT DEVELOPMENT RULES

Follow these rules throughout implementation.

1. Do not build a fake demo.
2. Do not use static dashboard numbers as real analytics.
3. Do not create buttons that do nothing.
4. Do not expose API keys.
5. Do not mix tenant data.
6. Do not hardcode one industry into the entire product.
7. Do not build separate applications for different industries.
8. Do not use browser timers for critical scheduled work.
9. Do not assume SMS submission means delivery.
10. Do not assume message delivery means a customer made a purchase.
11. Do not allow AI to send campaigns without approval.
12. Do not allow AI to bypass tenant permissions.
13. Do not silently switch SMS providers.
14. Do not combine SMS charges with SaaS subscription billing.
15. Do not make businesses supply their own AI API keys.
16. Do not hardcode Groq model names across the codebase.
17. Do not invent external API functionality.
18. Do not store secrets in source control.
19. Do not sacrifice security for convenience.
20. Do not mark unfinished functionality as production-ready.

Use clear TypeScript types.

Use reusable services and components.

Keep business logic out of presentation components.

Document important architectural decisions.

When a feature depends on an external API credential that is not yet configured, build the integration properly and provide a clear setup state rather than pretending it works.

---

# 32. REQUIRED DOCUMENTATION

Create and maintain:

- README.md
- docs/ARCHITECTURE.md
- docs/DATABASE.md
- docs/TENANCY-AND-SECURITY.md
- docs/AUTOMATION-ENGINE.md
- docs/SMS-INTEGRATIONS.md
- docs/AI-GATEWAY.md
- docs/BACKGROUND-JOBS.md
- docs/BILLING.md
- docs/DEPLOYMENT.md
- docs/ENVIRONMENT-VARIABLES.md
- docs/TESTING.md
- docs/USER-GUIDE.md
- .env.example

Document:
- How to run the project locally.
- How to configure PostgreSQL.
- How to run migrations.
- How to configure Groq.
- How to configure Arkesel.
- How to configure Hubtel.
- How to run background workers.
- How to execute tests.
- How to deploy the frontend and worker.
- How to create the first platform administrator securely.

Never include real API keys in documentation.

---

# 33. FINAL ACCEPTANCE CRITERIA

The platform should not be considered complete until the following core journeys work end to end:

### Business onboarding
A business can register, create a workspace, select an industry, configure its settings and reach its dashboard.

### Customer management
A business can create, edit, search, import, segment and manage customers.

### Customer retention
A business can record transactions, identify inactive customers and track retention indicators using actual data.

### Follow-up
A business can assign follow-up tasks and track completion.

### Automation
A business can configure a workflow that triggers based on a customer event, evaluates conditions, waits when required and executes the correct action.

### SMS
A business can connect its own Arkesel or Hubtel account, test the connection and send messages using its own provider infrastructure.

### Campaigns
A business can create a campaign, select a segment, preview the content, approve it, schedule or send it and review actual provider statuses.

### Birthdays
A business can configure birthday messages that execute at the correct local time without sending duplicates.

### AI
A business can use the CustomerLoop AI assistant through the Sunleon-managed Groq gateway without providing its own API key.

AI usage must be tracked against the tenant's subscription allowance.

### Analytics
A business can view meaningful reports generated from actual customer, transaction and campaign data.

### Security
Tenant isolation, staff permissions, consent enforcement and secret protection must be tested.

### Administration
A Sunleon platform administrator can manage tenants, subscriptions, AI usage and platform operations.

---

# 34. START BUILDING

Begin by inspecting the existing repository.

Then:

1. Report the current project structure and architecture.
2. Identify existing functionality that should be preserved.
3. Identify technical gaps and risks.
4. Propose the database and service architecture.
5. Create the implementation roadmap.
6. Begin Phase 1 implementation.
7. Continue through the phases in a structured manner.
8. Run tests after each major implementation.
9. Fix errors before moving forward.
10. Keep documentation updated.

Do not stop at the planning stage.

Do not ask me to manually make architectural decisions that you can responsibly make using the requirements above.

If a decision materially affects security, cost, reliability or the product's commercial model, explain the trade-off and choose the safest practical option.

If a required external credential is missing, implement the integration structure and tell me exactly which environment variable or provider setup is required.

At the end of each phase, report:

- What was implemented.
- Important files created or modified.
- Database changes.
- Tests executed.
- Test results.
- Outstanding issues.
- Required credentials or deployment actions.
- The next phase.

**The goal is to deliver a real, secure, scalable and commercially usable CustomerLoop SaaS platform owned and operated by Sunleon Router Enterprise, with Groq powering its central AI infrastructure.**