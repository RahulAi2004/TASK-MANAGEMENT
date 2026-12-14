// HTTP client for the Decoinks Task API. Token lives in localStorage.
const BASE = '/api'
let token = localStorage.getItem('dk_token')

export function setToken(t) {
  token = t
  if (t) localStorage.setItem('dk_token', t)
  else localStorage.removeItem('dk_token')
}
export function hasToken() {
  return Boolean(token)
}

async function req(path, opts = {}) {
  const res = await fetch(BASE + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...opts.headers,
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || res.statusText)
  return data
}

export const api = {
  login: (email, password) =>
    req('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  // Exchanges the Authentik forward-auth headers (added by nginx) for a token.
  sso: () => req('/auth/sso', { method: 'POST' }),
  me: () => req('/auth/me'),
  stats: () => req('/tasks/stats'),
  tasks: (params = {}) => req('/tasks?' + new URLSearchParams(params)),
  task: (id) => req('/tasks/' + id),
  createTask: (payload) => req('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  transition: (id, body) =>
    req(`/tasks/${id}/transition`, { method: 'POST', body: JSON.stringify(body) }),
  updateTask: (id, body) => req(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  // Admin only, soft delete (hidden everywhere, history kept). Reason goes into the activity.
  deleteTask: (id, reason) => req(`/tasks/${id}`, { method: 'DELETE', body: JSON.stringify(reason ? { reason } : {}) }),
  assignTask: (id, body) =>
    req(`/tasks/${id}/assign`, { method: 'POST', body: JSON.stringify(body) }),
  uploadFile: (id, body) => req(`/tasks/${id}/files`, { method: 'POST', body: JSON.stringify(body) }),
  getFile: (id, fileId) => req(`/tasks/${id}/files/${fileId}`),
  deleteFile: (id, fileId) => req(`/tasks/${id}/files/${fileId}`, { method: 'DELETE' }),
  runAi: (id) => req(`/tasks/${id}/ai/analyze`, { method: 'POST' }),
  updateNotes: (id, body) => req(`/tasks/${id}/notes`, { method: 'PATCH', body: JSON.stringify(body) }),
  // Alerts monitor: "I have seen this". Stored on the task's metadata, so the
  // CRM and Printshop monitors show the same tick.
  acknowledgeAlert: (id, ack) => req(`/tasks/${id}/acknowledge`, { method: 'POST', body: JSON.stringify({ ack }) }),
  addRecording: (id, body) => req(`/tasks/${id}/voice-notes`, { method: 'POST', body: JSON.stringify(body) }),
  deleteRecording: (id, noteId) => req(`/tasks/${id}/voice-notes/${noteId}`, { method: 'DELETE' }),
  comment: (id, text, audioData, audioTranscript) =>
    req(`/tasks/${id}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        commentText: text,
        ...(audioData ? { audioData } : {}),
        ...(audioData && audioTranscript ? { audioTranscript } : {}),
      }),
    }),
  transcribe: (audioData) =>
    req('/transcribe', { method: 'POST', body: JSON.stringify({ audioData }) }),
  toggleChecklist: (taskId, itemId, isCompleted) =>
    req(`/tasks/${taskId}/checklist/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isCompleted }),
    }),
  notifications: () => req('/notifications'),
  markNotificationsRead: () => req('/notifications/read-all', { method: 'POST' }),
  markNotificationRead: (id) => req(`/notifications/${id}/read`, { method: 'POST' }),
  remind: (taskId) => req(`/tasks/${taskId}/remind`, { method: 'POST' }),
  assignableUsers: () => req('/users?assignable=1'),
  workload: () => req('/users/workload'),
  users: () => req('/users'),
  inviteUser: (payload) => req('/users', { method: 'POST', body: JSON.stringify(payload) }),
  departments: () => req('/admin/departments'),
  createDepartment: (payload) => req('/admin/departments', { method: 'POST', body: JSON.stringify(payload) }),
  reports: () => req('/admin/reports'),
  activity: () => req('/admin/activity'),
  // Routine tasks (Task Settings: reusable definitions with SLA rules)
  options: () => req('/options'),
  addOption: (payload) => req('/options', { method: 'POST', body: JSON.stringify(payload) }),
  updateOption: (id, payload) => req(`/options/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  groups: () => req('/groups'),
  createGroup: (payload) => req('/groups', { method: 'POST', body: JSON.stringify(payload) }),
  routines: (params = {}) => req('/routines?' + new URLSearchParams(params)),
  createRoutine: (payload) => req('/routines', { method: 'POST', body: JSON.stringify(payload) }),
  updateRoutine: (id, payload) => req(`/routines/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  duplicateRoutine: (id) => req(`/routines/${id}/duplicate`, { method: 'POST' }),
  deleteRoutine: (id) => req(`/routines/${id}`, { method: 'DELETE' }),
  // Task templates (blueprints that create tasks)
  templates: (params = {}) => req('/templates?' + new URLSearchParams(params)),
  createTemplate: (payload) => req('/templates', { method: 'POST', body: JSON.stringify(payload) }),
  updateTemplate: (id, payload) => req(`/templates/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteTemplate: (id) => req(`/templates/${id}`, { method: 'DELETE' }),
  instantiateTemplate: (id, payload) => req(`/templates/${id}/instantiate`, { method: 'POST', body: JSON.stringify(payload) }),
}
