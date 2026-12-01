import { useMemo, useState, useEffect } from 'react'
import { checkApiHealth } from './api'
import './App.css'

type WhatsAppAccount = { id: string; label: string }

type DemoContact = { name: string; preview: string; time: string; count: string; avatar: string; color: string }
type DemoMessage = { from: 'them' | 'me'; original: string; translated: string; time: string }
type DemoWorkspace = { contacts: DemoContact[]; selectedChat: string; messagesByChat: Record<string, DemoMessage[]> }

function createDemoWorkspace(accountId: string): DemoWorkspace {
  const accountOneContacts: DemoContact[] = [
    { name: 'Carlos Ruiz', preview: '¿Qué planes tienes...', time: '11:24', count: '2', avatar: 'CR', color: 'coral' },
    { name: 'Sophie Martin', preview: 'Merci pour ta réponse!', time: '10:18', count: '', avatar: 'SM', color: 'pink' },
    { name: 'Иван Петров', preview: 'Здравствуйте! Хочу уточ...', time: '09:42', count: '1', avatar: 'ИП', color: 'sand' },
    { name: 'Ahmed Al-Farsi', preview: 'Hello, can you send more...', time: '08:15', count: '', avatar: 'AF', color: 'blue' },
    { name: 'Maria Silva', preview: 'Ótimo, obrigado!', time: 'Вчера', count: '', avatar: 'MS', color: 'rose' },
    { name: 'Luca Bianchi', preview: 'Ci sentiamo dopo!', time: 'Вчера', count: '', avatar: 'LB', color: 'green' },
    { name: 'Yuki Tanaka', preview: 'ありがとうございます！', time: '12:12', count: '', avatar: 'YT', color: 'lilac' },
    { name: 'Anna Kowalska', preview: 'Dziękuję, wszystko jasne.', time: '12:12', count: '', avatar: 'AK', color: 'gold' },
    { name: 'James Wilson', preview: 'That sounds great!', time: '11:12', count: '', avatar: 'JW', color: 'blue' },
    { name: 'Marie Dubois', preview: 'À bientôt !', time: 'Вчера', count: '', avatar: 'MD', color: 'pink' },
  ]
  const accountTwoContacts: DemoContact[] = [
    { name: 'Elena García', preview: 'Me encantó hablar contigo', time: '12:05', count: '1', avatar: 'EG', color: 'rose' },
    { name: 'Marco Rossi', preview: 'A domani 😊', time: '11:40', count: '', avatar: 'MR', color: 'green' },
    { name: 'Olga Смирнова', preview: 'Добрый день!', time: '10:55', count: '3', avatar: 'ОС', color: 'sand' },
    { name: 'Daniel Costa', preview: 'Obrigado pela mensagem', time: '09:30', count: '', avatar: 'DC', color: 'blue' },
    { name: 'Claire Bernard', preview: 'On se reparle bientôt', time: 'Вчера', count: '', avatar: 'CB', color: 'pink' },
  ]
  const contacts = accountId === 'account-2' ? accountTwoContacts : accountOneContacts
  const first = contacts[0]
  const initialMessages: DemoMessage[] = accountId === 'account-2'
    ? [
        { from: 'them', original: 'Me encantó hablar contigo ayer.', translated: 'Мне очень понравилось вчера с тобой разговаривать.', time: '12:02' },
        { from: 'me', original: 'A mí también. ¿Cómo va tu día?', translated: 'Мне тоже. Как проходит твой день?', time: '12:03' },
        { from: 'them', original: 'Muy bien, gracias. ¿Y el tuyo?', translated: 'Очень хорошо, спасибо. А твой?', time: '12:05' },
      ]
    : [
        { from: 'them', original: 'Hola, ¿cómo estás?', translated: 'Привет, как ты?', time: '11:20' },
        { from: 'me', original: '¡Hola! Estoy bien. ¿Y tú?', translated: 'Привет! У меня всё хорошо. А как ты?', time: '11:21' },
        { from: 'them', original: 'Muy bien, gracias. ¿Qué planes tienes para este fin de semana?', translated: 'Очень хорошо, спасибо. Какие у тебя планы на эти выходные?', time: '11:24' },
      ]
  const messagesByChat: Record<string, DemoMessage[]> = Object.fromEntries(contacts.map((contact) => [
    contact.name, contact.name === first.name ? initialMessages : [
      { from: 'them' as const, original: contact.preview, translated: `Сообщение от ${contact.name}`, time: contact.time },
      { from: 'me' as const, original: 'Gracias por tu mensaje.', translated: 'Спасибо за твоё сообщение.', time: contact.time },
    ],
  ]))
  return { contacts, selectedChat: first.name, messagesByChat }
}

const WHATSAPP_ACCOUNTS_KEY = 'momentum-whatsapp-accounts'
const DEMO_WORKSPACES_STORAGE_KEY = 'momentum-demo-workspaces-v1'

function loadDemoWorkspaces(accounts: WhatsAppAccount[]): Record<string, DemoWorkspace> {
  const defaults = Object.fromEntries(accounts.map((account) => [account.id, createDemoWorkspace(account.id)]))
  try {
    const raw = localStorage.getItem(DEMO_WORKSPACES_STORAGE_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { ...defaults, ...(parsed as Record<string, DemoWorkspace>) }
      }
    }
  } catch {
    // If saved workspace data is unreadable, start with isolated demo defaults.
  }
  return defaults
}

function loadWhatsAppAccounts(): WhatsAppAccount[] {
  try {
    const raw = localStorage.getItem(WHATSAPP_ACCOUNTS_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (account): account is WhatsAppAccount =>
            typeof account?.id === 'string' && typeof account?.label === 'string',
        )
        return valid
      }
    }
  } catch {
    // Recreate the initial account list if local metadata is unreadable.
  }

  return [
    { id: 'account-1', label: 'WhatsApp 1' },
    { id: 'account-2', label: 'WhatsApp 2' },
  ]
}

type Man = {
  id: number
  name: string
  age: number
  city: string
  status: string
  interests: string[]
  about: string
  lastMessage: string
  color: string
}

