# MOMENTUM

## Operating System for Matchmaking Operators

MOMENTUM — единая рабочая платформа для операторов, которая помогает вести путь от первого контакта до реального результата.

Мы не просто управляем сообщениями.

**Мы управляем движением к результату.**

---

## Основная идея

MOMENTUM объединяет в одном рабочем пространстве:

* Browser Workspace
* WhatsApp
* Contacts
* Translation
* AI Assistant
* Autonomous AI
* Relationship Intelligence
* Momentum
* Next Best Action
* Meeting Engine
* Operator Coach
* Market Memory
* Notifications
* Tasks
* Mobile Workspace

---

## Архитектура

MOMENTUM состоит из нескольких основных уровней:

### MOMENTUM CORE

Центральное облачное ядро системы.

Отвечает за:

* database
* workspaces
* users
* devices
* AI
* translation
* events
* intelligence
* licenses
* integrations
* security
* notifications

### MASTER

Панель владельца и администратора системы.

MASTER управляет:

* workspaces
* users
* devices
* licenses
* infrastructure
* security
* integrations
* system health
* versions
* deployments

MASTER **не имеет доступа к содержимому рабочих пространств сотрудников**.

MASTER не видит:

* переписки сотрудников
* контакты сотрудников
* сообщения
* фотографии
* AI-переписки
* Relationship Intelligence
* Momentum
* рабочую аналитику сотрудников

---

## WORKSPACE

Каждый оператор получает отдельное изолированное рабочее пространство.

Внутри Workspace:

* Browser
* WhatsApp
* Contacts
* Translation
* AI
* Momentum
* Meetings
* Tasks

Рабочие пространства сотрудников полностью изолированы друг от друга.

---

## WhatsApp и Android-среды в MOMENTUM

WhatsApp Web и отдельные окна Edge/Chrome не являются способом интеграции WhatsApp в MOMENTUM и не должны использоваться в реализации.

Целевой сценарий: оператор открывает раздел общения внутри единого интерфейса MOMENTUM и управляет собственными независимыми аккаунтами WhatsApp. На одного оператора предусмотрено не менее четырёх независимых аккаунтов с отдельными авторизациями, сессиями и данными. Переключение между аккаунтами выполняется внутри MOMENTUM.

Для удалённого запуска оригинального Android-приложения рассматривается отдельная серверная Android-среда с защищённым экраном внутри MOMENTUM. Пользователь самостоятельно устанавливает приложение и выполняет авторизацию непосредственно в этой среде. MOMENTUM не должен собирать коды подтверждения, перехватывать SMS/звонки, записывать экран или автоматизировать регистрацию и отправку сообщений.

Технический способ размещения нескольких независимых аккаунтов, совместимость оригинального приложения с выбранной Android-средой и условия использования должны быть проверены на отдельном тестовом пилоте. До такой проверки это требование проекта, а не готовая или подтверждённая функция.

Каждая среда и каждый аккаунт должны быть доступны только своему оператору и в пределах его организации. Администратор организации не получает доступ к содержимому личной Android-среды оператора без отдельно утверждённого механизма разрешений.

---

## Translation

Оператор работает на русском языке.

Входящие сообщения отображаются:

Original
Russian Translation

Исходящие сообщения:

Russian
Recipient Language

Перевод должен учитывать:

* историю разговора
* контекст
* эмоциональный тон
* стадию отношений
* стиль общения

---

## AI Assistant

Оператор может попросить AI:

* предложить ответ
* изменить тон
* сделать сообщение короче
* перевести разговор к звонку
* предложить следующий шаг
* проанализировать ситуацию

Оператор контролирует отправку.

---

## Autonomous AI

AI может работать автономно только при явном разрешении оператора и в заданных рамках.

Настройки:

* enabled / disabled
* allowed hours
* maximum messages
* allowed topics
* forbidden topics
* stop conditions
* escalation conditions
* operator style

AI должен уметь остановиться и передать разговор человеку.

Автономная работа должна выполняться на стороне MOMENTUM CORE и не зависеть от включённого компьютера MASTER.

---

## Operator Style Profile

AI должен учитывать индивидуальный стиль конкретного оператора.

Профиль может учитывать:

* длину сообщений
* количество строк
* пунктуацию
* эмодзи
* словарный запас
* эмоциональность
* приветствия
* вопросы
* юмор
* частоту сообщений
* характерные выражения

AI не должен внезапно писать в стиле, который не похож на оператора.

---

## Relationship Intelligence

MOMENTUM анализирует не только слова, но и поведение.

Основные сигналы:

* Initiative
* Consistency
* Reciprocity
* Engagement
* Meeting Readiness
* Action vs Words
* Momentum

---

## Momentum

Momentum показывает текущее состояние и направление развития контакта.

Возможные состояния:

* accelerating
* stable
* slowing
* falling

Система должна учитывать не только текущий score, но и его изменение во времени.

---

## WHO SHOULD I WORK WITH NOW?

MOMENTUM должен помогать оператору понимать, на кого лучше направить внимание прямо сейчас.

Система учитывает:

* поведение
* инициативу
* динамику
* готовность к следующему шагу
* вероятность реального развития отношений
* историю действий

---

## Next Best Action

Для каждого перспективного контакта система может предложить следующий лучший шаг.

Например:

