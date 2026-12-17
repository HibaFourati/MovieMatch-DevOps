import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './App.css'
import FinalChoicePage from './pages/FinalChoicePage'
import HomePage from './pages/HomePage'
import LoadingPage from './pages/LoadingPage'
import PreferencesPage from './pages/PreferencesPage'
import ResultsPage from './pages/ResultsPage'
import RoomPage from './pages/RoomPage'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/room" element={<RoomPage />} />
        <Route path="/preferences" element={<PreferencesPage />} />
        <Route path="/loading" element={<LoadingPage />} />
        <Route path="/results" element={<ResultsPage />} />
        <Route path="/final-choice" element={<FinalChoicePage />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
