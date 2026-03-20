import axios from 'axios'

const api = axios.create({ baseURL: '/api', timeout: 120000 })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api

// ── Named API modules ─────────────────────────────────
export const authAPI = {
  register: (name, email, password) => api.post('/auth/register', { name, email, password }),
  login:    (email, password)       => api.post('/auth/login', { email, password }),
  me:       ()                      => api.get('/auth/me'),
  prefs:    (data)                  => api.patch('/auth/preferences', data),
}

export const jobsAPI = {
  list:      (params)               => api.get('/jobs', { params }),
  get:       (id)                   => api.get(`/jobs/${id}`),
  search:    (body)                 => api.post('/jobs/search', body),
  score:     (id)                   => api.post(`/jobs/${id}/score`),
  apply:     (id, body)             => api.post(`/jobs/${id}/apply`, body),
  approve:   (id, applicationId)   => api.post(`/jobs/${id}/approve`, { applicationId }),
  taskStatus:(taskId)               => api.get(`/jobs/tasks/${taskId}`),
}

export const resumeAPI = {
  list:        ()                   => api.get('/resume'),
  upload:      (form)               => api.post('/resume/upload', form, { headers: { 'Content-Type': 'multipart/form-data' } }),
  delete:      (id)                 => api.delete(`/resume/${id}`),
  setDefault:  (id)                 => api.patch(`/resume/${id}/set-default`),
  atsScore:    (resumeId, jd)       => api.post('/resume/ats-score', { resumeId, jobDescription: jd }),
  tailor:      (body)               => api.post('/resume/tailor', body),
  coverLetter: (body)               => api.post('/resume/cover-letter', body),
}

export const applicationsAPI = {
  list:         (params)            => api.get('/applications', { params }),
  updateStatus: (id, status, notes) => api.patch(`/applications/${id}/status`, { status, notes }),
  delete:       (id)                => api.delete(`/applications/${id}`),
}

export const analyticsAPI = {
  summary:  () => api.get('/analytics/summary'),
  activity: (days) => api.get('/analytics/activity', { params: { days } }),
  auditLog: () => api.get('/analytics/audit-log'),
}

export const agentAPI = {
  start:  (config) => api.post('/agent/start', config),
  stop:   ()       => api.post('/agent/stop'),
  status: ()       => api.get('/agent/status'),
}

export const modelsAPI = {
  list:       ()     => api.get('/models/'),
  delete:     (name) => api.delete(`/models/${name}`),
  setChatModel:  (name) => api.post(`/models/set-chat/${name}`),
  setEmbedModel: (name) => api.post(`/models/set-embed/${name}`),
  benchmark:  ()     => api.post('/models/benchmark'),
}