* продолжить разговор
* задать вопрос
* перейти к звонку
* обсудить встречу
* уточнить конкретный план
* подождать инициативы человека

Оператор принимает окончательное решение.

---

## Action vs Words

MOMENTUM отслеживает обещания и реальные действия.

Пример:

Promise:
Call tomorrow

Expected:
07 Oct

Observed:
Call received

Result:
FULFILLED

Система может формировать показатель надёжности поведения.

---

## Meeting Engine

Основной путь:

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

---

## Operator Coach

После накопления достаточного количества диалогов MOMENTUM анализирует работу оператора.

Например:

* после 50 диалогов
* после 100
* после 250
* после 500+

AI должен находить:

* где чаще всего теряются контакты
* на каком этапе оператор теряет динамику
* где слишком долго продолжается переписка
* где не происходит переход к звонку
* где не формируется конкретный следующий шаг

Цель:

**не просто писать красивые сообщения, а повышать вероятность реального результата.**

---

## Market Memory

MOMENTUM постепенно формирует собственную структурированную память рынка.

Принцип:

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

---

## Event Engine

Система должна фиксировать структурированные события.

Примеры:

* MESSAGE_RECEIVED
* MESSAGE_SENT
* RETURN_AFTER_PAUSE
* CALL_PROPOSED
* CALL_COMPLETED
* DATE_DISCUSSION
* DATE_CONFIRMED
* MEETING_OCCURRED
* CONTACT_DROPPED
* PROMISE_CREATED
* PROMISE_FULFILLED
* PROMISE_MISSED

---

## Browser Workspace

Browser находится внутри Workspace.

Оператор может:

* открывать сайты
* создавать browser profiles
* работать с несколькими окнами
* использовать отдельные cookies и storage
* назначать proxy для профиля
* удалять ненужные profiles

Close = закрыть окно, сохранив профиль.

Delete = удалить профиль и его локальные данные.

Browser строится на существующем браузерном движке, а не с нуля.

MOMENTUM не должен использовать Browser Workspace для обхода ограничений сторонних платформ.

Browser Workspace предназначен для обычных браузерных задач и не используется для работы с WhatsApp. WhatsApp работает через оригинальное Android-приложение в отдельной защищённой Android-среде внутри интерфейса MOMENTUM.

---

## Mobile

MOMENTUM имеет:

* Desktop App
* Mobile App

Они работают с одним MOMENTUM CORE.

Телефон должен продолжать работать независимо от того, включён ли основной компьютер пользователя.

---

## Remote Device Provisioning

Workspace должен безопасно назначаться новому устройству.

Принцип:

One-Time Activation Code
↓
Device Enrollment
↓
MASTER Approval
↓
Device Identity
↓
Workspace Access

Копирование файлов приложения само по себе не должно давать доступ к Workspace.

Старое устройство должно иметь возможность быть отозвано.

---

## Security

Основные принципы:

* server-side authorization
* workspace isolation
* device identity
* least privilege
* encrypted communication
* audit logs
* revocable sessions
* revocable devices
* secure secrets
* backups
* role-based access

---

## Internal Team Communication

Внутренняя коммуникация сотрудников отделена от клиентской работы.

AI не должен:

* читать внутренние сообщения сотрудников
* анализировать их
* переводить их
* предлагать ответы
* использовать их как Market Memory

В первой версии допускается использование отдельного внутреннего мессенджера, например Telegram, без интеграции с AI.

В будущем может появиться собственный TEAM Messenger.

---

## Platform Guardian

MOMENTUM должен иметь систему контроля собственного здоровья.

### MOMENTUM GUARDIAN

Guardian наблюдает за:

* infrastructure
* database
* API
* AI
* translation
* WhatsApp integrations
* browser services
* mobile sync
* notifications
* security
* backups

Guardian должен:

1. обнаруживать проблемы
2. определять вероятную причину
3. оценивать влияние
4. предлагать исправление
5. выполнять безопасное автоматическое восстановление там, где это разрешено
6. проверять результат
7. останавливать опасные изменения
8. отправлять человеку уведомление при необходимости

---

## Safe Deployment

Новая версия:

Automated Tests
↓
Sandbox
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

При обнаружении серьёзной проблемы:

**STOP ROLLOUT → ROLLBACK**

Критические изменения требуют человеческого подтверждения.

---

## Cost Engine

MOMENTUM должен учитывать техническое потребление ресурсов:

* AI
* translation
* storage
* browser runtime
* external services
* notifications
* infrastructure

MASTER может видеть технические расходы и использование ресурсов, но не содержание отношений сотрудников.

---

## Documentation

Проект должен быть документирован так, чтобы его мог продолжить другой разработчик или другой AI.

Основные документы:

* README
* MASTER-SPEC
* ARCHITECTURE
* DATABASE
* API
* SECURITY
* AI
* BROWSER
* WHATSAPP
* DEPLOYMENT
* CHANGELOG

---

## Development Principle

Разработка идёт по этапам:

1. Works
2. Convenient
3. Beautiful
4. Intelligent
5. Autonomous
6. Scalable

Сначала строится рабочее ядро.

Затем удобство.

Затем премиальный интерфейс.

Затем интеллектуальные и автономные функции.

---

## Core Philosophy

**MOMENTUM не управляет сообщениями.**

**MOMENTUM управляет движением к результату.**
