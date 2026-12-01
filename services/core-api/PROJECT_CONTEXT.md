# MOMENTUM Core API - Project Context

## 1. Repository
- Path: C:\Users\123\Desktop\MOMENTUM\services\core-api
- Git branch at last check: master
- Last known commit: cb20c41 - Test workspace deletion and device cascade
- Runtime: Node.js v24.21.0; npm 11.19.0
- TypeScript project; PostgreSQL 17
- Docker is unavailable in the current environment.

## 2. Git state at last check
Untracked files:
- src/db/migrations/009_create_organizations.sql
- src/db/migrations/010_create_organization_members.sql
- src/organization/organization.service.ts
- src/organization/organization.types.ts
Do not delete or commit these files without explicit approval.

## 3. Source structure
- src/index.ts: HTTP API routes and server
- src/auth/: sessions, login, passwords, invitations and activation
- src/db/: PostgreSQL connection and SQL migrations
- src/user/: user types and database operations
- src/organization/: organization and membership operations
- src/workspace/: workspace operations and types
- src/device/: device operations, permissions and status policy
- tests/: unit and integration tests

## 4. Global roles and sessions
- Global user roles: owner, admin, operator
- Sessions expire after 24 hours.
- Session lookup uses the current users.role and requires an active user and unexpired session.
- Bearer authentication is handled by src/auth/auth.guard.ts.
- src/auth/set-owner-password.ts targets a hard-coded owner UUID; inspect before changing bootstrap behavior.

## 5. Organizations
- Organization table is introduced by migration 009.
- Organization membership table is introduced by migration 010.
- Organization roles: admin, operator.
- Membership uses organization_id and user_id with a composite primary key.
- A partial unique index allows at most one active organization admin.
- The createOrganization helper creates an organization without assigning its first admin. The separate createOrganizationWithFirstAdminInvitation flow creates the organization, first admin membership, and invitation transactionally.
- addOrganizationMember requires an existing active organization admin, so it cannot bootstrap the first admin.
- Organization-scoped operator invitations create an inactive user and inactive organization membership in one transaction. Successful activation enables both and records user_invitations.used_at.

## 6. Workspaces and devices
- Migration 013 adds workspace organization scope and a composite reference to organization membership.
- New workspace creation requires an active organization admin and an active owner membership in that organization.
- An organization admin can list workspaces within their organization; an operator sees only their own workspace there.
- Direct workspace reads and the global workspace list are owner-scoped. Workspace deletion requires an active admin membership in the same organization.
- Device reads and status changes are restricted to the authenticated device owner; device registration requires an active organization membership and a worker workspace.
- Legacy workspaces with no organization assignment are intentionally hidden by the API until assigned deliberately.

## 7. Current authorization behavior and remaining concerns
- GET /api/v1/users is restricted to the Platform Owner; organization admins cannot request a platform-wide user list.
- GET /api/v1/users/:id allows self access, Platform Owner access, or access by an active organization admin to a user with an active membership in the same active organization.
- Organization membership and workspace endpoints verify active organization membership. Cross-organization workspace and member requests are denied.
- Global phone duplicate checks intentionally return only a boolean and require active membership in the supplied organization. Registry writes also verify the submitting user's active organization membership.
- WhatsApp, contacts, conversations and message storage are not implemented. The workspace UI still shows local demo contacts/messages and stores the session token in localStorage.
- No server deployment configuration or public HTTPS webhook endpoint was found. Login/invitation rate limits and password-change session revocation remain open security work.

## 8. Database and migrations
- Database settings come from environment variables via dotenv. Never request or print .env secrets.
- Migration files include 009-013. Migration 013 adds organization_id to workspaces and leaves ambiguous/unassigned workspaces unscoped.
- The organization/workspace migrations have been applied and checked only on momentum_test. Production database momentum has not been changed.
- No migration ledger or safe production migration runner was identified. Inspect each migration and confirm target database state before applying.
- src/db/005_create_devices.sql remains outside the migrations directory; migration ordering needs review before server deployment.