const motivationQuotes = [
  {
    title: 'Люди — наш главный капитал.',
    text: 'Каждое знакомство имеет ценность. Развивай связи, замечай возможности и превращай свой капитал в результат.',
  },
  {
    title: 'Новый контакт — новая возможность.',
    text: 'Каждое знакомство расширяет твои горизонты. За новыми связями стоят новые перспективы, возможности для роста и будущего дохода.',
  },
  {
    title: 'Твой капитал — это люди, которых ты знаешь.',
    text: 'Сильные связи открывают двери, создают возможности и помогают достигать большего.',
  },
  {
    title: 'Контакты создают возможности. Возможности приносят результат.',
    text: 'Строй отношения, расширяй круг знакомств и увеличивай свой потенциал.',
  },
  {
    title: 'Каждый новый контакт может стать ценным активом.',
    text: 'Знакомься, выстраивай доверие, развивай связи. Сегодняшний контакт может открыть завтрашнюю возможность.',
  },
  {
    title: 'Большие возможности начинаются с правильных знакомств.',
    text: 'Расширяй круг контактов, укрепляй отношения и создавай основу для будущего успеха.',
  },
  {
    title: 'Твой следующий успех может начаться с одного знакомства.',
    text: 'Расширяй круг контактов, замечай перспективы и создавай возможности для своего будущего.',
  },
  {
    title: 'Каждое знакомство — это возможность, которую стоит увидеть.',
    text: 'Чем лучше ты знаешь людей, тем больше возможностей можешь открыть.',
  },
  {
    title: 'Ценность твоего капитала — в возможностях, которые он открывает.',
    text: 'Развивай отношения, укрепляй связи и создавай основу для новых достижений.',
  },
  {
    title: 'Инвестируй внимание в людей — создавай капитал возможностей.',
    text: 'Узнавай людей глубже, поддерживай контакт и развивай отношения, которые приносят взаимную ценность.',
  },
  {
    title: 'Не просто собирай контакты — создавай возможности.',
    text: 'Настоящая ценность не в количестве имён, а в умении развивать связи и находить точки соприкосновения.',
  },
  {
    title: 'За каждой новой связью открывается новый горизонт.',
    text: 'Будь открыта возможностям, которые приносят люди, и смело двигайся к своим целям.',
  },
  {
    title: 'Возможности растут там, где развиваются связи.',
    text: 'Поддерживай отношения, проявляй инициативу и превращай знакомства в перспективы для роста.',
  },
]

const initialMen: Man[] = [
  {
    id: 1,
    name: 'Александр',
    age: 42,
    city: 'Москва',
    status: 'Общение',
    interests: ['Путешествия', 'Бизнес', 'Искусство'],
    about: 'Предприниматель. Ценит искренность, интеллектуальное общение и активный образ жизни.',
    lastMessage: 'Буду рад продолжить наше знакомство.',
    color: 'avatar-gold',
  },
  {
    id: 2,
    name: 'Михаил',
    age: 46,
    city: 'Санкт-Петербург',
    status: 'Первый контакт',
    interests: ['Архитектура', 'Музыка', 'Путешествия'],
    about: 'Руководитель компании. Спокойный, внимательный, любит культурные мероприятия.',
    lastMessage: 'Спасибо за интересную беседу!',
    color: 'avatar-blue',
  },
  {
    id: 3,
    name: 'Дмитрий',
    age: 39,
    city: 'Москва',
    status: 'Развитие отношений',
    interests: ['Спорт', 'Кино', 'Гастрономия'],
    about: 'Увлекается спортом и гастрономией. Ищет серьёзные отношения и близость по ценностям.',
    lastMessage: 'Давай обсудим планы на выходные.',
    color: 'avatar-purple',
  },
  {
    id: 4,
    name: 'Андрей',
    age: 51,
    city: 'Дубай',
    status: 'Ожидает ответа',
    interests: ['Бизнес', 'Яхтинг', 'Путешествия'],
    about: 'Международный предприниматель. Много путешествует, ценит тактичность и доверие.',
    lastMessage: 'Я сейчас в поездке, напишу позже.',
    color: 'avatar-green',
  },
]

const navigation = [
  { id: 'home', icon: '⌂', label: 'Главная' },
  { id: 'men', icon: '♙', label: 'Мужчины' },
  { id: 'messages', icon: '▤', label: 'Общение' },
  { id: 'relations', icon: '♡', label: 'Развитие отношений' },
  { id: 'advisor', icon: '✧', label: 'ИИ-советник' },
  { id: 'profile', icon: '◎', label: 'Мой профиль' },
]

const MOTIVATION_INTERVAL = 2 * 60 * 60 * 1000

const WHATSAPP_ACCOUNTS_STORAGE_KEY = WHATSAPP_ACCOUNTS_KEY

function getMotivationIndex(): number {
  const rawIndex = localStorage.getItem('momentum-motivation-index')
  const savedIndex = rawIndex === null ? -1 : Number(rawIndex)
  const savedTime = Number(localStorage.getItem('momentum-motivation-time'))
  const now = Date.now()

  if (
    rawIndex !== null &&
    Number.isInteger(savedIndex) &&
    savedIndex >= 0 &&
    savedIndex < motivationQuotes.length &&
    savedTime > 0 &&
    now >= savedTime &&
    now - savedTime < MOTIVATION_INTERVAL
  ) {
    return savedIndex
  }

  const nextIndex =
    rawIndex !== null &&
    Number.isInteger(savedIndex) &&
    savedIndex >= 0 &&
    savedIndex < motivationQuotes.length
      ? (savedIndex + 1) % motivationQuotes.length
      : 0

  localStorage.setItem('momentum-motivation-index', String(nextIndex))
  localStorage.setItem('momentum-motivation-time', String(now))

  return nextIndex
}

