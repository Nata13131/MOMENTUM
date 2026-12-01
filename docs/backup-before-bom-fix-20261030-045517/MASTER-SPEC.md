# MOMENTUM — MASTER SPECIFICATION

## 1. Purpose

MOMENTUM is a unified operating system for matchmaking operators.

The platform manages the complete workflow:

Browser
→ Contact
→ WhatsApp
→ Translation
→ AI
→ Behavioral Intelligence
→ Relationship Development
→ Meeting
→ Outcome

The core philosophy is:

> We do not manage messages.
> We manage movement toward an outcome.

---

# 2. System Architecture

MOMENTUM consists of:

```text
                         MOMENTUM CORE / CLOUD
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
     DATABASE                  AI                 INTEGRATIONS
        │                       │                       │
   Workspaces              Assistant AI             WhatsApp
   Contacts                Autonomous AI            Browser
   Events                  Translation              Payments
   Devices                 Style Profile            SMS
   Licenses                Intelligence             Push
        │
        └───────────────────────┬───────────────────────┘
                                │
                  ┌─────────────┴─────────────┐
                  │                           │
               DESKTOP                     MOBILE
                  │                           │
           Master / Workspace           Workspace
           Browser                      WhatsApp
           WhatsApp                     Translation
           Analytics                    AI
```

The cloud core is the real backend.

MASTER is only an administrative interface.

---

# 3. MOMENTUM CORE

MOMENTUM CORE is responsible for:

* authentication
* authorization
* users
* workspaces
* devices
* database
* events
* AI
* translation
* relationship intelligence
* notifications
* licenses
* billing
* integrations
* security
* audit logs
* system health
* deployment state

The core must continue operating independently of any user's desktop computer.

---

# 4. MASTER

MASTER is the owner / system administration environment.

MASTER can manage:

* users
* workspaces
* devices
* licenses
* infrastructure
* integrations
* security
* deployments
* versions
* system health
* technical usage
* technical costs
* device enrollment
* device revocation

## 4.1 MASTER privacy boundary

MASTER MUST NOT have access to employee relationship content.

MASTER must not be able to view:

* employee conversations
* contact content
* WhatsApp messages
* photos
* AI conversations
* relationship analytics
* Momentum scores
* operator performance analytics
* relationship history

MASTER may see only technical information required to operate the platform.

Example:

```text
Workspace 01 — Online
Workspace 02 — Online
Workspace 03 — Offline
```

This privacy boundary must be enforced server-side.

Hiding information only in the UI is not sufficient.

---

# 5. WORKSPACE

A Workspace is an isolated environment for one operator.

Each Workspace contains:

* Browser
* WhatsApp
* Contacts
* Translation
* AI
* Relationship Intelligence
* Momentum
* Meeting Engine
* Tasks
* Notifications

Employees must not access another employee's Workspace.

Isolation must be enforced at:

* UI
* API
* backend authorization
* database access
* storage access
* device permissions

---

# 6. USER MODES

The owner may have two modes:

## MASTER

Used for:

* system administration
* devices
* workspaces
* licenses
* infrastructure
* security
* deployments
* platform health

## MY WORKSPACE

Used as a normal operator workspace.

It contains:

* Browser
* WhatsApp
* Contacts
* AI
* Translation
* Momentum
* Meetings
* Tasks

The owner must be able to switch between MASTER and MY WORKSPACE.

MASTER permissions must not automatically grant access to employee relationship data.

---

# 7. WHATSAPP AND ANDROID ENVIRONMENTS

## 7.1 Product requirements

Each operator Workspace must support at least four independent original WhatsApp accounts. Additional accounts may be added when supported by the approved architecture and resource limits.

The operator works through the unified MOMENTUM interface. WhatsApp Web and separate Edge/Chrome windows or browser profiles are explicitly excluded as the WhatsApp integration approach.

Each account must keep its own authorization/session and account context. Contacts, conversations, events and other data must retain the originating account ID and must not be merged accidentally. The operator must be able to switch between their authorized accounts within MOMENTUM.

## 7.2 Android application environment

The current candidate architecture is a server-hosted Android environment controlled through a protected remote screen embedded in the MOMENTUM interface. The operator manually installs the original Android application and completes sign-in inside that environment.

The design must not assume that one Android environment automatically equals one WhatsApp account, or that four accounts can safely share one environment. The mapping between Workspace, Android environments and WhatsApp accounts must be explicitly designed and verified in a test pilot before implementation is declared ready.