## 9. Tests
- Test database is momentum_test; never run tests against production database momentum.
- npm test runs the TypeScript build, device/session policy and integration tests, then HTTP integration tests on port 3001.
- The HTTP runner loads dotenv and refuses to start unless DB_NAME is momentum_test.
- Latest verified run: 12 unit/device/session tests passed, including password-change session revocation; HTTP group 14 passed, 0 failed, 1 optional test skipped because MOMENTUM_TEST_TOKEN was not set. The separate HTTP logout scenario passed.
- Current coverage includes workspace and organization access across two organizations, user record scope, organization invitations, device isolation and the boolean-only global phone duplicate check.
- Do not claim tests/build pass without a current command result.

## 10. Collaboration rules
- Communicate in Russian.
- Give one CMD command per step and wait for its complete output before continuing.
- Before editing a file, inspect its current contents.
- Do not modify production data or run tests against production.
- Do not request .env secrets.
- Do not commit unless explicitly requested and approved.
- Preserve existing untracked files.
- Inspect current source before making changes; this document is a map, not a substitute for source code.

## 11. Open architectural and security tasks
1. Review and harden the Platform Owner bootstrap and recovery model.
2. Add login, invitation and duplicate-phone lookup rate limits.
3. Revoke active sessions when organization membership is removed and verify revocation for every password-change path.
4. Replace the demo UI state with authenticated API-backed organization/workspace/contact data.
5. Prepare a server deployment, production migration process, HTTPS and webhook endpoint.
6. Plan server-hosted full Android AVDs, isolated per operator and per Add action; Multi App/cloning is not required. Operators may manually install and authorize their own Android apps (including WhatsApp/Telegram); each enters their own phone number and verification code inside the Android app. MOMENTUM must not persist/log codes, record screens, or automate registration/messaging. No WhatsApp backend integration. Select runtime/provider, remote display, persistent storage and quotas; verify app compatibility and relevant terms before production.

## 12. Freshness
This project context was updated on 2026-10-29. Core API isolation and password-session checks passed on momentum_test; production was not used. The current request is for separate full server-hosted Android AVDs per Add action/operator, without a Multi App cloning layer. Users may manually install apps such as WhatsApp and Telegram; MOMENTUM will not automate their registration or messaging. No WhatsApp API integration is planned. No Android host or deployment configuration is present. The repository has no Docker/reverse-proxy deployment files; Core API currently listens on 127.0.0.1. Provider-neutral pilot prerequisites and rollout sequence are documented in docs/ANDROID-ENVIRONMENT-SERVER-REQUIREMENTS.md.

## 13. MOMENTUM — Product Vision and Principles

### 13.1. Overall vision
MOMENTUM is being developed as a platform with a full desktop experience and a focused mobile experience. Product decisions should support usability, security, maintainability and a consistent user experience.

This section records the product vision and future direction. An idea documented here is not automatically an approved implementation requirement.

### 13.2. Desktop experience
- The desktop version is intended to provide the full MOMENTUM experience.
- It may include broader platform capabilities, administration and management tools as the product evolves.
- Features should be organized clearly rather than added without considering usability.
- Access to every feature must respect authentication, roles, permissions and organization boundaries.

### 13.3. Mobile experience
**Core principle: mobile MOMENTUM should focus on communication and avoid unnecessary complexity.**

The mobile version should prioritize:
- Personal messaging.
- Conversation list and quick access to active chats.
- Group conversations.
- Notifications for new messages and important communication events.
- Basic user profiles and contacts.
- Conversation and message search, if supported by the final product design.

The mobile app should not simply reproduce every desktop feature. Advanced administration and broader management tools should remain desktop-focused unless a clear mobile use case justifies them.

The exact mobile feature set, interface and implementation technology remain to be decided.

### 13.4. Product principles
- Keep the interface simple and purposeful.
- Prioritize the user's actual needs over feature quantity.
- Avoid unnecessary duplication between desktop and mobile experiences.
- Treat security and privacy as core requirements.
- Preserve clear organization boundaries and enforce authorization on the server.
- Prefer incremental, tested changes over risky broad rewrites.
- Record important decisions and their rationale.
- Distinguish ideas from approved plans and completed features.

## 14. Ideas and Future Feature Register

Use this section to retain useful ideas from planning and development discussions so they are not lost when conversations change.

Each item should have:
- A short name and description.
- Its status.
- The problem it is intended to solve.
- Dependencies or open questions, when known.