function App() {
  const [motivationIndex, setMotivationIndex] = useState(() => getMotivationIndex())
  const [whatsAppAccounts, setWhatsAppAccounts] = useState(() => loadWhatsAppAccounts())
  const [activeWhatsAppAccountId, setActiveWhatsAppAccountId] = useState<string | null>(null)
  const [accountToDelete, setAccountToDelete] = useState<WhatsAppAccount | null>(null)
  const [isDeletingWhatsAppAccount, setIsDeletingWhatsAppAccount] = useState(false)

  useEffect(() => {
    localStorage.setItem(WHATSAPP_ACCOUNTS_STORAGE_KEY, JSON.stringify(whatsAppAccounts))
  }, [whatsAppAccounts])

  useEffect(() => {
    const updateMotivation = () => {
      const savedTime = Number(localStorage.getItem('momentum-motivation-time'))
      const now = Date.now()

      if (
        !savedTime ||
        now < savedTime ||
        now - savedTime >= MOTIVATION_INTERVAL
      ) {
        setMotivationIndex(getMotivationIndex())
      }
    }

    const timer = window.setInterval(updateMotivation, 60_000)
    window.addEventListener('focus', updateMotivation)

    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', updateMotivation)
    }
  }, [])

  const [page, setPage] = useState('home')
  const [men, setMen] = useState(initialMen)
  const [selectedId, setSelectedId] = useState(1)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('Все')
  const [messages] = useState([
    { from: 'them', text: 'Буду рад продолжить наше знакомство.' },
    { from: 'me', text: 'Александр, мне тоже было приятно пообщаться.' },
    { from: 'them', text: 'Может быть, продолжим разговор за чашкой кофе?' },
  ])
  const [advice, setAdvice] = useState(
    'Поддерживайте естественный интерес. Задайте открытый вопрос о его любимых местах для путешествий — это поможет найти общие темы.',
  )
  const [profileName, setProfileName] = useState('Ирина')
  const [toast, setToast] = useState('')
  const [apiStatus, setApiStatus] = useState('Проверяем сервер…')
  const [translatorTab, setTranslatorTab] = useState<'translator' | 'assistant' | 'notes' | 'profile'>('translator')
  const [translatorDraft, setTranslatorDraft] = useState('Пока ничего особенного. Возможно, поеду на море. А ты?')
  const [translatedDraft, setTranslatedDraft] = useState('Por ahora, nada especial. Tal vez vaya al mar. ¿Y tú?')
  const [incomingTranslation, setIncomingTranslation] = useState(true)
  const [outgoingTranslation, setOutgoingTranslation] = useState(true)
  const [chatSearch, setChatSearch] = useState('')
  const [demoWorkspaceByAccount, setDemoWorkspaceByAccount] = useState<Record<string, DemoWorkspace>>(() => loadDemoWorkspaces(loadWhatsAppAccounts()))
  useEffect(() => {
    localStorage.setItem(DEMO_WORKSPACES_STORAGE_KEY, JSON.stringify(demoWorkspaceByAccount))
  }, [demoWorkspaceByAccount])
  const activeDemoAccountId = activeWhatsAppAccountId ?? whatsAppAccounts[0]?.id ?? ''
  const activeDemoWorkspace = demoWorkspaceByAccount[activeDemoAccountId] ?? createDemoWorkspace(activeDemoAccountId)
  const activeDemoChat = activeDemoWorkspace.selectedChat
  const demoChatMessages = activeDemoWorkspace.messagesByChat[activeDemoChat] ?? []
  function updateActiveDemoWorkspace(update: (workspace: DemoWorkspace) => DemoWorkspace) {
    setDemoWorkspaceByAccount((current) => ({
      ...current,
      [activeDemoAccountId]: update(current[activeDemoAccountId] ?? createDemoWorkspace(activeDemoAccountId)),
    }))
  }
  function selectDemoChat(name: string) {
    updateActiveDemoWorkspace((workspace) => ({ ...workspace, selectedChat: name }))
  }

  useEffect(() => {
    let active = true

    checkApiHealth()
      .then((result) => {
        if (active) {
          setApiStatus(
            result.status === 'healthy'
              ? 'Сервер подключён'
              : 'Сервер отвечает с предупреждением',
          )
        }
      })
      .catch(() => {
        if (active) setApiStatus('Сервер недоступен')
      })

    return () => {
      active = false
    }
  }, [])

  // The communication workspace is rendered by MOMENTUM itself.
  // Keep the Android/scrcpy session available in the desktop host, but do not
  // place its mirrored window over the chat list and conversation UI.
  useEffect(() => {
    window.momentumDesktop?.setWhatsAppBounds?.(null)
    return () => {
      window.momentumDesktop?.setWhatsAppBounds?.(null)
    }
  }, [activeWhatsAppAccountId, page])

  const selected = men.find((man) => man.id === selectedId) ?? men[0]

  const filteredMen = useMemo(
    () =>
      men.filter((man) => {
        const matchesSearch =
          `${man.name} ${man.city} ${man.interests.join(' ')}`
            .toLowerCase()
            .includes(search.toLowerCase())
        const matchesFilter = filter === 'Все' || man.status === filter
        return matchesSearch && matchesFilter
      }),
    [men, search, filter],
  )

  function notify(text: string) {
    setToast(text)
    window.setTimeout(() => setToast(''), 2800)
  }

  async function attachFileToAndroid() {
    if (!window.momentumDesktop?.sendFileToAndroid) {
      notify('Передача файлов доступна в настольной версии MOMENTUM')
      return
    }

    try {
      const result = await window.momentumDesktop.sendFileToAndroid()
      if (result.canceled) return
      notify(`Файл передан в Android Bridge: ${result.fileName ?? 'готово'}`)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Не удалось передать файл на Android.')
    }
  }
  async function confirmDeleteWhatsAppAccount() {
    if (!accountToDelete || isDeletingWhatsAppAccount) return
    if (!window.momentumDesktop?.removeWhatsAppAccount) {
      notify('Удаление аккаунта доступно в настольном MOMENTUM')
      return
    }

    const account = accountToDelete
    setIsDeletingWhatsAppAccount(true)
    try {
      await window.momentumDesktop.removeWhatsAppAccount(account.id)
      setWhatsAppAccounts((current) => current.filter((item) => item.id !== account.id))
      setActiveWhatsAppAccountId((current) => current === account.id ? null : current)
      setAccountToDelete(null)
      notify(`${account.label} удалён вместе с сохранённым входом`)
    } catch {
      notify(`Не удалось удалить ${account.label}. Попробуйте ещё раз.`)
    } finally {
      setIsDeletingWhatsAppAccount(false)
    }
  }

  function addWhatsAppAccount() {
    const highestNumber = whatsAppAccounts.reduce((highest, account) => {
      const number = Number(account.label.match(/^WhatsApp (\d+)$/)?.[1] ?? 0)
      return Math.max(highest, number)
    }, 0)
    const account = {
      id: `account-${globalThis.crypto.randomUUID()}`,
      label: `WhatsApp ${highestNumber + 1}`,
    }
    setWhatsAppAccounts((current) => [...current, account])
    setDemoWorkspaceByAccount((current) => ({ ...current, [account.id]: createDemoWorkspace(account.id) }))
    setActiveWhatsAppAccountId(account.id)
    notify(`${account.label} добавлен. Реальное подключение будет следующим этапом.`)
  }
  function changeStatus(id: number, status: string) {
    setMen((current) =>
      current.map((man) => (man.id === id ? { ...man, status } : man)),
    )
    notify('Этап знакомства обновлён')
  }

  function generateAdvice() {
    const suggestions = [
      `Для общения с ${selected.name} попробуйте задать открытый вопрос о его интересах. Это создаст пространство для содержательного диалога.`,
      `Учитывая интересы ${selected.name}, можно обсудить тему «${selected.interests[0]}». Поделитесь личным впечатлением и предложите ему рассказать о своём опыте.`,
      `Не торопите развитие отношений с ${selected.name}. Обратите внимание на взаимность инициативы, последовательность общения и совпадение ценностей.`,
    ]
    setAdvice(suggestions[Math.floor(Math.random() * suggestions.length)])
    notify('Рекомендация подготовлена')
  }

  const pageTitle =
    navigation.find((item) => item.id === page)?.label ?? 'Главная'

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">M</div>
          <div>
            <div className="brand-name">MOMENTUM</div>
            <div className="brand-caption">MATCHMAKING OS</div>
          </div>
        </div>

                <div className="workspace-label">РАБОЧЕЕ ПРОСТРАНСТВО</div>

        <div
          style={{
            padding: '6px 20px',
            fontSize: '11px',
            color:
              apiStatus === 'Сервер подключён' ? '#65c18c' : '#d5b46a',
          }}
        >
          ● {apiStatus}
        </div>

        <nav className="navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${page === item.id ? 'active' : ''}`}
              onClick={() => setPage(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
              {item.id === 'messages' && <span className="nav-dot" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="plan-card">
            <div className="plan-icon">✦</div>
            <div className="plan-title">Ваше пространство</div>
            <p>Всё важное о знакомствах — в одном месте.</p>
            <button onClick={() => setPage('profile')}>Мой профиль ↗</button>
          </div>
          <div className="user-mini">
            <div className="user-avatar">И</div>
            <div className="user-info">
              <strong>{profileName}</strong>
              <span>Оператор</span>
            </div>
            <span className="online-dot" />
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Рабочее пространство</span>
            <span className="crumb-separator">/</span>
            <strong>{pageTitle}</strong>
          </div>
          <div className="topbar-right">
            <span className="today-label">
              {new Date().toLocaleDateString('ru-RU', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </span>
            <button
              className="notification-button"
              aria-label="Уведомления"
              onClick={() => notify('Новых уведомлений пока нет')}
            >
              ♧
              <span />
            </button>
            <button className="top-user" onClick={() => setPage('profile')}>
              <span className="user-avatar small">И</span>
              <span>{profileName}</span>
              <span className="chevron">⌄</span>
            </button>
          </div>
        </header>

        <div className="page-content">
          {page === 'home' && (
            <>
              <section className="welcome-row">
                <div>
                  <div className="eyebrow">
                    <span className="eyebrow-line" />
                    КАПИТАЛ ВОЗМОЖНОСТЕЙ
                  </div>
                  <h1>{motivationQuotes[motivationIndex].title}</h1>
                  <p className="subtitle">
                    {motivationQuotes[motivationIndex].text}
                  </p>
                </div>
                <button className="button-primary" onClick={() => setPage('men')}>
                  <span>＋</span> Добавить знакомство
                </button>
              </section>
              <section className="stats-grid">
                <StatCard
                  icon="♙"
                  label="Мужчины в базе"
                  value={String(men.length).padStart(2, '0')}
                  note="Ваши знакомства"
                />
                <StatCard
                  icon="▤"
                  label="Активное общение"
                  value={String(men.filter((m) => m.status === 'Общение').length).padStart(2, '0')}
                  note="В процессе диалога"
                />
                <StatCard
                  icon="♡"
                  label="Развитие отношений"
                  value={String(men.filter((m) => m.status === 'Развитие отношений').length).padStart(2, '0')}
                  note="Следующий этап"
                />
                <StatCard
                  icon="✧"
                  label="Нужна ваша реакция"
                  value={String(men.filter((m) => m.status === 'Ожидает ответа').length).padStart(2, '0')}
                  note="Обратите внимание"
                />
              </section>

              <section className="dashboard-grid">
                <div className="panel people-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Ваши знакомства</h2>
                      <p>Люди и истории, которые вы развиваете</p>
                    </div>
                    <button className="text-button" onClick={() => setPage('men')}>
                      Все знакомства <span>↗</span>
                    </button>
                  </div>
                  <div className="people-list">
                    {men.slice(0, 4).map((man) => (
                      <PersonRow
                        key={man.id}
                        man={man}
                        onClick={() => {
                          setSelectedId(man.id)
                          setPage('men')
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div className="panel advisor-panel">
                  <div className="advisor-heading">
                    <div className="sparkle">✧</div>
                    <div>
                      <div className="eyebrow">MOMENTUM INTELLIGENCE</div>
                      <h2>Подсказка дня</h2>
                    </div>
                  </div>
                  <p className="advisor-copy">
                    Хороший диалог — это не идеальные фразы, а искренний интерес.
                    Попробуйте сегодня узнать что-то новое о человеке, с которым
                    общаетесь.
                  </p>
                  <div className="advisor-divider" />
                  <div className="tip-footer">
                    <span>Рекомендация для вашего общения</span>
                    <button className="round-arrow" onClick={() => setPage('advisor')}>
                      ↗
                    </button>
                  </div>
                </div>
              </section>

              <section className="panel stages-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Развитие отношений</h2>
                    <p>Текущие этапы ваших знакомств</p>
                  </div>
                  <button className="text-button" onClick={() => setPage('relations')}>
                    Открыть этапы <span>↗</span>
                  </button>
                </div>
                <div className="stage-list">
                  {[
                    { name: 'Первый контакт', color: 'stage-one' },
                    { name: 'Общение', color: 'stage-two' },
                    { name: 'Развитие отношений', color: 'stage-three' },
                    { name: 'Ожидает ответа', color: 'stage-four' },
                  ].map((stage) => {
                    const count = men.filter((m) => m.status === stage.name).length
                    return (
                      <button
                        key={stage.name}
                        className="stage-item"
                        onClick={() => {
                          setFilter(stage.name)
                          setPage('men')
                        }}
                      >
                        <span className={`stage-marker ${stage.color}`} />
                        <span>{stage.name}</span>
                        <strong>{String(count).padStart(2, '0')}</strong>
                      </button>
                    )
                  })}
                </div>
              </section>
            </>
          )}

          {page === 'men' && (
            <>
              <PageHeading
                eyebrow="ВАША БАЗА ЗНАКОМСТВ"
                title="Мужчины"
                description="Профили, интересы и история каждого знакомства."
                action={
                  <button
                    className="button-primary"
                    onClick={() => notify('Форма добавления будет подключена следующим этапом')}
                  >
                    ＋ Добавить профиль
                  </button>
                }
              />

              <div className="toolbar">
                <div className="search-box">
                  <span>⌕</span>
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Поиск по имени, городу или интересам..."
                  />
                </div>
                <select
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                  aria-label="Фильтр по этапу"
                >
                  <option>Все</option>
                  <option>Первый контакт</option>
                  <option>Общение</option>
                  <option>Развитие отношений</option>
                  <option>Ожидает ответа</option>
                </select>
              </div>

              <div className="men-layout">
                <div className="men-grid">
                  {filteredMen.map((man) => (
                    <button
                      key={man.id}
                      className={`man-card ${selectedId === man.id ? 'selected' : ''}`}
                      onClick={() => setSelectedId(man.id)}
                    >
                      <div className={`portrait ${man.color}`}>
                        {man.name.charAt(0)}
                        <span className="portrait-status" />
                      </div>
                      <div className="man-card-body">
                        <div className="man-card-top">
                          <h3>{man.name}, {man.age}</h3>
                          <span className="card-menu">···</span>
                        </div>
                        <div className="man-location">⌖ {man.city}</div>
                        <span className="status-badge">{man.status}</span>
                        <p className="man-description">{man.about}</p>
                        <div className="interest-list">
                          {man.interests.slice(0, 2).map((interest) => (
                            <span key={interest}>{interest}</span>
                          ))}
                        </div>
                        <div className="man-card-footer">
                          <span>Открыть профиль</span>
                          <span>↗</span>
                        </div>
                      </div>
                    </button>
                  ))}
                  {filteredMen.length === 0 && (
                    <div className="empty-state">
                      <span>⌕</span>
                      <h3>Ничего не найдено</h3>
                      <p>Измените запрос или выберите другой этап.</p>
                      <button
                        className="text-button"
                        onClick={() => {
                          setSearch('')
                          setFilter('Все')
                        }}
                      >
                        Сбросить фильтры
                      </button>
                    </div>
                  )}
                </div>

                <aside className="panel detail-panel">
                  <div className="detail-top">
                    <span className="eyebrow">ПРОФИЛЬ ЗНАКОМСТВА</span>
                    <span className="detail-number">№ {String(selected.id).padStart(3, '0')}</span>
                  </div>
                  <div className={`portrait detail-portrait ${selected.color}`}>
                    {selected.name.charAt(0)}
                  </div>
                  <h2 className="detail-name">{selected.name}, {selected.age}</h2>
                  <p className="detail-location">⌖ {selected.city}</p>
                  <span className="status-badge">{selected.status}</span>
                  <div className="detail-section">
                    <h4>О человеке</h4>
                    <p>{selected.about}</p>
                  </div>
                  <div className="detail-section">
                    <h4>Интересы</h4>
                    <div className="interest-list">
                      {selected.interests.map((interest) => (
                        <span key={interest}>{interest}</span>
                      ))}
                    </div>
                  </div>
                  <div className="detail-section">
                    <h4>Последнее сообщение</h4>
                    <p className="last-message">“{selected.lastMessage}”</p>
                  </div>
                  <div className="detail-section">
                    <label htmlFor="status-select">Этап знакомства</label>
                    <select
                      id="status-select"
                      value={selected.status}
                      onChange={(event) => changeStatus(selected.id, event.target.value)}
                    >
                      <option>Первый контакт</option>
                      <option>Общение</option>
                      <option>Развитие отношений</option>
                      <option>Ожидает ответа</option>
                    </select>
                  </div>
                  <button
                    className="button-primary full-width"
                    onClick={() => setPage('messages')}
                  >
                    Перейти к общению ↗
                  </button>
                  <button
                    className="button-secondary full-width"
                    onClick={() => setPage('advisor')}
                  >
                    ✧ Получить рекомендацию
                  </button>
                </aside>
              </div>
            </>
          )}
          {page === 'messages' && (
            <section className="messenger-workspace" aria-label="Рабочее место WhatsApp MOMENTUM">
              <aside className="messenger-accounts">
                <div className="messenger-brand-row">
                  <span className="wa-logo">◉</span>
                  <strong>WhatsApp</strong>
                  <button className="icon-button add-account" title="Добавить WhatsApp" onClick={addWhatsAppAccount}>＋</button>
                </div>
                <div className="account-list">
                  {whatsAppAccounts.map((account, index) => (
                    <button
                      key={account.id}
                      className={`account-row ${activeWhatsAppAccountId === account.id || (!activeWhatsAppAccountId && index === 0) ? 'selected' : ''}`}
                      onClick={() => { setActiveWhatsAppAccountId(account.id); window.momentumDesktop?.openWhatsApp?.(account.id, account.label) }}
                    >
                      <span className="account-wa-icon">◉</span>
                      <span className="account-row-copy"><strong>{account.label}</strong><small><i className={`status-dot ${index < 2 ? 'online' : ''}`} />{index < 2 ? 'Онлайн' : 'Не подключён'}</small></span>
                      <span className="account-unread">{index === 0 ? '12' : index === 1 ? '5' : ''}</span>
                    </button>
                  ))}
                  {whatsAppAccounts.length === 0 && <p className="messenger-empty">Добавьте первый WhatsApp</p>}
                </div>
                <div className="translation-usage">
                  <strong>Баланс переводов</strong>
                  <p>12 450 <span>/ 20 000</span></p>
                  <div className="usage-track"><span /></div>
                  <button onClick={() => notify('Управление тарифом будет подключено позже')}>✦ Улучшить план</button>
                </div>
                <button className="support-button" onClick={() => notify('Поддержка будет подключена позже')}>♧ Поддержка</button>
              </aside>

              <aside className="messenger-chat-list">
                <div className="chat-list-heading"><h2>Чаты</h2><button className="icon-button" aria-label="Поиск">⌕</button></div>
                <label className="chat-search"><span>⌕</span><input value={chatSearch} onChange={(e) => setChatSearch(e.target.value)} placeholder="Поиск..." /></label>
                <div className="chat-filters"><button className="active">Все <b>12</b></button><button onClick={() => notify('Фильтр непрочитанных подключим к реальным чатам')}>Непрочитанные <b>3</b></button><button onClick={() => notify('Избранное будет подключено к реальным чатам')}>Важные</button></div>
                <div className="contact-list">
                  {activeDemoWorkspace.contacts.filter((contact) => `${contact.name} ${contact.preview}`.toLowerCase().includes(chatSearch.toLowerCase())).map((contact) => (
                    <button key={contact.name} className={`contact-row ${activeDemoChat === contact.name ? 'selected' : ''}`} onClick={() => selectDemoChat(contact.name)}>
                      <span className={`contact-avatar ${contact.color}`}>{contact.avatar}</span>
                      <span className="contact-copy"><strong>{contact.name}</strong><small>{contact.preview}</small></span>
                      <span className="contact-meta"><small>{contact.time}</small>{contact.count && <b>{contact.count}</b>}</span>
                    </button>
                  ))}
                </div>
              </aside>

              <section className="messenger-conversation">
                <header className="conversation-header">
                  <span className="contact-avatar coral large">{activeDemoChat === 'Carlos Ruiz' ? 'CR' : activeDemoChat.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span>
                  <div className="conversation-person"><strong>{activeDemoChat} <span className="favorite-star">★</span></strong><small><i className="status-dot online" /> Онлайн · демонстрация</small></div>
                  <div className="conversation-actions"><button title="Поиск по чату" onClick={() => notify('Поиск по переписке подключим к реальным сообщениям')}>⌕</button><button title="Звонок" onClick={() => notify('Звонки пока не подключены')}>♧</button><button title="Видео" onClick={() => notify('Видеозвонки пока не подключены')}>▣</button><button title="Ещё" onClick={() => notify('Дополнительные действия появятся позже')}>⋮</button></div>
                </header>
                <div className="conversation-body">
                  <div className="date-divider"><span>Сегодня</span></div>
                  {demoChatMessages.map((item, index) => (
                    <div className={`conversation-message ${item.from === 'me' ? 'mine' : 'theirs'}`} key={`${item.time}-${index}`}>
                      <div className="original-message">{item.original}<time>{item.time}</time></div>
                      <div className="translated-message"><span className="language-mark">🇷🇺</span><span>{item.translated}</span><button title="Скопировать перевод" onClick={() => { void navigator.clipboard?.writeText(item.translated); notify('Перевод скопирован') }}>▢</button></div>
                    </div>
                  ))}
                  <div className="image-message"><div className="scenic-placeholder"><span>◌</span><strong>Фото клиента</strong><small>Предпросмотр вложения</small></div><div className="translated-message"><span className="language-mark">🇷🇺</span><span>Похоже, отличное место! Ты там сейчас?</span><button title="Скопировать перевод" onClick={() => notify('Перевод скопирован')}>▢</button></div></div>
                </div>
                <form className="conversation-composer" onSubmit={(event) => { event.preventDefault(); if (!translatorDraft.trim()) return; updateActiveDemoWorkspace((workspace) => ({ ...workspace, messagesByChat: { ...workspace.messagesByChat, [workspace.selectedChat]: [...(workspace.messagesByChat[workspace.selectedChat] ?? []), { from: 'me', original: translatedDraft, translated: translatorDraft.trim(), time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) }] } })); notify('Демонстрация: сообщение добавлено локально, WhatsApp не отправлял его.'); setTranslatorDraft('') }}>
                  <button type="button" className="composer-plus" onClick={() => { void attachFileToAndroid() }}>＋</button><input value={translatorDraft} onChange={(event) => setTranslatorDraft(event.target.value)} placeholder="Введите сообщение на русском..." aria-label="Сообщение на русском" /><button type="button" className="composer-tool" onClick={() => notify('Эмодзи подключим позже')}>☺</button><button type="button" className="composer-tool" onClick={() => notify('Вложения подключим позже')}>♧</button><button type="submit" className="send-round" aria-label="Добавить демонстрационное сообщение">➤</button>
                </form>
              </section>

              <aside className="translator-panel">
                <div className="translator-tabs">
                  <button className={translatorTab === 'translator' ? 'active' : ''} onClick={() => setTranslatorTab('translator')}>Переводчик</button><button className={translatorTab === 'assistant' ? 'active' : ''} onClick={() => setTranslatorTab('assistant')}>ИИ-помощник</button><button className={translatorTab === 'notes' ? 'active' : ''} onClick={() => setTranslatorTab('notes')}>Заметки</button><button className={translatorTab === 'profile' ? 'active' : ''} onClick={() => setTranslatorTab('profile')}>Профиль</button>
                </div>
                {translatorTab === 'translator' && <div className="translator-content">
                  <div className="language-pair"><label>С языка (клиента)<select defaultValue="es"><option value="es">🇪🇸 Испанский</option><option value="en">🇬🇧 Английский</option><option value="fr">🇫🇷 Французский</option><option value="de">🇩🇪 Немецкий</option><option value="it">🇮🇹 Итальянский</option></select></label><span className="language-arrow">↔</span><label>На язык (оператора)<select defaultValue="ru"><option value="ru">🇷🇺 Русский</option><option value="en">🇬🇧 Английский</option><option value="uk">🇺🇦 Украинский</option></select></label></div>
                  <label className="toggle-row"><span>Автоматический перевод входящих</span><input type="checkbox" checked={incomingTranslation} onChange={(e) => setIncomingTranslation(e.target.checked)} /><i /></label><label className="toggle-row"><span>Переводить исходящие перед отправкой</span><input type="checkbox" checked={outgoingTranslation} onChange={(e) => setOutgoingTranslation(e.target.checked)} /><i /></label>
                  <div className="translator-divider" />
                  <div className="translation-block"><h3>Последнее сообщение клиента</h3><div className="translation-card"><p>{demoChatMessages[demoChatMessages.length - 1]?.original ?? ''}</p><p className="translated-line"><span>🇷🇺</span> {demoChatMessages[demoChatMessages.length - 1]?.translated ?? ''} <button onClick={() => notify('Перевод скопирован')} title="Копировать">▢</button></p></div></div>
                  <div className="translation-block"><h3>Ваш ответ</h3><textarea value={translatorDraft} onChange={(e) => setTranslatorDraft(e.target.value)} maxLength={1000} /><div className="character-count">{translatorDraft.length}/1000</div><button className="translate-button" onClick={() => { setTranslatedDraft('Por ahora, nada especial. Tal vez vaya al mar. ¿Y tú?'); notify('Демонстрационный перевод подготовлен') }}>✧ Перевести</button></div>
                  <div className="translation-block"><h3>Перевод для отправки</h3><div className="translation-card translated-output"><p>{outgoingTranslation ? translatedDraft : translatorDraft}</p><button className="copy-output" onClick={() => { void navigator.clipboard?.writeText(outgoingTranslation ? translatedDraft : translatorDraft); notify('Текст скопирован') }} title="Копировать">▢</button></div><div className="translation-actions"><button className="insert-button" onClick={() => { setTranslatorDraft(translatorDraft); notify('Текст готов к вставке в чат') }}>← Вставить в чат</button><button className="send-button" onClick={() => notify('Отправка в WhatsApp ещё не подключена')}>➤ Отправить</button></div></div>
                  <p className="demo-disclaimer">Демонстрационный режим: реальные сообщения и перевод ещё не подключены.</p>
                </div>}
                {translatorTab === 'assistant' && <div className="translator-content assistant-content"><div className="assistant-title"><span>✦</span><div><strong>ИИ-помощник</strong><small>Варианты ответов на основе диалога</small></div></div><p className="assistant-context">Контекст: {activeDemoChat} спрашивает о планах на выходные.</p>{['Тоже планирую немного отдохнуть. Куда ты хочешь поехать?', 'Звучит отлично! Я пока не решил, но тоже думаю о поездке. Есть идеи?', 'Ты уже был там? Расскажи, какая там сейчас погода.'].map((suggestion) => <button key={suggestion} className="suggestion-card" onClick={() => { setTranslatorDraft(suggestion); setTranslatorTab('translator'); notify('Вариант ответа добавлен в поле редактора') }}><span>{suggestion}</span><b>➤</b></button>)}<button className="translate-button" onClick={() => notify('Генерация ответов ИИ будет подключена позже')}>✦ Предложить ещё</button></div>}
                {translatorTab === 'notes' && <div className="translator-content"><h3>Заметки по контакту</h3><textarea className="notes-area" placeholder="Добавьте заметки для себя..." /><p className="demo-disclaimer">Заметки пока хранятся только в этом макете.</p></div>}
                {translatorTab === 'profile' && <div className="translator-content"><h3>{activeDemoChat}</h3><p className="assistant-context">Язык переписки: испанский</p><p className="assistant-context">Статус: активный диалог</p><button className="insert-button" onClick={() => notify('Профиль контакта будет подключён к данным MOMENTUM')}>Открыть профиль</button></div>}
              </aside>
            </section>
          )}
          {page === 'relations' && (
            <>
              <PageHeading
                eyebrow="ПУТЬ К БЛИЗОСТИ"
                title="Развитие отношений"
                description="Отслеживайте этапы, отмечайте договорённости и выбирайте следующий шаг."
              />
              <div className="relation-columns">
                {[
                  { title: 'Первый контакт', subtitle: 'Начало знакомства', status: 'Первый контакт' },
                  { title: 'Общение', subtitle: 'Узнаём друг друга', status: 'Общение' },
                  { title: 'Развитие отношений', subtitle: 'Углубление связи', status: 'Развитие отношений' },
                  { title: 'Ожидает ответа', subtitle: 'Нужна обратная связь', status: 'Ожидает ответа' },
                ].map((column, index) => (
                  <div className="relation-column" key={column.status}>
                    <div className="relation-column-heading">
                      <span className={`stage-marker stage-${['one', 'two', 'three', 'four'][index]}`} />
                      <h3>{column.title}</h3>
                      <span className="relation-count">
                        {men.filter((man) => man.status === column.status).length}
                      </span>
                    </div>
                    <p className="relation-subtitle">{column.subtitle}</p>
                    {men.filter((man) => man.status === column.status).map((man) => (
                      <button
                        className="relation-card"
                        key={man.id}
                        onClick={() => {
                          setSelectedId(man.id)
                          setPage('men')
                        }}
                      >
                        <div className="relation-person">
                          <div className={`portrait relation-avatar ${man.color}`}>
                            {man.name.charAt(0)}
                          </div>
                          <div>
                            <strong>{man.name}, {man.age}</strong>
                            <span>{man.city}</span>
                          </div>
                        </div>
                        <p>{man.lastMessage}</p>
                        <span className="relation-open">Открыть профиль ↗</span>
                      </button>
                    ))}
                    {men.filter((man) => man.status === column.status).length === 0 && (
                      <div className="column-empty">Здесь пока нет знакомств</div>
                    )}
                  </div>
                ))}
              </div>
              <div className="info-banner">
                <span className="sparkle">✧</span>
                <div>
                  <strong>У каждого знакомства свой темп</strong>
                  <p>Фиксируйте важные детали и ориентируйтесь на взаимный интерес, а не на скорость.</p>
                </div>
              </div>
            </>
          )}

          {page === 'advisor' && (
            <>
              <PageHeading
                eyebrow="MOMENTUM INTELLIGENCE"
                title="ИИ-советник"
                description="Поддержка в подготовке сообщений, понимании контекста и выборе следующего шага."
              />
              <div className="advisor-layout">
                <section className="panel advisor-main">
                  <div className="advisor-large-icon">✧</div>
                  <span className="eyebrow">ПЕРСОНАЛЬНАЯ РЕКОМЕНДАЦИЯ</span>
                  <h2>Как лучше продолжить общение?</h2>
                  <p className="advisor-description">
                    Выберите знакомство, чтобы получить подсказку с учётом его интересов и текущего этапа.
                  </p>
                  <label htmlFor="advisor-person">Знакомство</label>
                  <select
                    id="advisor-person"
                    value={selectedId}
                    onChange={(event) => setSelectedId(Number(event.target.value))}
                  >
                    {men.map((man) => (
                      <option key={man.id} value={man.id}>
                        {man.name} · {man.status}
                      </option>
                    ))}
                  </select>
                  <div className="advice-result">
                    <div className="advice-result-title">
                      <span>✧</span> Рекомендация
                    </div>
                    <p>{advice}</p>
                  </div>
                  <button className="button-primary" onClick={generateAdvice}>
                    ✧ Подготовить рекомендацию
                  </button>
                  <p className="demo-note">
                    Сейчас используются демонстрационные рекомендации. ИИ-модель ещё не подключена.
                  </p>
                </section>

                <aside className="panel advisor-side">
                  <h3>Чем я могу помочь</h3>
                  {[
                    ['✉', 'Подготовка ответа', 'Сформулировать тёплое и уместное сообщение.'],
                    ['文', 'Перевод', 'Помочь понять сообщение на другом языке.'],
                    ['♡', 'Контекст отношений', 'Подсветить важные детали общения.'],
                    ['↗', 'Следующий шаг', 'Предложить бережный способ продолжить диалог.'],
                  ].map(([icon, title, description]) => (
                    <div className="capability-row" key={title}>
                      <span className="capability-icon">{icon}</span>
                      <div>
                        <strong>{title}</strong>
                        <p>{description}</p>
                      </div>
                    </div>
                  ))}
                  <div className="privacy-note">
                    <span>◈</span>
                    <p>Рекомендации должны помогать искреннему общению, уважая личные границы обоих людей.</p>
                  </div>
                </aside>
              </div>
            </>
          )}

          {page === 'profile' && (
            <>
              <PageHeading
                eyebrow="ВАШ АККАУНТ"
                title="Мой профиль"
                description="Настройки рабочего пространства оператора."
              />
              <div className="profile-layout">
                <section className="panel profile-card">
                  <div className="profile-cover">
                    <div className="profile-avatar-large">{profileName.charAt(0).toUpperCase()}</div>
                  </div>
                  <h2>{profileName}</h2>
                  <p className="profile-role">Оператор MOMENTUM</p>
                  <span className="profile-status"><span /> Рабочее пространство активно</span>
                  <div className="profile-stat-row">
                    <div><strong>{men.length}</strong><span>Знакомств</span></div>
                    <div><strong>{messages.length}</strong><span>Сообщений в демо-чате</span></div>
                  </div>
                </section>
                <section className="panel settings-panel">
                  <span className="eyebrow">ЛИЧНЫЕ ДАННЫЕ</span>
                  <h2>Информация профиля</h2>
                  <p>Имя отображается в интерфейсе рабочего пространства.</p>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault()
                      notify('Настройки обновлены')
                    }}
                  >
                    <label htmlFor="profile-name">Имя оператора</label>
                    <input
                      id="profile-name"
                      value={profileName}
                      onChange={(event) => setProfileName(event.target.value)}
                      required
                    />
                    <label htmlFor="profile-email">Рабочая почта</label>
                    <input id="profile-email" value="operator@momentum.demo" disabled />
                    <label>Рабочее пространство</label>
                    <div className="readonly-field">MOMENTUM · Демонстрационный режим</div>
                    <button className="button-primary" type="submit">Сохранить настройки</button>
                  </form>
                  <p className="demo-note">
                    Демонстрационный профиль не изменяет данные на сервере.
                  </p>
                </section>
              </div>
            </>
          )}
        </div>

        <footer className="app-footer">
          <span><span className="footer-dot" /> MOMENTUM WORKSPACE</span>
          <span>Пространство для отношений, которые имеют значение.</span>
          <span>DEMO · 0.1</span>
        </footer>
      </main>

      {accountToDelete && (
        <div
          className="confirmation-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isDeletingWhatsAppAccount) setAccountToDelete(null)
          }}
        >
          <section
            className="confirmation-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-whatsapp-title"
            aria-describedby="delete-whatsapp-description"
          >
            <span className="section-eyebrow">ЛИЧНЫЙ АККАУНТ</span>
            <h2 id="delete-whatsapp-title">Удалить {accountToDelete.label}?</h2>
            <p id="delete-whatsapp-description">
              Карточка и сохранённый вход WhatsApp будут удалены с этого компьютера. Переписки в самом WhatsApp не удаляются.
            </p>
            <div className="confirmation-actions">
              <button
                className="button-secondary"
                onClick={() => setAccountToDelete(null)}
                disabled={isDeletingWhatsAppAccount}
              >
                Отмена
              </button>
              <button
                className="button-danger"
                onClick={() => void confirmDeleteWhatsAppAccount()}
                disabled={isDeletingWhatsAppAccount}
              >
                {isDeletingWhatsAppAccount ? 'Удаляем…' : 'Удалить карточку и вход'}
              </button>
            </div>
          </section>
        </div>
      )}
      {toast && <div className="toast-message">✓ {toast}</div>}
    </div>
  )
}

function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <section className="welcome-row page-heading">
      <div>
        <div className="eyebrow"><span className="eyebrow-line" />{eyebrow}</div>
        <h1>{title}</h1>
        <p className="subtitle">{description}</p>
      </div>
      {action}
    </section>
  )
}

function StatCard({
  icon,
  label,
  value,
  note,
}: {
  icon: string
  label: string
  value: string
  note: string
}) {
  return (
    <div className="panel stat-card">
      <div className="stat-top">
        <span className="stat-icon">{icon}</span>
        <span className="stat-indicator">↗</span>
      </div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-note"><span />{note}</div>
    </div>
  )
}

function PersonRow({ man, onClick }: { man: Man; onClick: () => void }) {
  return (
    <button className="person-row" onClick={onClick}>
      <div className={`portrait person-avatar ${man.color}`}>{man.name.charAt(0)}</div>
      <div className="person-main">
        <strong>{man.name}, {man.age}</strong>
        <span>{man.city}</span>
      </div>
      <div className="person-last-message">
        <span>{man.lastMessage}</span>
        <small>{man.status}</small>
      </div>
      <span className="row-arrow">↗</span>
    </button>
  )
}

export default App