The following are requirements, not currently implemented or verified capabilities:
- create, open, stop and restart an operator-owned Android environment;
- preserve its application data and sessions on persistent storage;
- show the protected remote screen inside MOMENTUM;
- enforce ownership and organization boundaries on every server request;
- provide a safe, explicit deletion flow with a recovery period defined separately.

## 7.3 Authorization and safety boundaries

The operator manually enters their own phone number and verification code inside the original Android application. MOMENTUM must not request these values in its own forms, store them in its database or logs, intercept SMS or calls, record screen content or keyboard input, or automate registration, sign-in or message sending.

Before a pilot, verify compatibility of the original application with the selected Android image and review the applicable service terms. No compatibility or permission is assumed in advance.

MOMENTUM must not implement account cloning, anti-ban or anti-fraud bypass, rate-limit bypass, mass registration or restriction evasion.

## 7.4 Isolation

Every Android environment must be bound to the appropriate organization, Workspace and owner. Server-side authorization must be checked for every operation and remote-screen session.

An operator may access only their own environments and accounts. An organization administrator may manage organization membership and technical environment status but does not automatically receive the operator's screen, files, application content or credentials. MASTER may administer technical resources without receiving relationship content.

## 7.5 Implementation status

The Android environment manager, remote-screen streaming and server deployment are not implemented merely because these requirements are documented. They must be built and verified separately. A successful desktop build does not prove that WhatsApp integration works.

---

# 8. CONTACT MODEL

Contacts are associated with a Workspace.

A contact may also have channel-specific relationships.

The system must preserve:

* Workspace ID
* WhatsApp account ID
* contact ID
* conversation ID
* event history

The system must not accidentally merge independent WhatsApp account histories.

Future versions may support intentional cross-channel identity linking.

---

# 9. TRANSLATION

Translation is built directly into the conversation interface.

The operator works primarily in Russian.

## Incoming

Display:

```text
ORIGINAL
Russian Translation
```

## Outgoing

The operator writes:

```text
Russian
```

MOMENTUM generates:

```text
Recipient Language
```

The translated version is sent through the permitted communication channel.

Translation should consider:

* conversation history
* context
* emotional tone
* relationship stage
* vocabulary
* operator style

Translation should prioritize natural communication rather than literal word-by-word conversion.

---

# 10. AI ASSISTANT

AI Assistant is an operator-controlled copilot.

Examples:

* suggest a reply
* shorten a message
* change tone
* translate an idea
* suggest the next step
* analyze conversation context
* suggest how to move toward a call
* suggest how to move toward a meeting

The operator remains in control of sending.

---

# 11. AUTONOMOUS AI

Autonomous AI may communicate independently only when explicitly enabled by the operator and within configured limits.

Configuration:

```text
Enabled
Allowed Hours
Maximum Messages
Allowed Topics
Forbidden Topics
Stop Conditions
Escalation Conditions
Operator Style
```

Example scenario:

```text
09:00
↓
Check whether operator has already contacted the person
↓
If not, autonomous scenario may start
↓
Natural conversation
↓
Maximum configured messages
↓
Stop
↓
Notify operator if human attention is required
```

Autonomous AI must operate from MOMENTUM CORE and must not depend on MASTER being online.

Autonomous actions must be logged as system events.

The system must support immediate human takeover.

---

# 12. OPERATOR STYLE PROFILE

Every operator may have a Style Profile.

The profile can learn from operator-approved historical messages.

Signals include:

* average message length
* number of lines
* punctuation
* vocabulary
* emoji frequency
* emoji patterns
* greetings
* question frequency
* humor
* emotionality
* response timing
* common expressions

AI-generated messages should remain consistent with the operator's style.

The system must avoid sudden unnatural stylistic changes.

---

# 13. RELATIONSHIP INTELLIGENCE

MOMENTUM evaluates behavioral signals rather than only text.

Core signals:

* Initiative
* Consistency
* Reciprocity
* Engagement
* Meeting Readiness
* Action vs Words
* Momentum

The system must distinguish between:

```text
What a person says
```

and:

```text
What a person actually does
```

---

# 14. MOMENTUM ENGINE

Momentum represents the current trajectory of a relationship.

Example:

```text
100 ┤                         ●
 90 ┤                    ●────
 80 ┤                ●
 70 ┤            ●
 60 ┤       ●
 50 ┤   ●
    └────────────────────────────
      Day 1  3  5  7  10  14
```

Possible states:

* accelerating
* stable
* slowing
* falling

Momentum must consider both:

