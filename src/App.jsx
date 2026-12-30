// src/App.jsx
import React, { lazy, Suspense, useEffect, useRef } from 'react'
import {
  HashRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigationType,
} from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import {
  BudgetsProvider,
  CategoriesProvider,
  CreditCardsProvider,
  GoalsProvider,
  InvoiceEventsProvider,
  NotificationsProvider,
  TransactionsProvider,
} from './contexts/AppContext'
import { AccountsProvider } from './contexts/AccountsContext'
import { ThemeProvider } from './contexts/ThemeContext'
import Navigation, { screenName } from './components/Navigation'
import BlockedAccountGate from './components/BlockedAccountGate'
import Onboarding from './components/Onboarding'
import LegalGate from './components/LegalGate'

// Notificações globais
import NotificationStack from './components/NotificationStack'
import ErrorBoundary from './components/ErrorBoundary'
import NotFound from './components/NotFound'
import Working from './components/Working'

const Dashboard = lazy(() => import('./components/Dashboard'))
const Landing = lazy(() => import('./components/Landing'))
const Login = lazy(() => import('./components/Login'))
const TransactionList = lazy(() => import('./components/TransactionList'))
const Accounts = lazy(() => import('./components/Accounts'))
const Categories = lazy(() => import('./components/Categories'))
const Goals = lazy(() => import('./components/Goals'))
const Investments = lazy(() => import('./components/Investments'))
const Savings = lazy(() => import('./components/Savings'))
const Budgets = lazy(() => import('./components/Budgets'))
const Reports = lazy(() => import('./components/Reports'))
const Profile = lazy(() => import('./components/Profile'))
const Admin = lazy(() => import('./components/Admin'))
const PwaUpdateNotice = lazy(() => import('./components/PwaUpdateNotice'))

const reload = () => window.location.reload()

const LoadingScreen = ({ label = 'Abrindo o Meu Real' }) => (
  <div className="aurora-app-shell flex h-screen items-center justify-center bg-[--bg-app] px-8">
    <Working label={label} onRetry={reload} className="max-w-xs" />
  </div>
)

const AppRoutes = () => {
  const { user, loading, isAdmin } = useAuth()
  const mainRef = useRef(null)
  const { pathname } = useLocation()
  const navigationType = useNavigationType()

  // Cada tela abre no topo; só o "voltar" mantém a posição.
  useEffect(() => {
    if (navigationType !== 'POP') mainRef.current?.scrollTo?.({ top: 0, behavior: 'instant' })
  }, [pathname, navigationType])

  if (loading) return <LoadingScreen label="Conferindo o seu acesso" />
  if (!user) {
    return (
      <Suspense key={pathname} fallback={<LoadingScreen />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/apresentacao" element={<Landing />} />
          <Route path="/criar-conta" element={<Login initialMode="register" />} />
          <Route path="*" element={<Login />} />
        </Routes>
      </Suspense>
    )
  }

  return (
    <AccountsProvider key={user.uid} userId={user.uid}>
      <CategoriesProvider userId={user.uid}>
        <CreditCardsProvider userId={user.uid}>
          <InvoiceEventsProvider userId={user.uid}>
            <GoalsProvider userId={user.uid}>
              <div className="aurora-app-shell flex h-dvh min-h-0 overflow-hidden bg-[--bg-app]">
                <Navigation />
                <main
                  ref={mainRef}
                  className="aurora-main min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-3 py-3 sm:px-5 sm:py-5 md:px-6 md:py-6 lg:scroll-pt-24 lg:px-8 lg:pb-8 lg:pt-[92px]"
                >
                  <BlockedAccountGate>
                    {/* A chave troca a tela na hora do toque; sem ela, a antiga fica parada até a nova chegar. */}
                    <Suspense
                      key={pathname}
                      fallback={
                        <Working
                          label={`Abrindo ${screenName(pathname)}`}
                          lines={5}
                          onRetry={reload}
                          className="p-4"
                        />
                      }
                    >
                      <Routes>
                        <Route path="/" element={<Navigate to="/dashboard" />} />
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route
                          path="/apresentacao"
                          element={<Navigate to="/dashboard" replace />}
                        />
                        <Route path="/entrar" element={<Navigate to="/dashboard" replace />} />
                        <Route path="/criar-conta" element={<Navigate to="/dashboard" replace />} />
                        {/* Endereço de uma tela retirada; atalhos antigos ainda chegam aqui. */}
                        <Route path="/money" element={<Navigate to="/dashboard" replace />} />
                        <Route
                          path="/cards"
                          element={<Navigate to="/transactions?view=cards" replace />}
                        />
                        <Route path="/transactions" element={<TransactionList />} />
                        <Route path="/accounts" element={<Accounts />} />
                        <Route path="/categories" element={<Categories />} />
                        <Route path="/goals" element={<Goals />} />
                        <Route path="/savings" element={<Savings />} />
                        <Route path="/investments" element={<Investments />} />
                        <Route path="/budgets" element={<Budgets />} />
                        <Route path="/reports" element={<Reports />} />
                        <Route path="/profile" element={<Profile />} />
                        <Route
                          path="/admin"
                          element={isAdmin ? <Admin /> : <Navigate to="/404" replace />}
                        />
                        <Route path="/404" element={<NotFound />} />
                        <Route path="*" element={<NotFound />} />
                      </Routes>
                    </Suspense>
                  </BlockedAccountGate>
                </main>
                <Onboarding />
                <LegalGate />
                <NotificationStack />
                <Suspense fallback={null}>
                  <PwaUpdateNotice />
                </Suspense>
              </div>
            </GoalsProvider>
          </InvoiceEventsProvider>
        </CreditCardsProvider>
      </CategoriesProvider>
    </AccountsProvider>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <HashRouter>
        <ThemeProvider>
          <AuthProvider>
            <NotificationsProvider>
              <BudgetsProvider>
                <TransactionsProvider>
                  <AppRoutes />
                </TransactionsProvider>
              </BudgetsProvider>
            </NotificationsProvider>
          </AuthProvider>
        </ThemeProvider>
      </HashRouter>
    </ErrorBoundary>
  )
}