Suggested statuses:
- **Idea** — captured for consideration.
- **Planned** — explicitly agreed as a future goal.
- **In progress** — implementation has started.
- **Implemented, unverified** — code exists but has not been sufficiently tested.
- **Implemented and verified** — implementation and relevant checks have passed.
- **Deferred** — intentionally postponed.
- **Rejected** — considered and explicitly ruled out.

### 14.1. Captured product direction
1. **Focused mobile communication experience**
   - Status: Planned direction; detailed requirements not finalized.
   - Goal: Make communication convenient on a phone without unnecessary desktop functionality.
   - Open questions: Final feature list, mobile platform support, notification behavior, synchronization and release strategy.

2. **Distinct desktop and mobile experiences**
   - Status: Planned direction.
   - Goal: Provide a broad desktop experience and a focused mobile experience while maintaining consistent accounts, permissions and data security.
   - Open questions: Which capabilities should be shared, mobile-only or desktop-only.

New ideas should be added here as they emerge. Do not silently turn tentative ideas into confirmed requirements.

## 15. Development Roadmap and Decision Tracking

Maintain a practical roadmap grouped by priority and dependency.

For each feature, record:
- Current status.
- Relevant code, migrations and tests.
- Remaining work.
- Verification evidence.
- Dependencies and risks.

A feature must not be marked **Implemented and verified** solely because code was written. Record the relevant successful test or verification result.

### 15.1. Current technical work
Organization and workspace isolation: implemented and verified in Core API.
- Latest npm test run passed on momentum_test: 12 unit/device/session tests and 14 HTTP tests passed; 1 optional legacy test was skipped because MOMENTUM_TEST_TOKEN was not set. Production was not used.

Android environments: not implemented.
- The repository has no Android virtualization or remote-screen service and no deployment configuration. The Core API binds to 127.0.0.1; there are no Docker/reverse-proxy deployment files. The requirements draft documents pilot readiness and safe deployment prerequisites. The user prefers eventual hosting outside Russia. Android network egress will follow the remote server's route; the owner's PC VPN does not automatically route it. Server-side VPN is optional and must be separately configured if required. Before real personal data is moved abroad, assess Russian localization and cross-border-transfer obligations with qualified counsel.
- The user wants one full server-hosted Android emulator (AVD) per operator/Add action; Multi App is not required. Operators may manually install and authorize apps, including WhatsApp/Telegram; WhatsApp API integration and automation remain out of scope. Each operator enters their own number and verification code in the Android app; MOMENTUM must not capture/log them or record the screen.
- Android Emulator supports headless operation; practical Linux hosting requires hardware acceleration such as KVM. Organization and user counts remain open; the requirements call for scalable capacity based on concurrent Android environments, with sizing after a pilot. Provider research: a temporary AWS Free Plan pilot may work on paper: up to $200 credits/six months, and eligible C7i-flex/M7i-flex types support nested virtualization. AWS does not support cards issued by Russian financial institutions; no account yet. Google Always Free E2-micro (1 GB) lacks nested virtualization and Google says new signups for users in Russia are paused. Oracle Always Free resources are 1 GB x86 or ARM; Android Linux ARM hosts aren't currently supported. Hetzner Cloud does not support nested virtualization; Hetzner Bare Metal supports KVM directly, subject to account/payment eligibility. No provider/region selected; no purchase.
- The workspace UI still contains demo contact/message state. Do not claim Android environments are provisioned until a server host and remote display service exist.

### 15.2. Decision log
- Date: 2026-10-29
- Decision: The current feature is a full Android emulator per Add action, not an in-app cloning layer. Operators may manually install and authorize apps including WhatsApp/Telegram; WhatsApp API integration and automated messaging are out of scope. Each environment is assigned to its requesting operator.
- Reason: The user clarified that WhatsApp is not part of the current task.
- Alternatives considered: Local Android emulator on an operator PC; remote server-hosted Android environment.
- Consequences and follow-up: Environment ownership and persistent storage must be isolated by operator and organization. The user prefers eventual hosting outside Russia. Recommended Android egress is through the remote host; a VPN on the user's PC does not automatically route the remote emulator. Server-side VPN remains optional. Android runtime, provider, display method and concurrency remain unselected; personal-data localization/cross-border review is required before real data is hosted abroad.