* current state
* trajectory over time

---

# 15. WHO SHOULD I WORK WITH NOW?

MOMENTUM should rank contacts by expected opportunity and current behavioral signals.

Example:

```text
WHO SHOULD I WORK WITH NOW?

#1 Thomas — 94

Reasons:
- high initiative
- returns independently
- proposed video call
- concrete meeting signals

Next Action:
Continue call discussion.


#2 Daniel — 86

Reasons:
- high engagement
- good momentum
- little concrete action

Next Action:
Watch for initiative.


#7 Mark — 39

Reasons:
- many messages
- little progression
- repeated meeting discussions without concrete action

Next Action:
Do not spend excessive operator time.
```

The ranking is a recommendation, not an automatic command.

---

# 16. NEXT BEST ACTION

For each active contact the system may recommend a next action.

Examples:

* continue conversation
* ask a question
* respond to initiative
* suggest a call
* discuss a meeting
* clarify a concrete plan
* wait for initiative
* reduce operator attention

The operator remains the final decision maker unless a specific autonomous scenario has been enabled.

---

# 17. ACTION VS WORDS

The system tracks promises and observed behavior.

Example:

```text
PROMISE

Said:
Call tomorrow

Expected:
07 Oct

Observed:
Call received

Result:
FULFILLED
```

Aggregate:

```text
Promises: 12
Fulfilled: 10
Missed: 2

Reliability Signal:
HIGH
```

This signal contributes to Relationship Intelligence.

---

# 18. INITIATIVE ENGINE

Tracks:

* who starts conversations
* who returns after pauses
* who asks questions
* who proposes calls
* who proposes concrete next steps
* who returns to meeting discussions
* who follows through

---

# 19. MEETING ENGINE

Relationship progression:

```text
Conversation
↓
Interest
↓
Regular Contact
↓
Video Call
↓
Meeting Discussion
↓
Concrete Plan
↓
Travel Planning
↓
Meeting Confirmed
↓
Met
↓
Outcome
```

The system should identify where a relationship currently sits in this progression.

---

# 20. EVENT ENGINE

The platform uses structured behavioral events.

Examples:

```text
MESSAGE_RECEIVED
MESSAGE_SENT
RETURN_AFTER_PAUSE
CALL_PROPOSED
CALL_COMPLETED
DATE_DISCUSSION
DATE_CONFIRMED
MEETING_OCCURRED
CONTACT_DROPPED
PROMISE_CREATED
PROMISE_FULFILLED
PROMISE_MISSED
```

Events form the foundation for:

* Momentum
* Relationship Intelligence
* Operator Coach
* Market Memory
* analytics
* predictions

---

# 21. OPERATOR COACH

Operator Coach learns from accumulated conversations and outcomes.

Possible learning checkpoints:

* 50 conversations
* 100 conversations
* 250 conversations
* 500 conversations

The system should identify:

* operator strengths
* operator weaknesses
* where contacts are lost
* where momentum decreases
* where conversations remain too long in text
* where calls are not reached
* where meeting discussions fail
* where concrete plans are not created

The goal is:

> Improve the probability of real outcomes, not merely message quality.

---

# 22. MARKET MEMORY

MOMENTUM gradually builds proprietary structured intelligence.

```text
Conversations
↓
Behavior Events
↓
Relationship Patterns
↓
Outcomes
↓
Market Memory
↓
Better Predictions
```

Market Memory should rely primarily on structured events and outcomes rather than storing arbitrary unstructured conversation content for every purpose.

---

# 23. BROWSER WORKSPACE

Browser is an integrated part of Workspace.

Operators may:

* open websites
* log in manually
* create browser profiles
* open multiple windows
* use isolated cookies
* use isolated storage
* assign network configuration to a profile
* close profiles
* delete profiles

## Close

Closes the browser window while preserving the profile.

## Delete

Deletes the browser profile and its local data after confirmation.

Local data includes, where applicable:

* cookies
* local storage
* cache
* session data
* profile configuration

Browser profiles must be isolated from each other.

Each profile may have its own proxy configuration.

If no proxy is configured, the profile uses the device network configuration.

The Browser Workspace must be based on an existing browser engine.

MOMENTUM must not be designed as a tool for evading restrictions or anti-fraud systems of third-party websites.

---

# 24. REGISTRATION TOOLING

Existing registration tooling owned by the operator remains separate.

MOMENTUM does not rebuild the existing registration bot from scratch.

Future integration may be considered if technically and legally appropriate.

