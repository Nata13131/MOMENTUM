const API_BASE = ''

export type Workspace = {
  id: string
  name: string
  type?: string
  ownerId?: string
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : `Ошибка API: ${response.status}`,
    )
  }

  return data as T
}

export async function checkApiHealth() {
  return request<{
    service: string
    status: string
    version: string
  }>('/health')
}

export async function login(userId: string, password: string) {
  const result = await request<{ token: string }>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ userId, password }),
  })

  localStorage.setItem('momentum_token', result.token)
  return result
}

export async function getWorkspaces() {
  const token = localStorage.getItem('momentum_token')

  if (!token) {
    throw new Error('Сначала необходимо войти в систему.')
  }

  return request<Workspace[]>('/api/v1/workspaces', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export function logoutLocal() {
  localStorage.removeItem('momentum_token')
}