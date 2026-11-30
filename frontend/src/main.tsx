import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router'

import { AuthProvider, useAuth } from '@/auth/AuthProvider'
import { AnalyticsUser } from '@/components/AnalyticsUser'
import { Guard } from '@/components/Guard'
import { Logo } from '@/components/Logo'
import { Shell } from '@/components/Shell'
import { ToastProvider } from '@/components/Toast'
import { ErrorBox } from '@/components/ui'
import { initAnalytics } from '@/lib/analytics'
import { ApiError, UnauthenticatedError, errorMessage } from '@/lib/http'
import { ClientesPage } from '@/pages/Clientes'
import { EquipePage } from '@/pages/Equipe'
import { EstoquePage } from '@/pages/RolosEstoque'
import { CostureirasPage } from '@/pages/Costureiras'
import { LinksPage } from '@/pages/Links'
import { OrcamentoImpressaoPage } from '@/pages/OrcamentoImpressao'
import { OrcamentoPedidoPage } from '@/pages/OrcamentoPedido'
import { OrcamentosPage } from '@/pages/Orcamentos'
import { OcorrenciasPage } from '@/pages/Ocorrencias'
import { DiarioPage } from '@/pages/Diario'
import { ProdutosPage } from '@/pages/ProdutosLoja'
import { TecidosPage, PersonalizacoesPage } from '@/pages/CadastrosUniformes'
import { TabelaLojaPage } from '@/pages/TabelaLoja'
import { FichaImpressaoPage, FichasLotePage } from '@/pages/FichaImpressao'
import { FechamentoPage } from '@/pages/Fechamento'
import { FinanceiroPage } from '@/pages/Financeiro'
import { LoginPage } from '@/pages/Login'
import { LinkPedidoPage } from '@/pages/LinkPedido'
import { AprovacaoArtePage } from '@/pages/AprovacaoArte'
import { PainelPage } from '@/pages/Painel'
import { PedidoPage } from '@/pages/Pedido'
import { SetoresPage } from '@/pages/Setores'
import { EstatisticasPage } from '@/pages/Estatisticas'
import { ProducaoPage } from '@/pages/Producao'
import { TrocarSenhaPage } from '@/pages/TrocarSenha'

import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      // Recusa do servidor (4xx) não melhora tentando de novo.
      retry: (count, error) =>
        !(error instanceof UnauthenticatedError) &&
        !(error instanceof ApiError && error.status < 500) &&
        count < 2,
    },
  },
})

const Splash = () => (
  <div className="brush-bg flex h-full items-center justify-center">
    <Logo className="h-16 animate-pulse" />
  </div>
)

const RequireSession = ({ children }: { children: ReactNode }) => {
  const { status, session, error } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <Splash />
  if (status === 'error')
    return (
      <div className="mx-auto max-w-md p-8">
        <ErrorBox
          message={errorMessage(error)}
          onRetry={() => window.location.reload()}
        />
      </div>
    )
  if (status === 'anonymous')
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (session?.user.mustChangePassword && location.pathname !== '/trocar-senha')
    return <Navigate to="/trocar-senha" replace />
  return <>{children}</>
}

/** A tela inicial de cada perfil: a produção vê o painel, o financeiro cai no financeiro. */
const Home = () => {
  const { can } = useAuth()
  if (can('uniforms.read')) return <PainelPage />
  if (can('finance.read')) return <Navigate to="/financeiro" replace />
  return <Navigate to="/clientes" replace />
}

const App = () => (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    {/* O link do pedido (F232): o cliente abre sem login. */}
    <Route path="/pedido/:token" element={<LinkPedidoPage />} />
    <Route path="/arte/:token" element={<AprovacaoArtePage />} />
    <Route
      path="/trocar-senha"
      element={
        <RequireSession>
          <TrocarSenhaPage />
        </RequireSession>
      }
    />
    <Route
      path="/pedidos/:id/imprimir"
      element={
        <RequireSession>
          <FichaImpressaoPage />
        </RequireSession>
      }
    />
    {/* O orçamento do pedido, para mandar ao cliente: tem preço, é de quem vê dinheiro. */}
    <Route
      path="/pedidos/:id/orcamento"
      element={
        <RequireSession>
          <Guard allow={(a) => a.seeMoney}>
            <OrcamentoPedidoPage />
          </Guard>
        </RequireSession>
      }
    />
    <Route
      path="/orcamentos/:id/imprimir"
      element={
        <RequireSession>
          <Guard allow={(a) => a.quotes}>
            <OrcamentoImpressaoPage />
          </Guard>
        </RequireSession>
      }
    />
    {/* Várias fichas de uma vez, marcadas na Planilha. */}
    <Route
      path="/fichas"
      element={
        <RequireSession>
          <FichasLotePage />
        </RequireSession>
      }
    />
    <Route
      element={
        <RequireSession>
          <Shell />
        </RequireSession>
      }
    >
      <Route index element={<Home />} />
      <Route path="producao" element={<ProducaoPage />} />
      <Route
        path="pedidos"
        element={<Navigate to="/producao?vista=lista" replace />}
      />
      <Route path="pedidos/:id" element={<PedidoPage />} />
      <Route
        path="financeiro"
        element={
          <Guard allow={(a) => a.finance}>
            <FinanceiroPage />
          </Guard>
        }
      />
      <Route
        path="financeiro/fechamento"
        element={
          <Guard allow={(a) => a.closing}>
            <FechamentoPage />
          </Guard>
        }
      />
      <Route
        path="clientes"
        element={
          <Guard allow={(a) => a.customers}>
            <ClientesPage />
          </Guard>
        }
      />
      <Route
        path="orcamentos"
        element={
          <Guard allow={(a) => a.quotes}>
            <OrcamentosPage />
          </Guard>
        }
      />
      <Route
        path="produtos"
        element={
          <Guard allow={(a) => a.products}>
            <ProdutosPage />
          </Guard>
        }
      />
      <Route
        path="tabela"
        element={
          <Guard allow={(a) => a.priceTable}>
            <TabelaLojaPage />
          </Guard>
        }
      />
      <Route
        path="tecidos"
        element={
          <Guard allow={(a) => a.priceTable}>
            <TecidosPage />
          </Guard>
        }
      />
      <Route
        path="personalizacoes"
        element={
          <Guard allow={(a) => a.priceTable}>
            <PersonalizacoesPage />
          </Guard>
        }
      />
      <Route
        path="estoque"
        element={
          <Guard allow={(a) => a.stock}>
            <EstoquePage />
          </Guard>
        }
      />
      <Route
        path="costureiras"
        element={
          <Guard allow={(a) => a.seamstresses}>
            <CostureirasPage />
          </Guard>
        }
      />
      <Route
        path="links"
        element={
          <Guard allow={(a) => a.clientLink}>
            <LinksPage />
          </Guard>
        }
      />
      <Route
        path="setores"
        element={
          <Guard allow={(a) => a.sectors}>
            <SetoresPage />
          </Guard>
        }
      />
      <Route
        path="estatisticas"
        element={
          <Guard allow={(a) => a.sectors}>
            <EstatisticasPage />
          </Guard>
        }
      />
      <Route path="ocorrencias" element={<OcorrenciasPage />} />
      <Route
        path="diario"
        element={
          <Guard allow={(a) => a.isManager}>
            <DiarioPage />
          </Guard>
        }
      />
      <Route
        path="equipe"
        element={
          <Guard allow={(a) => a.team}>
            <EquipePage />
          </Guard>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes>
)

initAnalytics()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AnalyticsUser />
          <ToastProvider>
            <App />
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>
)
