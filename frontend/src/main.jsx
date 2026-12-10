import { StrictMode } from 'react'
import { AuthProvider } from './context/AuthContext'
import { SaveNoticeProvider } from './context/SaveNoticeProvider'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <SaveNoticeProvider>
          <App />
        </SaveNoticeProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
)