- Date: 2026-10-29
- Decision: SUPERSEDED by later clarification. The previous WhatsApp-specific environment request is not the current feature scope.
- Reason: The requested interaction is a new authorization flow initiated by the user in an Android app.
- Alternatives considered: Official WhatsApp Business Platform onboarding, supported physical WhatsApp devices and linked devices, or a separate in-platform messaging channel.
- Consequences and follow-up: This decision is superseded. See the current generic Android-environment decision below.
- Date: 2026-10-29
- Decision: Cross-organization phone matches reveal only a duplicate boolean. Operators and organization admins cannot view another operator's work or another organization's contact profile, conversations, messages or notes.
- Reason: The user's latest instruction prioritizes operator and organization isolation.
- Alternatives considered: An earlier request asked to show all organizations for a matching contact; the latest isolation requirement takes precedence for cross-organization details.
- Consequences and follow-up: Keep duplicate detection platform-wide but return no foreign organization or operator metadata. Bind all WhatsApp accounts, contacts, conversations and messages to an authorized organization and workspace.
Record significant decisions using this format:

- **Date:**
- **Decision:**
- **Reason:**
- **Alternatives considered:**
- **Consequences and follow-up:**

Do not invent decisions or dates. If the reason or date is unknown, state that it has not been recorded.

## 15.3. WhatsApp Web в настольном приложении

- Решение пользователя от 2026-10-29: в разделе «Общение» открываются отдельные личные WhatsApp Web-аккаунты. Каждый аккаунт привязывается вручную по QR-коду с телефона; аккаунты разных операторов и организаций не смешиваются.
- Настольная оболочка Electron управляет кнопками аккаунтов, но WhatsApp Web открывается в установленном Microsoft Edge или Google Chrome в app-окне с отдельным `--user-data-dir` на каждый аккаунт. Встроенный Electron WebContents показал сообщение WhatsApp о неподдерживаемом браузере; этот способ заменён на поддерживаемый браузер. MOMENTUM не читает QR или переписку и не передаёт их в Core API.
- У интерфейса появились кнопки WhatsApp 1, WhatsApp 2 и «Добавить WhatsApp». Список имён хранится в локальном профиле настольного приложения; отдельные профили Edge/Chrome создаются в каталоге данных MOMENTUM на рабочем месте оператора. Повторное нажатие карточки должно открывать существующий профиль/окно для быстрого переключения. Это соответствует текущему пользовательскому сценарию при отдельной учётной записи ОС на каждом рабочем месте.
- Техническое состояние: `npm run build` прошёл после перехода на Edge/Chrome; `node --check` для Electron main прошёл. Старое встроенное окно запустилось и показало unsupported-browser сообщение WhatsApp. Новый запуск Edge/Chrome-профилей из карточек пока не подтверждён; QR/привязка не проверены. Тесты не запускались, база данных не использовалась. Тесты не запускались, база данных не использовалась.
- Ограничения до рабочего развёртывания: интерфейс React пока демонстрационный и не подключает login/logout или активный workspace к Core API; проект пока не имеет установщика desktop-приложения. Разделение WhatsApp-профилей пока опирается на отдельные ОС-профили рабочих мест. Перед выпуском нужно подключить авторизованный operator/workspace контекст и собрать/проверить desktop installer.
- Сетевой маршрут в текущей desktop-архитектуре идёт с компьютера оператора и использует его VPN. При переносе браузерных сессий на сервер WhatsApp будет видеть внешний IP сервера; VPN компьютера туда не переносится.
## 16. Maintaining This Document

`PROJECT_CONTEXT.md` is the central project context document for technical state, product direction, useful ideas, decisions and future work.

Update it when:
- A significant product idea is discussed and worth preserving.
- A future feature is agreed upon or postponed.
- An architectural or security decision is made.
- A feature changes status.
- A migration or important API behavior changes.
- Tests reveal a significant result or unresolved issue.
- A known limitation, dependency or risk is discovered.