The registration tooling must not be exposed to ordinary employees unless explicitly authorized.

---

# 25. MOBILE

MOMENTUM has two primary interfaces:

```text
Desktop
Mobile
```

Both connect to MOMENTUM CORE.

Mobile must support:

* WhatsApp account switching
* contacts
* conversations
* original + Russian translation
* Russian message composition
* outgoing translation
* AI Assistant
* autonomous AI status
* notifications
* Momentum
* meetings
* tasks

The mobile interface must continue working when the user's main computer is offline.

---

# 26. DEVICE IDENTITY

Each authorized device receives a cryptographic device identity.

Concept:

```text
Device
↓
Device Key Pair
↓
Device Identity
↓
Workspace Authorization
```

The private key remains on the device.

The server validates device identity before granting access.

Copying the application files must not be sufficient to obtain access.

---

# 27. REMOTE WORKSPACE PROVISIONING

A workspace can be provisioned to a new device remotely.

Process:

```text
Install MOMENTUM
↓
One-Time Activation Code
↓
Device Enrollment
↓
MASTER Approval
↓
Device Identity Created
↓
Workspace Authorization
↓
Workspace Sync
```

Activation codes must:

* expire
* be single-use
* be revocable

The old device can be revoked remotely.

Workspace data should not be distributed through simple folder copying.

---

# 28. SECURITY

Security principles:

* server-side authorization
* workspace isolation
* least privilege
* device identity
* encrypted communication
* secure secret storage
* audit logs
* revocable sessions
* revocable devices
* backups
* role-based permissions

The system must assume that application files can be copied.

Security must therefore depend on server-side authorization rather than secrecy of the application folder.

---

# 29. INTERNAL TEAM COMMUNICATION

Internal employee communication is a separate security domain.

AI must NOT:

* read employee internal messages
* analyze employee internal messages
* translate internal messages
* suggest internal replies
* use internal communication as Market Memory

The first version may use Telegram as an external internal communication channel without MOMENTUM AI integration.

A future TEAM Messenger may be developed inside MOMENTUM.

Only authorized owners/admins can manage employee identities and access.

---

# 30. MASTER PRIVACY MODEL

The following separation is mandatory:

```text
                 MOMENTUM CORE
                       │
          ┌────────────┴────────────┐
          │                         │
     ADMIN DOMAIN             WORK DOMAIN
          │                         │
       MASTER                  WORKSPACE
          │                         │
    technical data          relationship data
    devices                 conversations
    licenses                contacts
    infrastructure          AI
    security                Momentum
                             meetings
```

MASTER can administer the platform without receiving relationship content.

This principle must be enforced technically.

---

# 31. PLATFORM GUARDIAN

MOMENTUM contains a platform-health subsystem called:

**MOMENTUM GUARDIAN**

Guardian monitors:

* CPU
* RAM
* disk
* network
* database
* API
* queues
* AI services
* translation
* WhatsApp integrations
* browser services
* mobile synchronization
* notifications
* security
* backups

Guardian detects:

* failures
* slowdowns
* anomalies
* resource exhaustion
* regressions
* repeated errors

Guardian should analyze trends rather than only isolated errors.

---

# 32. HEALTH SCORE

Example:

```text
MOMENTUM HEALTH

94 / 100

Infrastructure       98
Database              97
API                   94
AI                    91
Translation           96
Mobile Sync           89
WhatsApp              93
Browser               95
Security              99
```

The exact scoring algorithm will be defined later.

---

# 33. ROOT CAUSE ANALYSIS

Guardian should correlate:

* logs
* metrics
* traces
* deployments
* errors
* queue length
* database performance
* resource consumption

Example:

```text
Message latency increased
↓
Notification queue increased
↓
Worker load increased
↓
Database query time increased
↓
New query appeared after latest release
↓
Possible regression identified
```

Guardian may provide a probable root cause.

---

# 34. SAFE AUTO-HEALING

Automation levels:

## GREEN — automatic

Examples:

* restart failed worker
* retry failed task
* reconnect service
* clear safe temporary cache
* fail over
* scale worker capacity

## YELLOW — recommendation + approval

Examples:

* database index changes
* algorithm changes
* service configuration changes
* AI pipeline changes

## RED — human approval required

Examples:

* security changes
* permission changes
* deletion
* critical database changes
* license changes
* architecture changes
* destructive operations

AI must not autonomously modify critical production code without appropriate controls.

---

# 35. VERSION INTELLIGENCE

Every release should have:

* version number
* release date
* change description
* affected components
* test results
* deployment status
* rollback version

