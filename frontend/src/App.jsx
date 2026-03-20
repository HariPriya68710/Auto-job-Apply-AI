import { Routes, Route, Navigate } from 'react-router-dom'
import { useStore } from './store/index.js'
import Layout from './components/layout/Layout.jsx'
import LoginPage from './pages/LoginPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import JobsPage from './pages/JobsPage.jsx'
import ResumePage from './pages/ResumePage.jsx'
import AgentPage from './pages/AgentPage.jsx'
import AnalyticsPage from './pages/AnalyticsPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import ApplicationsPage from './pages/ApplicationsPage.jsx'
import ModelsPage from './pages/ModelsPage.jsx'

const Protected = ({ children }) => {
  const token = useStore((s) => s.token)
  return token ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<Protected><Layout /></Protected>}>
        <Route index              element={<DashboardPage />} />
        <Route path="jobs"         element={<JobsPage />} />
        <Route path="resume"       element={<ResumePage />} />
        <Route path="agent"        element={<AgentPage />} />
        <Route path="applications" element={<ApplicationsPage />} />
        <Route path="analytics"    element={<AnalyticsPage />} />
        <Route path="models"       element={<ModelsPage />} />
        <Route path="settings"     element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