Documentation rules:
- Preserve useful existing information; update outdated facts rather than leaving contradictory statements.
- Clearly label confirmed facts, proposed ideas, assumptions and unresolved questions.
- Record enough context to resume work without relying on chat history.
- Do not store passwords, access tokens, `.env` secrets or other credentials.
- Do not claim that a feature is complete without verification.
- Recheck environment-specific information before relying on it.
- Keep backups and unrelated untracked files unless their removal is explicitly approved.
- Do not commit changes without explicit approval.

## 17. Freshness and Verification Notes

This document is maintained incrementally. Its product vision and idea register may contain future plans that are not implemented.

Before starting a new task:
1. Read the relevant project context.
2. Check `git status --short`.
3. Inspect the current source files before editing them.
4. Confirm the active database and environment.
5. Verify current test coverage and implementation state.
6. Update this document when the work changes important project facts or future plans.
## 18. WebView2 proof of concept (2026-10-29)

- User explicitly asked to try ordinary personal WhatsApp Web inside MOMENTUM, with manual QR authorization and quick account switching.
- Added an isolated WPF/WebView2 proof of concept under `apps/workspace/webview2-poc/`; the existing Electron app and its WhatsApp launcher were not modified.
- Confirmed on this Windows workstation: the official `https://web.whatsapp.com/` page loads in Microsoft WebView2 and reaches the QR link-device screen. The user supplied a screenshot showing WhatsApp chats after manual authorization in the first test profile.
- The initial prototype provided WhatsApp account tabs and an Add WhatsApp button. The latest UI change removes account tabs from the top bar; account selection stays on the WhatsApp cards in MOMENTUM's Communication page. Each account gets a separate WebView2 user-data folder under the current Windows user's local app data.
- `dotnet build apps/workspace/webview2-poc/Momentum.WebView2.Poc.csproj --no-restore` succeeded with zero warnings and zero errors.
- This confirms a WebView2-hosted WhatsApp Web view can render the login and a manually linked session on this machine. It does not establish official WhatsApp support for embedding, does not expose chats to MOMENTUM's backend, and does not provide message sync, translation, or AI access. Persistence across application restart has not yet been verified.
- Current implementation and verification details are recorded in §19. The test window is still a developer-run WPF proof app, not an installed desktop product. Do not scrape WhatsApp content or automate messages.

## 19. Communication cards and single-window WebView2 shell (2026-10-29)

- User clarified the desired layout: WhatsApp accounts remain as cards in the Communication page; no WhatsApp account buttons in the native top bar. Selecting a card opens that account in the same MOMENTUM window. While WhatsApp is open, a single return-to-MOMENTUM control is available.
- Updated `apps/workspace/webview2-poc/MainWindow.xaml` and `MainWindow.xaml.cs` accordingly. The React account cards already send the account-selection event to the WPF host. Incoming WebView messages are now checked for object/string fields so an unrelated string message cannot crash the host.
- Verification: `npm run build` and `dotnet build webview2-poc/Momentum.WebView2.Poc.csproj --no-restore` succeeded with zero warnings and errors. After a user report that card clicks did not open WhatsApp, the injected desktop bridge was moved before optional localStorage initialization, which is now guarded so a blocked store cannot prevent bridge setup. The rebuilt WPF test app is running at `http://127.0.0.1:61740/`; startup is confirmed, but the actual card click still needs user confirmation because the current UI capture tool times out on this composition window.
- The lower dialogue remains demo MOMENTUM content, not a live WhatsApp transcript. Opening an account shows WhatsApp Web itself in the embedded WebView2 area; MOMENTUM does not synchronize, store, or expose the WhatsApp chat list to its React panel or backend. Keep this distinction visible in product copy.
- Follow-up diagnosis: local-only logs confirmed the WebView host receives both `openWhatsApp` and valid panel-bounds messages, but the prior initialization did not reach its completion marker. The WPF host now makes a visible composition surface before calling `EnsureCoreWebView2Async` and shares one in-flight initialization per account to prevent duplicate views on repeated clicks. `npm run build` and `dotnet build` both pass with zero warnings/errors. The latest test window is running; a user click after this change is still required to confirm the QR page renders.
- The frontend reports the Core API unavailable. The WPF test host and Vite server are started manually for this session; there is no installer or deployed website. The UI becomes inaccessible when these local processes stop. The WebView2 profiles are local to this Windows user, not server-hosted or shared among operators.