Guardian compares system health before and after releases.

The system should detect regressions introduced by new versions.

---

# 36. SAFE DEPLOYMENT

New version:

```text
Code Change
↓
Review
↓
Automated Tests
↓
Sandbox
↓
Security Checks
↓
Canary
↓
5%
↓
25%
↓
50%
↓
100%
```

If serious problems are detected:

```text
STOP ROLLOUT
↓
ROLLBACK
↓
ANALYZE
↓
FIX
↓
TEST
↓
RELEASE AGAIN
```

---

# 37. DAILY PLATFORM AGENT

A scheduled AI health analysis should review the platform daily.

Example report:

```text
MOMENTUM DAILY HEALTH

Overall: 94/100

Infrastructure: OK
Database: OK
API: OK
AI: Warning
Translation: OK
WhatsApp: OK
Mobile: Warning
Browser: OK
Security: OK
Backups: OK

Detected:
- increased AI latency
- mobile notification queue growing

Recommendation:
investigate AI provider latency
and notification worker load
```

The Guardian itself must also be monitored so it cannot fail silently.

---

# 38. COST ENGINE

MOMENTUM should track technical resource consumption.

Possible cost categories:

* AI
* translation
* storage
* browser runtime
* infrastructure
* notifications
* external services

MASTER may see:

* technical usage
* technical costs
* workspace resource consumption

MASTER must not see relationship content merely because cost tracking exists.

---

# 39. BILLING AND LICENSES

External customers receive only the workspaces they are licensed for.

Example:

```text
Customer A
├── Workspace 01
├── Workspace 02
└── Workspace 03
```

They must not receive access to:

* MASTER
* other customers
* internal infrastructure
* other workspaces
* internal employee data

Licensing must be enforced server-side.

---

# 40. DATA ISOLATION

Every important object should carry appropriate ownership and scope information.

Examples:

```text
tenant_id
workspace_id
user_id
device_id
whatsapp_account_id
contact_id
conversation_id
```

Authorization must verify scope before returning data.

A valid login alone must not grant access to another Workspace.

---

# 41. BACKUPS

Critical data must be backed up independently from the primary production system.

Backups must support:

* scheduled execution
* retention
* verification
* restoration testing

A backup that has never been restored successfully must not be considered fully reliable.

---

# 42. OBSERVABILITY

The platform should eventually provide:

* structured logs
* metrics
* traces
* health checks
* alerts
* audit logs

Observability is part of the architecture, not an afterthought.

---

# 43. DEVELOPMENT PRINCIPLE

Development sequence:

```text
1. WORKS
2. CONVENIENT
3. BEAUTIFUL
4. INTELLIGENT
5. AUTONOMOUS
6. SCALABLE
```

First create a reliable foundation.

Then improve usability.

Then create the premium interface.

Then add intelligence and autonomy.

---

# 44. DOCUMENTATION

The project must remain understandable without ChatGPT.

Required documentation areas:

```text
README
MASTER-SPEC
ARCHITECTURE
DATABASE
API
SECURITY
AI
BROWSER
WHATSAPP
DEPLOYMENT
CHANGELOG
```

All major architectural decisions should be documented.

All code should be version controlled.

Secrets must not be committed to Git.

---

# 45. NON-NEGOTIABLE PRINCIPLES

1. MASTER cannot access employee relationship content.

2. Workspaces are isolated.

3. Copying application files does not grant authorization.

4. The cloud core is the actual backend.

5. Desktop and mobile are interfaces to the same core.

6. Autonomous AI requires explicit configuration and limits.

7. AI must respect operator style.

8. WhatsApp accounts remain logically independent.

9. Translation is integrated into the conversation interface.

10. Internal employee communication is outside AI analysis.

11. Existing registration tooling is not rebuilt from scratch.

12. Browser profiles are isolated and removable.

13. Critical production changes require safeguards.

14. Platform health is continuously monitored.

15. Backups must be independently verifiable.

16. Security is enforced server-side.

17. The system is designed to survive the loss of any single AI assistant or developer.

---

# 46. CURRENT DEVELOPMENT STATUS

Initial repository created.

Current stage:

```text
Documentation Foundation
```

Completed:

* Git repository
* README
* MASTER-SPEC

Next development stage:

```text
Project Structure
↓
Backend Foundation
↓
Database
↓
Authentication
↓
Workspace Isolation
↓
Desktop Shell
↓
Mobile Foundation
↓
Integrations
↓
AI
↓
Intelligence
```
