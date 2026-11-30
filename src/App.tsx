import LocaleProvider from './i18n/LocaleProvider'
import { Routes, Route } from 'react-router'
import Home from './pages/Home'

export default function App() {
  return (
    <LocaleProvider>
      <Routes>
        <Route path="/" element={<Home />} />
      </Routes>
    </LocaleProvider>
  )
}
