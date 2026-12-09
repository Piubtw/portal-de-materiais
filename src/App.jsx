import { useEffect, useMemo, useState } from 'react'
import {
  Home,
  FilePlus2,
  ClipboardList,
  Package,
  Plus,
  Pencil,
  X,
  Trash2,
  CheckCircle2,
  MoreVertical,
  Settings,
  UserPlus,
  KeyRound,
  Sun,
  Moon,
  Search,
  ChevronDown,
  ChevronRight,
  Clock,
  Truck,
  AlertCircle,
  Layers,
  LogOut,
  ShieldCheck,
  Loader2,
} from 'lucide-react'

const api = async (url, opts = {}) => {
  const token = localStorage.getItem('token')
  const headers = { ...(opts.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  const r = await fetch(url, { ...opts, headers })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.erro || 'Erro ao comunicar com o servidor.')
  return d
}

const enviar = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

const STATUS = ['Pendente', 'Em Atendimento', 'Entregue']
const SETORES = ['Produção', 'Bobinamento', 'Expedição', 'Almoxarifado']

const BADGE_STYLE = {
  Pendente: 'bg-bad/15 text-bad border border-bad/25',
  'Em Atendimento': 'bg-warn/15 text-warn border border-warn/25',
  Entregue: 'bg-ok/15 text-ok border border-ok/25',
}

const DOT_STYLE = {
  Pendente: 'bg-bad',
  'Em Atendimento': 'bg-warn',
  Entregue: 'bg-ok',
}

const formatarData = (d) =>
  new Date(String(d).replace(' ', 'T')).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })

const normalizarTexto = (v) =>
  String(v ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const chaveDiaLocal = (d = new Date()) => {
  const dt = d instanceof Date ? d : new Date(String(d).replace(' ', 'T'))
  if (Number.isNaN(dt.getTime())) return ''
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

const totalItensQtd = (s) => s.itens.reduce((t, i) => t + Number(i.quantidade), 0)
const ehAlmoxarifado = (u) => String(u?.setor || '').trim().toLowerCase() === 'almoxarifado'

const inputClass =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text placeholder-muted outline-none transition-all duration-150 focus:border-brand focus:ring-2 focus:ring-brand/25'

function Badge({ status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide transition-colors ${BADGE_STYLE[status]}`}
    >
      {status === 'Pendente' ? (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-bad opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-bad" />
        </span>
      ) : (
        <span className={`h-1.5 w-1.5 rounded-full ${DOT_STYLE[status]}`} />
      )}
      {status}
    </span>
  )
}

function Chip({ ativo, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-[0.97] ${
        ativo
          ? 'border-brand bg-brand text-slate-950 shadow-sm shadow-brand/25'
          : 'border-border bg-bg text-muted hover:border-brand/50 hover:bg-subtle/60 hover:text-text'
      }`}
    >
      {children}
    </button>
  )
}

function StatCard({ label, valor, icon: Icon, tone = 'neutral', onClick, ativo, delay = 0 }) {
  const tones = {
    neutral: 'text-text bg-subtle',
    bad: 'text-bad bg-bad/12',
    warn: 'text-warn bg-warn/12',
    ok: 'text-ok bg-ok/12',
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      style={{ animationDelay: `${delay}ms` }}
      className={`group animate-card-in flex items-center justify-between rounded-xl border bg-surface p-4 text-left transition-all duration-200 ${
        onClick
          ? 'hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-md hover:shadow-black/20 active:translate-y-0 active:scale-[0.99]'
          : 'cursor-default!'
      } ${ativo ? 'border-brand ring-1 ring-brand/40' : 'border-border'}`}
    >
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted transition-colors group-hover:text-text/80">
          {label}
        </div>
        <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-text">{valor}</div>
      </div>
      <div
        className={`grid h-10 w-10 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-110 ${tones[tone]}`}
      >
        <Icon className="h-5 w-5" />
      </div>
    </button>
  )
}

function Dashboard({ lista, ir }) {
  const contar = (st) => lista.filter((x) => x.status === st).length
  const recentes = lista.slice(0, 6)
  const porSetor = SETORES.map((setor) => ({
    setor,
    qtd: lista.filter((s) => s.setor === setor).length,
  }))
  const maxSetor = Math.max(1, ...porSetor.map((x) => x.qtd))

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total de Solicitações"
          valor={lista.length}
          icon={Layers}
          tone="neutral"
          delay={0}
          onClick={() => ir('lista', '')}
        />
        <StatCard
          label="Pendentes"
          valor={contar('Pendente')}
          icon={AlertCircle}
          tone="bad"
          delay={50}
          onClick={() => ir('lista', 'Pendente')}
        />
        <StatCard
          label="Em Atendimento"
          valor={contar('Em Atendimento')}
          icon={Clock}
          tone="warn"
          delay={100}
          onClick={() => ir('lista', 'Em Atendimento')}
        />
        <StatCard
          label="Entregues"
          valor={contar('Entregue')}
          icon={Truck}
          tone="ok"
          delay={150}
          onClick={() => ir('lista', 'Entregue')}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <section
          style={{ animationDelay: '120ms' }}
          className="animate-card-in overflow-hidden rounded-xl border border-border bg-surface lg:col-span-8"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-text">Solicitações Recentes</h3>
              <p className="text-xs text-muted">Últimas movimentações registradas na fábrica</p>
            </div>
            <button
              type="button"
              onClick={() => ir('lista', '')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-brand transition hover:bg-brand/10"
            >
              Ver todas
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentes.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center">
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-subtle text-muted">
                <ClipboardList className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-text">Nenhuma solicitação registrada hoje</p>
                <p className="mt-0.5 text-[11px] text-muted">Crie uma nova solicitação para enviá-la ao almoxarifado.</p>
              </div>
              <button
                type="button"
                onClick={() => ir('nova')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-extrabold text-slate-950 transition hover:brightness-105 active:scale-[0.98]"
              >
                <Plus className="h-3.5 w-3.5" />
                Nova Solicitação
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-subtle/60 text-[11px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">OP</th>
                    <th className="px-4 py-2.5 font-semibold">Solicitante</th>
                    <th className="px-4 py-2.5 font-semibold">Setor</th>
                    <th className="px-4 py-2.5 font-semibold">Itens</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentes.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => ir('lista', s.status === 'Entregue' ? 'Entregue' : '')}
                      className="cursor-pointer transition-colors duration-150 hover:bg-subtle/50"
                    >
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-bold text-brand">{s.ordem_producao}</div>
                        <div className="text-[11px] text-muted">{formatarData(s.data_criacao)}</div>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-text">{s.solicitante}</td>
                      <td className="px-4 py-2.5 text-text">{s.setor}</td>
                      <td className="px-4 py-2.5 tabular-nums text-muted">
                        {s.itens.length} ({totalItensQtd(s)} un.)
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge status={s.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="space-y-4 lg:col-span-4">
          <section
            style={{ animationDelay: '160ms' }}
            className="animate-card-in rounded-xl border border-border bg-surface p-4"
          >
            <h3 className="text-sm font-bold text-text">Ações Rápidas</h3>
            <p className="mt-0.5 text-xs text-muted">Atalhos operacionais do turno</p>
            <div className="mt-3 space-y-2">
              <button
                type="button"
                onClick={() => ir('nova')}
                className="group flex w-full items-center justify-between rounded-lg bg-brand px-3.5 py-2.5 text-xs font-extrabold text-slate-950 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-brand/20 hover:brightness-105 active:translate-y-0 active:scale-[0.98]"
              >
                <span className="flex items-center gap-2">
                  <FilePlus2 className="h-4 w-4" />
                  Nova Solicitação
                </span>
                <ChevronRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>
              <button
                type="button"
                onClick={() => ir('almox')}
                className="group flex w-full items-center justify-between rounded-lg border border-border bg-bg px-3.5 py-2.5 text-xs font-bold text-text transition-all duration-150 hover:-translate-y-0.5 hover:border-brand/60 hover:bg-subtle/40 active:translate-y-0 active:scale-[0.98]"
              >
                <span className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-brand" />
                  Painel Almoxarifado
                </span>
                <ChevronRight className="h-4 w-4 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand" />
              </button>
            </div>
          </section>

          <section
            style={{ animationDelay: '200ms' }}
            className="animate-card-in rounded-xl border border-border bg-surface p-4"
          >
            <h3 className="text-sm font-bold text-text">Pedidos por Setor</h3>
            <div className="mt-3 space-y-2.5">
              {porSetor.map(({ setor, qtd }) => (
                <div key={setor}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="font-medium text-text">{setor}</span>
                    <span className="font-mono font-bold tabular-nums text-muted">{qtd}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-subtle">
                    <div
                      className="h-full rounded-full bg-brand transition-all duration-500 ease-out"
                      style={{ width: `${(qtd / maxSetor) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

function NovaSolicitacao({ aoSalvar }) {
  const vazio = { codigo_material: '', descricao_material: '', quantidade: 1 }
  const [cab, setCab] = useState({ solicitante: '', senhaSolicitante: '', setor: '', ordem_producao: '' })
  const [itens, setItens] = useState([])
  const [it, setIt] = useState(vazio)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [materiaisDb, setMateriaisDb] = useState([])
  const [mostrarListaDesc, setMostrarListaDesc] = useState(false)
  const [mostrarListaCod, setMostrarListaCod] = useState(false)

  useEffect(() => {
    api('/api/materiais')
      .then((dados) => setMateriaisDb(Array.isArray(dados) ? dados : []))
      .catch(() => setMateriaisDb([]))
  }, [])

  const catalogo = useMemo(() => {
    const mapa = {}
    materiaisDb.forEach((m) => {
      mapa[m.codigo] = m.descricao
    })
    return mapa
  }, [materiaisDb])

  const sugestoesDesc = useMemo(() => {
    const q = it.descricao_material.trim().toLowerCase()
    return materiaisDb.filter((m) => !q || m.descricao.toLowerCase().includes(q))
  }, [materiaisDb, it.descricao_material])

  const sugestoesCod = useMemo(() => {
    const q = it.codigo_material.trim().toUpperCase()
    return materiaisDb.filter((m) => !q || m.codigo.includes(q))
  }, [materiaisDb, it.codigo_material])

  const mudaCodigo = (valor) => {
    const c = valor.toUpperCase()
    setIt({ ...it, codigo_material: c, descricao_material: catalogo[c] ?? it.descricao_material })
  }

  const mudaDescricao = (valor) => {
    const encontrado = materiaisDb.find((m) => m.descricao === valor)
    setIt({
      ...it,
      descricao_material: valor,
      codigo_material: encontrado ? encontrado.codigo : it.codigo_material,
    })
  }

  const selecionarMaterial = (m) => {
    setIt({ ...it, codigo_material: m.codigo, descricao_material: m.descricao })
    setMostrarListaDesc(false)
    setMostrarListaCod(false)
    setErro('')
  }

  const ajustaQtd = (delta) =>
    setIt({ ...it, quantidade: Math.max(1, (parseInt(it.quantidade, 10) || 0) + delta) })

  const adicionarMaterial = () => {
    const q = parseInt(it.quantidade, 10)
    const cod = it.codigo_material.trim().toUpperCase()
    const desc = it.descricao_material.trim()

    if (!/^[A-Z][0-9]{8}[A-Z][0-9]{3}$/.test(cod)) {
      return setErro('Código inválido. Use o padrão: 1 letra + 8 números + 1 letra + 3 números.')
    }
    const valido = materiaisDb.find((m) => m.codigo === cod && m.descricao === desc)
    if (!valido) {
      return setErro('Material não encontrado na tabela de materiais. Selecione um item da lista.')
    }
    if (!(q > 0)) {
      return setErro('Informe uma quantidade válida.')
    }
    setErro('')
    const idx = itens.findIndex((x) => x.codigo_material === cod)
    if (idx >= 0) {
      setItens(itens.map((x, k) => (k === idx ? { ...x, quantidade: x.quantidade + q } : x)))
    } else {
      setItens([...itens, { codigo_material: cod, descricao_material: desc, quantidade: q }])
    }
    setIt(vazio)
  }

  const enviarSolicitacao = async () => {
    if (!cab.solicitante.trim() || !cab.senhaSolicitante || !cab.setor || !cab.ordem_producao.trim()) {
      return setErro('Preencha solicitante, senha, setor e Ordem de Produção (OP).')
    }
    if (itens.length === 0) {
      return setErro('Adicione ao menos um material antes de solicitar.')
    }
    setEnviando(true)
    try {
      await aoSalvar({ ...cab, itens })
      setItens([])
      setIt(vazio)
      setErro('')
      setCab({ ...cab, senhaSolicitante: '', ordem_producao: '' })
    } catch (e) {
      setErro(e.message)
    } finally {
      setEnviando(false)
    }
  }

  const passo1Pronto = Boolean(
    cab.solicitante.trim() && cab.senhaSolicitante && cab.ordem_producao.trim() && cab.setor
  )
  const materialSelecionadoValido = useMemo(
    () =>
      materiaisDb.some(
        (m) =>
          m.codigo === it.codigo_material.trim().toUpperCase() &&
          m.descricao === it.descricao_material.trim()
      ),
    [materiaisDb, it.codigo_material, it.descricao_material]
  )

  return (
    <div className="space-y-4">
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        <section
          style={{ animationDelay: '0ms' }}
          className="animate-card-in space-y-4 rounded-xl border border-border bg-surface p-4 lg:col-span-5"
        >
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <div className="flex items-center gap-2.5">
              <span
                className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-extrabold transition-colors ${
                  passo1Pronto ? 'bg-ok text-slate-950' : 'bg-brand/15 text-brand'
                }`}
              >
                {passo1Pronto ? '✓' : '1'}
              </span>
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-brand">Dados da Solicitação</h3>
                <p className="mt-0.5 text-xs text-muted">Identifique o responsável e a ordem</p>
              </div>
            </div>
          </div>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">Solicitante</span>
            <input
              className={inputClass}
              value={cab.solicitante}
              onChange={(e) => {
                setCab({ ...cab, solicitante: e.target.value })
                setErro('')
              }}
              placeholder="Nome ou usuário cadastrado"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
              Senha do Solicitante
            </span>
            <input
              className={inputClass}
              type="password"
              value={cab.senhaSolicitante}
              onChange={(e) => {
                setCab({ ...cab, senhaSolicitante: e.target.value })
                setErro('')
              }}
              placeholder="Senha do usuário"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
              Ordem de Produção (OP)
            </span>
            <input
              className={`${inputClass} font-mono`}
              value={cab.ordem_producao}
              onChange={(e) => {
                setCab({ ...cab, ordem_producao: e.target.value.toUpperCase() })
                setErro('')
              }}
              placeholder="Ex.: 26205-33"
            />
          </label>

          <div>
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted">Setor</span>
            <div className="grid grid-cols-2 gap-2">
              {SETORES.map((s) => (
                <Chip
                  key={s}
                  ativo={cab.setor === s}
                  onClick={() => {
                    setCab({ ...cab, setor: s })
                    setErro('')
                  }}
                >
                  {s}
                </Chip>
              ))}
            </div>
          </div>
        </section>

        <section
          style={{ animationDelay: '70ms' }}
          className="animate-card-in space-y-4 rounded-xl border border-border bg-surface p-4 lg:col-span-7"
        >
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <div className="flex items-center gap-2.5">
              <span
                className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-extrabold transition-colors ${
                  itens.length > 0 ? 'bg-ok text-slate-950' : 'bg-brand/15 text-brand'
                }`}
              >
                {itens.length > 0 ? '✓' : '2'}
              </span>
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-brand">Seleção de Materiais</h3>
                <p className="mt-0.5 text-xs text-muted">Busque por código padrão ou descrição cadastrada</p>
              </div>
            </div>
            {materialSelecionadoValido && (
              <span className="animate-dropdown-in inline-flex items-center gap-1 rounded-full bg-ok/15 px-2 py-0.5 text-[10px] font-bold text-ok">
                <CheckCircle2 className="h-3 w-3" />
                Item válido
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-7">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
                Código do Material
              </span>
              <input
                className={`${inputClass} font-mono`}
                value={it.codigo_material}
                onFocus={() => setMostrarListaCod(true)}
                onBlur={() => setTimeout(() => setMostrarListaCod(false), 150)}
                onChange={(e) => {
                  mudaCodigo(e.target.value)
                  setMostrarListaCod(true)
                }}
                placeholder="Ex.: S10100001P001"
              />
              {mostrarListaCod && sugestoesCod.length > 0 && (
                <ul className="animate-dropdown-in absolute left-0 right-0 z-20 mt-1 max-h-44 overflow-y-auto rounded-lg border border-border bg-surface shadow-xl">
                  {sugestoesCod.map((m) => (
                    <li key={m.codigo}>
                      <button
                        type="button"
                        onMouseDown={() => selecionarMaterial(m)}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-subtle"
                      >
                        <span className="shrink-0 font-mono text-[11px] font-bold text-brand">{m.codigo}</span>
                        <span className="truncate text-muted">{m.descricao}</span>
                        <span className="shrink-0 font-mono text-[10px] text-muted/80">Est: {m.quantidade}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="sm:col-span-5">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">Quantidade</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => ajustaQtd(-1)}
                  className="w-9 shrink-0 rounded-lg border border-border bg-bg text-sm font-bold text-text transition hover:border-brand/50 hover:bg-subtle active:scale-90"
                >
                  −
                </button>
                <input
                  className={`${inputClass} text-center font-bold tabular-nums`}
                  inputMode="numeric"
                  value={it.quantidade}
                  onChange={(e) => setIt({ ...it, quantidade: e.target.value.replace(/\D/g, '') })}
                />
                <button
                  type="button"
                  onClick={() => ajustaQtd(1)}
                  className="w-9 shrink-0 rounded-lg border border-border bg-bg text-sm font-bold text-text transition hover:border-brand/50 hover:bg-subtle active:scale-90"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div className="relative">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">Descrição</span>
            <input
              className={inputClass}
              value={it.descricao_material}
              onFocus={() => setMostrarListaDesc(true)}
              onBlur={() => setTimeout(() => setMostrarListaDesc(false), 150)}
              onChange={(e) => {
                mudaDescricao(e.target.value)
                setMostrarListaDesc(true)
              }}
              placeholder="Clique para selecionar um material"
            />
            {mostrarListaDesc && sugestoesDesc.length > 0 && (
              <ul className="animate-dropdown-in absolute left-0 right-0 z-20 mt-1 max-h-44 overflow-y-auto rounded-lg border border-border bg-surface shadow-xl">
                {sugestoesDesc.map((m) => (
                  <li key={m.codigo}>
                    <button
                      type="button"
                      onMouseDown={() => selecionarMaterial(m)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-subtle"
                    >
                      <span className="truncate font-semibold text-text">{m.descricao}</span>
                      <span className="shrink-0 font-mono text-[11px] text-brand">{m.codigo}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={adicionarMaterial}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-brand py-2 text-xs font-bold text-brand transition-all duration-150 hover:bg-brand/10 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            Adicionar Item à Lista
          </button>

          <div className="overflow-hidden rounded-lg border border-border bg-bg">
            {itens.length === 0 ? (
              <div className="px-3 py-5 text-center text-xs text-muted">Nenhum item adicionado ainda.</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-subtle/60 text-[10px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Código</th>
                    <th className="px-3 py-2 font-semibold">Descrição</th>
                    <th className="px-3 py-2 text-right font-semibold">Qtd</th>
                    <th className="w-9 px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {itens.map((i, k) => (
                    <tr key={i.codigo_material} className="animate-row-in transition-colors hover:bg-subtle/40">
                      <td className="px-3 py-2 font-mono font-bold text-brand">{i.codigo_material}</td>
                      <td className="px-3 py-2 text-text">{i.descricao_material}</td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums text-text">{i.quantidade}×</td>
                      <td className="px-2 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => setItens(itens.filter((_, x) => x !== k))}
                          className="rounded-md p-1 text-bad transition hover:bg-bad/15 active:scale-90"
                          aria-label="Remover"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {erro && (
            <div className="animate-dropdown-in flex items-center gap-2 rounded-lg border border-bad/40 bg-bad/15 px-3 py-2 text-xs font-bold text-bad">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{erro}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <span className="text-xs font-semibold text-muted">
              {itens.length} {itens.length === 1 ? 'material' : 'materiais'} ·{' '}
              {itens.reduce((t, i) => t + i.quantidade, 0)} un. no total
            </span>
            <button
              type="button"
              onClick={enviarSolicitacao}
              disabled={enviando}
              className="flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-xs font-extrabold text-slate-950 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-brand/25 hover:brightness-105 active:translate-y-0 active:scale-[0.98] disabled:translate-y-0 disabled:opacity-50 disabled:shadow-none"
            >
              {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {enviando ? 'ENVIANDO...' : 'SOLICITAR MATERIAL'}
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}

function Consulta({ lista, filtroInicial = '' }) {
  const [busca, setBusca] = useState('')
  const [st, setSt] = useState(filtroInicial)
  const [aberta, setAberta] = useState(null)

  useEffect(() => {
    setSt(filtroInicial)
  }, [filtroInicial])

  const naoEntregues = lista.filter((x) => x.status !== 'Entregue')
  const termos = useMemo(() => normalizarTexto(busca).split(/\s+/).filter(Boolean), [busca])

  const filtrada = lista.filter((s) => {
    const bateStatus = !st ? s.status !== 'Entregue' : s.status === st
    if (!bateStatus) return false
    if (termos.length === 0) return true
    const textoBase = normalizarTexto(
      [
        s.ordem_producao,
        s.numero_solicitacao,
        s.solicitante,
        s.setor,
        ...s.itens.flatMap((i) => [i.descricao_material, i.codigo_material]),
      ].join(' ')
    )
    return termos.every((t) => textoBase.includes(t))
  })

  return (
    <div className="space-y-4">
      <section className="animate-card-in flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip ativo={!st} onClick={() => setSt('')}>
            Todas ({naoEntregues.length})
          </Chip>
          {STATUS.map((s) => (
            <Chip key={s} ativo={st === s} onClick={() => setSt(st === s ? '' : s)}>
              {s} ({lista.filter((x) => x.status === s).length})
            </Chip>
          ))}
        </div>

        <div className="group relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted transition-colors group-focus-within:text-brand" />
          <input
            type="text"
            aria-label="Pesquisar ordens de produção por descrição, OP ou solicitante"
            className={`${inputClass} pl-8 ${busca ? 'pr-8' : ''} text-xs`}
            placeholder="Buscar OP, descrição ou solicitante..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          {busca && (
            <button
              type="button"
              onClick={() => setBusca('')}
              aria-label="Limpar busca"
              className="animate-dropdown-in absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted transition hover:bg-subtle hover:text-text"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </section>

      <section style={{ animationDelay: '60ms' }} className="animate-card-in overflow-hidden rounded-xl border border-border bg-surface">
        {filtrada.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 px-4 py-12 text-center">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-subtle text-muted">
              <Search className="h-4 w-4" />
            </div>
            <p className="text-xs font-semibold text-muted">Nenhuma solicitação encontrada com esses filtros.</p>
            {(busca || st) && (
              <button
                type="button"
                onClick={() => {
                  setBusca('')
                  setSt('')
                }}
                className="rounded-lg border border-border bg-bg px-3 py-1.5 text-[11px] font-bold text-text transition hover:border-brand hover:text-brand"
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filtrada.map((s, idx) => {
              const expandida = aberta === s.id
              const itensBatendo =
                termos.length > 0
                  ? s.itens.filter((i) =>
                      termos.some((t) =>
                        normalizarTexto(`${i.codigo_material} ${i.descricao_material}`).includes(t)
                      )
                    )
                  : []
              return (
                <div
                  key={s.id}
                  style={{ animationDelay: `${Math.min(idx * 30, 240)}ms` }}
                  className={`animate-row-in transition-colors ${expandida ? 'bg-subtle/20' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => setAberta(expandida ? null : s.id)}
                    className={`grid w-full grid-cols-12 items-center gap-2 px-4 py-3 text-left text-xs transition-all duration-150 hover:bg-subtle/50 ${
                      expandida ? 'border-l-2 border-l-brand' : 'border-l-2 border-l-transparent'
                    }`}
                  >
                    <div className="col-span-5 flex items-center gap-2 sm:col-span-4">
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${
                          expandida ? 'rotate-180 text-brand' : ''
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-brand">{s.ordem_producao}</div>
                        <div className="text-[11px] text-muted">{formatarData(s.data_criacao)}</div>
                        {itensBatendo.length > 0 && (
                          <div className="truncate text-[11px] text-text/80">
                            {itensBatendo.map((i) => i.descricao_material).join(', ')}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="hidden truncate text-text sm:col-span-4 sm:block md:col-span-3">{s.solicitante}</div>
                    <div className="hidden text-muted md:col-span-2 md:block">{s.setor}</div>
                    <div className="col-span-3 tabular-nums text-muted sm:col-span-2 md:col-span-1">
                      {s.itens.length} ({totalItensQtd(s)})
                    </div>
                    <div className="col-span-4 flex justify-end sm:col-span-2">
                      <Badge status={s.status} />
                    </div>
                  </button>

                  <div className="accordion-content" data-open={expandida}>
                    <div className="accordion-inner">
                      <div className="border-t border-border bg-bg/70 px-4 py-3">
                        <div className="mb-2 flex flex-wrap gap-4 text-[11px] text-muted sm:hidden">
                          <span>
                            Solicitante: <b className="text-text">{s.solicitante}</b>
                          </span>
                          <span>
                            Setor: <b className="text-text">{s.setor}</b>
                          </span>
                        </div>
                        <ul className="divide-y divide-border rounded-lg border border-border bg-surface px-3">
                          {s.itens.map((i, itemIdx) => (
                            <li key={i.id || itemIdx} className="flex items-center justify-between gap-2 py-2 text-xs">
                              <span className="truncate">
                                <b className="font-mono text-brand">{i.codigo_material}</b>{' '}
                                <span className="text-text">{i.descricao_material}</span>
                              </span>
                              <span className="shrink-0 font-mono font-bold tabular-nums text-text">{i.quantidade}×</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

function Almoxarifado({ lista, mudarStatus, flash }) {
  const [filtro, setFiltro] = useState('')
  const [modalAdd, setModalAdd] = useState(false)
  const [modalEdit, setModalEdit] = useState(false)
  const [senhaEdit, setSenhaEdit] = useState('')
  const [desbloqueado, setDesbloqueado] = useState(false)
  const [erroSenha, setErroSenha] = useState('')

  const [novoMat, setNovoMat] = useState({ codigo: '', descricao: '', familia: '', quantidade: '' })
  const [salvandoAdd, setSalvandoAdd] = useState(false)
  const [mostrarCodAdd, setMostrarCodAdd] = useState(false)

  const [materiais, setMateriais] = useState([])
  const [carregandoMats, setCarregandoMats] = useState(false)
  const [buscaEdit, setBuscaEdit] = useState('')
  const [mostrarListaBuscaEdit, setMostrarListaBuscaEdit] = useState(false)
  const [editando, setEditando] = useState(null)
  const [mostrarCodEditForm, setMostrarCodEditForm] = useState(false)
  const [salvandoEdit, setSalvandoEdit] = useState(false)

  const contar = (st) => lista.filter((x) => x.status === st).length
  const naoEntregues = lista.filter((x) => x.status !== 'Entregue')
  const ordem = { Pendente: 0, 'Em Atendimento': 1, Entregue: 2 }

  const visiveis = lista
    .filter((s) => (!filtro ? s.status !== 'Entregue' : s.status === filtro))
    .sort((a, b) => ordem[a.status] - ordem[b.status] || b.id - a.id)

  const carregarMateriais = async () => {
    setCarregandoMats(true)
    try {
      const dados = await api('/api/materiais')
      setMateriais(Array.isArray(dados) ? dados : [])
    } catch (e) {
      flash(e.message, false)
    } finally {
      setCarregandoMats(false)
    }
  }

  const materiaisFiltradosAdd = useMemo(() => {
    const q = novoMat.codigo.trim().toUpperCase()
    return materiais.filter((m) => !q || m.codigo.includes(q) || m.descricao.toUpperCase().includes(q))
  }, [materiais, novoMat.codigo])

  const materiaisFiltradosEdit = useMemo(() => {
    const q = buscaEdit.trim().toLowerCase()
    return materiais.filter(
      (m) =>
        !q ||
        m.codigo.toLowerCase().includes(q) ||
        m.descricao.toLowerCase().includes(q) ||
        String(m.familia).includes(q)
    )
  }, [materiais, buscaEdit])

  const materiaisCodDropdownEdit = useMemo(() => {
    if (!editando) return []
    const q = editando.codigo.trim().toUpperCase()
    return materiais.filter((m) => !q || m.codigo.includes(q))
  }, [materiais, editando])

  const abrirModalAdd = () => {
    setModalAdd(true)
    carregarMateriais()
  }

  const adicionarMaterial = async (e) => {
    e.preventDefault()
    setSalvandoAdd(true)
    try {
      const r = await api(
        '/api/materiais',
        enviar('POST', {
          codigo: novoMat.codigo.trim().toUpperCase(),
          descricao: novoMat.descricao.trim(),
          familia: novoMat.familia.trim(),
          quantidade: Number(novoMat.quantidade),
        })
      )
      flash(`Material ${r.codigo} cadastrado com sucesso.`)
      setNovoMat({ codigo: '', descricao: '', familia: '', quantidade: '' })
      setModalAdd(false)
    } catch (e) {
      flash(e.message, false)
    } finally {
      setSalvandoAdd(false)
    }
  }

  const abrirEdicao = () => {
    setSenhaEdit('')
    setErroSenha('')
    setBuscaEdit('')
    setEditando(null)
    setModalEdit(true)
    if (desbloqueado) {
      carregarMateriais()
    }
  }

  const verificarSenhaEdit = (e) => {
    e.preventDefault()
    if (senhaEdit === '050794') {
      setDesbloqueado(true)
      setErroSenha('')
      carregarMateriais()
    } else {
      setErroSenha('Senha incorreta.')
    }
  }

  const iniciarEdicao = (m) => {
    setEditando({ ...m, codigoOriginal: m.codigo })
    setMostrarListaBuscaEdit(false)
    setMostrarCodEditForm(false)
  }

  const salvarEdicao = async (e) => {
    e.preventDefault()
    if (!editando) return
    setSalvandoEdit(true)
    try {
      const atualizado = await api(
        `/api/materiais/${encodeURIComponent(editando.codigoOriginal)}`,
        enviar('PUT', {
          codigo: editando.codigo.trim().toUpperCase(),
          descricao: editando.descricao.trim(),
          familia: editando.familia.trim(),
          quantidade: Number(editando.quantidade),
        })
      )
      setMateriais((prev) =>
        prev.map((m) => (m.codigo === editando.codigoOriginal ? atualizado : m))
      )
      setEditando(null)
      flash(`Material ${atualizado.codigo} atualizado.`)
    } catch (e) {
      flash(e.message, false)
    } finally {
      setSalvandoEdit(false)
    }
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setModalAdd(false)
        setModalEdit(false)
      }
    }
    if (modalAdd || modalEdit) {
      window.addEventListener('keydown', onKey)
      return () => window.removeEventListener('keydown', onKey)
    }
  }, [modalAdd, modalEdit])

  const cardTone = {
    Pendente: 'border-l-bad',
    'Em Atendimento': 'border-l-warn',
    Entregue: 'border-l-ok',
  }

  return (
    <div className="space-y-4">
      <div className="animate-card-in flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip ativo={!filtro} onClick={() => setFiltro('')}>
            Todas ({naoEntregues.length})
          </Chip>
          {STATUS.map((s) => (
            <Chip key={s} ativo={filtro === s} onClick={() => setFiltro(filtro === s ? '' : s)}>
              {s} ({contar(s)})
            </Chip>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">Materiais:</span>
          <button
            type="button"
            title="Adicionar material"
            onClick={abrirModalAdd}
            className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-bg text-text transition-all duration-150 hover:border-brand hover:bg-brand/10 hover:text-brand active:scale-90"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Editar materiais"
            onClick={abrirEdicao}
            className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-bg text-text transition-all duration-150 hover:border-brand hover:bg-brand/10 hover:text-brand active:scale-90"
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      </div>

      {visiveis.length === 0 ? (
        <div className="animate-card-in flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-surface py-12 text-center">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-subtle text-muted">
            <Package className="h-5 w-5" />
          </div>
          <p className="text-xs font-semibold text-muted">Nenhuma solicitação neste status.</p>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {visiveis.map((s, idx) => (
            <article
              key={s.id}
              style={{ animationDelay: `${Math.min(idx * 45, 270)}ms` }}
              className={`animate-card-in flex flex-col justify-between rounded-xl border border-l-[3px] border-border bg-surface p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/20 ${
                cardTone[s.status] || ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">OP</span>
                      <span className="font-mono text-sm font-extrabold text-brand">{s.ordem_producao}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted">
                      {s.solicitante} · {s.setor} · {formatarData(s.data_criacao)}
                    </div>
                  </div>
                  <Badge status={s.status} />
                </div>

                <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-bg px-3">
                  {s.itens.map((i, itemIdx) => (
                    <li key={i.id || itemIdx} className="flex items-center justify-between gap-2 py-2 text-xs">
                      <span className="truncate">
                        <b className="font-mono text-brand">{i.codigo_material}</b>{' '}
                        <span className="text-text">{i.descricao_material}</span>
                      </span>
                      <span className="shrink-0 font-mono font-bold tabular-nums text-text">{i.quantidade}×</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={s.status !== 'Pendente'}
                  onClick={() => mudarStatus(s.id, 'Em Atendimento')}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-warn py-2 text-xs font-extrabold text-slate-950 transition-all duration-150 hover:brightness-105 active:scale-[0.98] disabled:opacity-25 disabled:active:scale-100"
                >
                  <Clock className="h-3.5 w-3.5" />
                  Atender
                </button>
                <button
                  type="button"
                  disabled={s.status === 'Entregue'}
                  onClick={() => mudarStatus(s.id, 'Entregue')}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-ok py-2 text-xs font-extrabold text-slate-950 transition-all duration-150 hover:brightness-105 active:scale-[0.98] disabled:opacity-25 disabled:active:scale-100"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Entregar
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {modalAdd && (
        <div
          onClick={() => setModalAdd(false)}
          className="animate-backdrop-in fixed inset-0 z-40 grid place-items-center bg-black/70 p-4 backdrop-blur-xs"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={adicionarMaterial}
            className="animate-modal-in w-full max-w-md space-y-3 rounded-xl border border-border bg-surface p-5 text-text shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <h3 className="text-sm font-extrabold">Adicionar Material</h3>
              <button type="button" onClick={() => setModalAdd(false)} className="text-muted hover:text-text">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
                Código do Item
              </span>
              <input
                className={`${inputClass} font-mono`}
                placeholder="Ex.: S10100001P001"
                value={novoMat.codigo}
                onFocus={() => setMostrarCodAdd(true)}
                onBlur={() => setTimeout(() => setMostrarCodAdd(false), 150)}
                onChange={(e) => {
                  setNovoMat({ ...novoMat, codigo: e.target.value.toUpperCase() })
                  setMostrarCodAdd(true)
                }}
                required
              />
              {mostrarCodAdd && materiaisFiltradosAdd.length > 0 && (
                <ul className="animate-dropdown-in absolute left-0 right-0 z-20 mt-1 max-h-40 overflow-y-auto rounded-lg border border-border bg-surface shadow-xl">
                  <li className="border-b border-border bg-subtle/60 px-3 py-1 text-[10px] font-bold uppercase text-muted">
                    Itens já cadastrados (padrão de código)
                  </li>
                  {materiaisFiltradosAdd.map((m) => (
                    <li key={m.codigo}>
                      <button
                        type="button"
                        onMouseDown={() => {
                          setNovoMat({ ...novoMat, codigo: m.codigo })
                          setMostrarCodAdd(false)
                        }}
                        className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs hover:bg-subtle"
                      >
                        <span className="shrink-0 font-mono text-[11px] font-bold text-brand">{m.codigo}</span>
                        <span className="truncate text-muted">{m.descricao}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">Descrição</span>
              <input
                className={inputClass}
                placeholder="Descrição do material"
                value={novoMat.descricao}
                onChange={(e) => setNovoMat({ ...novoMat, descricao: e.target.value })}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">Família</span>
                <input
                  className={`${inputClass} font-mono`}
                  placeholder="4 dígitos"
                  maxLength={4}
                  value={novoMat.familia}
                  onChange={(e) => setNovoMat({ ...novoMat, familia: e.target.value.replace(/\D/g, '') })}
                  required
                />
              </div>
              <div>
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Quantidade
                </span>
                <input
                  className={inputClass}
                  type="number"
                  min={0}
                  placeholder="0"
                  value={novoMat.quantidade}
                  onChange={(e) => setNovoMat({ ...novoMat, quantidade: e.target.value })}
                  required
                />
              </div>
            </div>

            <button
              disabled={salvandoAdd}
              className="w-full rounded-lg bg-brand py-2.5 text-xs font-extrabold text-slate-950 disabled:opacity-40"
            >
              {salvandoAdd ? 'Salvando...' : 'Cadastrar Material'}
            </button>
          </form>
        </div>
      )}

      {modalEdit && (
        <div
          onClick={() => setModalEdit(false)}
          className="animate-backdrop-in fixed inset-0 z-40 grid place-items-center bg-black/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-in w-full max-w-lg rounded-xl border border-border bg-surface p-5 text-text shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
              <h3 className="text-sm font-extrabold">Editar Materiais</h3>
              <button type="button" onClick={() => setModalEdit(false)} className="text-muted hover:text-text">
                <X className="h-4 w-4" />
              </button>
            </div>

            {!desbloqueado ? (
              <form onSubmit={verificarSenhaEdit} className="space-y-3">
                <input
                  className={inputClass}
                  type="password"
                  placeholder="Digite a senha para editar"
                  value={senhaEdit}
                  onChange={(e) => setSenhaEdit(e.target.value)}
                  autoFocus
                />
                {erroSenha && <p className="text-xs font-bold text-bad">{erroSenha}</p>}
                <button className="w-full rounded-lg bg-brand py-2.5 text-xs font-extrabold text-slate-950">
                  Desbloquear
                </button>
              </form>
            ) : editando ? (
              <form onSubmit={salvarEdicao} className="space-y-3">
                <div className="relative">
                  <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Código do Item
                  </span>
                  <input
                    className={`${inputClass} font-mono`}
                    placeholder="Ex.: S10100001P001"
                    value={editando.codigo}
                    onFocus={() => setMostrarCodEditForm(true)}
                    onBlur={() => setTimeout(() => setMostrarCodEditForm(false), 150)}
                    onChange={(e) => {
                      setEditando({ ...editando, codigo: e.target.value.toUpperCase() })
                      setMostrarCodEditForm(true)
                    }}
                    required
                  />
                  {mostrarCodEditForm && materiaisCodDropdownEdit.length > 0 && (
                    <ul className="animate-dropdown-in absolute left-0 right-0 z-20 mt-1 max-h-40 overflow-y-auto rounded-lg border border-border bg-surface shadow-xl">
                      {materiaisCodDropdownEdit.map((m) => (
                        <li key={m.codigo}>
                          <button
                            type="button"
                            onMouseDown={() => iniciarEdicao(m)}
                            className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs hover:bg-subtle"
                          >
                            <span className="shrink-0 font-mono text-[11px] font-bold text-brand">{m.codigo}</span>
                            <span className="truncate text-muted">{m.descricao}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Descrição
                  </span>
                  <input
                    className={inputClass}
                    placeholder="Descrição"
                    value={editando.descricao}
                    onChange={(e) => setEditando({ ...editando, descricao: e.target.value })}
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Família (4 dígitos)
                    </span>
                    <input
                      className={`${inputClass} font-mono`}
                      placeholder="Família (4 dígitos)"
                      maxLength={4}
                      value={editando.familia}
                      onChange={(e) => setEditando({ ...editando, familia: e.target.value.replace(/\D/g, '') })}
                      required
                    />
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Quantidade
                    </span>
                    <input
                      className={inputClass}
                      type="number"
                      min={0}
                      placeholder="Quantidade"
                      value={editando.quantidade}
                      onChange={(e) => setEditando({ ...editando, quantidade: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditando(null)}
                    className="rounded-lg border border-border py-2 text-xs font-bold text-muted hover:text-text"
                  >
                    Voltar
                  </button>
                  <button
                    disabled={salvandoEdit}
                    className="rounded-lg bg-brand py-2 text-xs font-extrabold text-slate-950 disabled:opacity-40"
                  >
                    {salvandoEdit ? 'Salvando...' : 'Salvar Alterações'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
                  <input
                    className={`${inputClass} pl-8 text-xs`}
                    placeholder="Clique ou digite código, descrição ou família..."
                    value={buscaEdit}
                    onFocus={() => setMostrarListaBuscaEdit(true)}
                    onBlur={() => setTimeout(() => setMostrarListaBuscaEdit(false), 150)}
                    onChange={(e) => {
                      setBuscaEdit(e.target.value)
                      setMostrarListaBuscaEdit(true)
                    }}
                  />
                  {mostrarListaBuscaEdit && materiaisFiltradosEdit.length > 0 && (
                    <ul className="animate-dropdown-in absolute left-0 right-0 z-20 mt-1 max-h-40 overflow-y-auto rounded-lg border border-border bg-surface shadow-xl">
                      {materiaisFiltradosEdit.map((m) => (
                        <li key={m.codigo}>
                          <button
                            type="button"
                            onMouseDown={() => iniciarEdicao(m)}
                            className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs hover:bg-subtle"
                          >
                            <span className="shrink-0 font-mono text-[11px] font-bold text-brand">{m.codigo}</span>
                            <span className="truncate text-text">{m.descricao}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {carregandoMats ? (
                    <p className="py-6 text-center text-xs text-muted">Carregando materiais...</p>
                  ) : materiaisFiltradosEdit.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted">Nenhum material encontrado.</p>
                  ) : (
                    materiaisFiltradosEdit.map((m) => (
                      <div
                        key={m.codigo}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-text">{m.descricao}</div>
                          <div className="text-[11px] text-muted">
                            <span className="font-mono text-brand">{m.codigo}</span> · Fam: {m.familia} · Qtd:{' '}
                            {m.quantidade}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => iniciarEdicao(m)}
                          className="shrink-0 rounded-md border border-border p-1.5 text-muted hover:border-brand hover:text-brand"
                          title="Editar"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function TelaLogin({ aoEntrar }) {
  const [usuario, setUsuario] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  const entrar = async (e) => {
    e.preventDefault()
    setErro('')
    setCarregando(true)
    try {
      const r = await api('/api/auth/login', enviar('POST', { usuario, senha, escopo: 'almoxarifado' }))
      if (!ehAlmoxarifado(r.usuario)) {
        throw new Error('Acesso permitido apenas para usuários do setor Almoxarifado.')
      }
      localStorage.setItem('token', r.token)
      aoEntrar(r.usuario)
    } catch (err) {
      setErro(err.message)
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="grid place-items-center py-10 text-text">
      <form
        onSubmit={entrar}
        className="animate-modal-in w-full max-w-sm space-y-4 rounded-xl border border-border bg-surface p-6 shadow-xl"
      >
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-slate-950 shadow-sm shadow-brand/30">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold">Acesso do Almoxarifado</h1>
            <p className="text-xs text-muted">Restrito a usuários do setor Almoxarifado</p>
          </div>
        </div>
        <input
          className={inputClass}
          placeholder="Usuário"
          autoComplete="username"
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
        />
        <input
          className={inputClass}
          type="password"
          placeholder="Senha"
          autoComplete="current-password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
        />
        {erro && <p className="animate-dropdown-in text-xs font-bold text-bad">{erro}</p>}
        <button
          disabled={carregando || !usuario || !senha}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand py-2.5 text-xs font-extrabold text-slate-950 transition-all duration-150 hover:brightness-105 active:scale-[0.98] disabled:opacity-40"
        >
          {carregando && <Loader2 className="h-4 w-4 animate-spin" />}
          {carregando ? 'Entrando...' : 'Entrar no Almoxarifado'}
        </button>
      </form>
    </div>
  )
}

const MENU = [
  ['home', Home, 'Início', 'Visão geral da operação'],
  ['nova', FilePlus2, 'Nova Solicitação', 'Requisitar itens ao almoxarifado'],
  ['lista', ClipboardList, 'Solicitações', 'Histórico e acompanhamento'],
  ['almox', Package, 'Almoxarifado', 'Atendimento e catálogo de materiais'],
]

export default function App() {
  const [usuario, setUsuario] = useState(null)
  const [tab, setTab] = useState('home')
  const [filtroInicialLista, setFiltroInicialLista] = useState('')
  const [lista, setLista] = useState([])
  const [diaAtual, setDiaAtual] = useState(() => chaveDiaLocal())
  const [aviso, setAviso] = useState(null)
  const [tema, setTema] = useState(() => localStorage.getItem('tema') || 'dark')

  const [sidebarAberta, setSidebarAberta] = useState(false)
  const [configAberto, setConfigAberto] = useState(false)
  const [opcaoConfig, setOpcaoConfig] = useState(null) // 'usuario' | 'senha'
  const [adminSenha, setAdminSenha] = useState('')
  const [adminDesbloqueado, setAdminDesbloqueado] = useState(false)
  const [erroAdmin, setErroAdmin] = useState('')
  const [novoUser, setNovoUser] = useState({
    nome: '',
    usuario: '',
    senha: '',
    setor: 'Produção',
  })
  const [criandoUser, setCriandoUser] = useState(false)

  const [alterarSenha, setAlterarSenha] = useState({
    usuario: '',
    senhaAtual: '',
    novaSenha: '',
    confirmar: '',
  })
  const [salvandoSenha, setSalvandoSenha] = useState(false)

  useEffect(() => {
    document.documentElement.dataset.theme = tema
    localStorage.setItem('tema', tema)
  }, [tema])

  const flash = (texto, ok = true) => {
    setAviso({ texto, ok })
    setTimeout(() => setAviso(null), 3500)
  }

  const sair = () => {
    localStorage.removeItem('token')
    setUsuario(null)
  }

  const carregar = async () => {
    try {
      const dados = await api('/api/solicitacoes')
      setLista(Array.isArray(dados) ? dados : [])
    } catch {
      // mantém estado atual em caso de indisponibilidade temporária
    }
  }

  useEffect(() => {
    carregar()
    if (localStorage.getItem('token')) {
      api('/api/auth/me')
        .then((r) => {
          if (ehAlmoxarifado(r.usuario)) {
            setUsuario(r.usuario)
          } else {
            localStorage.removeItem('token')
          }
        })
        .catch(() => localStorage.removeItem('token'))
    }
  }, [])

  useEffect(() => {
    let timerMeiaNoite
    let timerRetry

    const verificarViradaDia = () => {
      const hoje = chaveDiaLocal()
      if (hoje !== diaAtual) {
        setDiaAtual(hoje)
        setLista((prev) => prev.filter((s) => chaveDiaLocal(s.data_criacao) === hoje))
        carregar()
        return true
      }
      return false
    }

    const agendarMeiaNoite = () => {
      const agora = new Date()
      const proximaMeiaNoite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1, 0, 0, 0, 200)
      const ms = Math.max(200, proximaMeiaNoite.getTime() - agora.getTime())
      timerMeiaNoite = setTimeout(() => {
        if (!verificarViradaDia()) {
          timerRetry = setTimeout(verificarViradaDia, 500)
        }
      }, ms)
    }

    agendarMeiaNoite()
    const intervalo = setInterval(verificarViradaDia, 30000)
    const aoVoltar = () => {
      if (document.visibilityState !== 'hidden') {
        verificarViradaDia()
      }
    }
    window.addEventListener('focus', aoVoltar)
    document.addEventListener('visibilitychange', aoVoltar)

    return () => {
      clearTimeout(timerMeiaNoite)
      clearTimeout(timerRetry)
      clearInterval(intervalo)
      window.removeEventListener('focus', aoVoltar)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  }, [diaAtual])

  const listaDoDia = useMemo(
    () => lista.filter((s) => chaveDiaLocal(s.data_criacao) === diaAtual),
    [lista, diaAtual]
  )

  const irPara = (destino, statusLista = '') => {
    if (destino === 'lista') {
      setFiltroInicialLista(statusLista)
    }
    setTab(destino)
  }

  const salvarSolicitacao = async (payload) => {
    const r = await api('/api/solicitacoes', enviar('POST', payload))
    flash(`Solicitação ${r.ordem_producao || r.numero_solicitacao} enviada ao almoxarifado.`)
    setDiaAtual(chaveDiaLocal())
    await carregar()
    irPara('lista', '')
  }

  const mudarStatus = async (id, status) => {
    try {
      await api(`/api/solicitacoes/${id}/status`, enviar('PATCH', { status }))
      flash(`Status alterado para ${status}.`)
      await carregar()
    } catch (e) {
      flash(e.message, false)
    }
  }

  const pendentes = listaDoDia.filter((s) => s.status === 'Pendente').length
  const menuAtual = MENU.find((m) => m[0] === tab) || MENU[0]

  const fecharSidebar = () => {
    setSidebarAberta(false)
    setOpcaoConfig(null)
    setErroAdmin('')
  }

  useEffect(() => {
    if (!sidebarAberta) return
    const onKey = (e) => {
      if (e.key === 'Escape') fecharSidebar()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sidebarAberta])

  const verificarAdminSenha = (e) => {
    e.preventDefault()
    if (adminSenha === '132330') {
      setAdminDesbloqueado(true)
      setErroAdmin('')
    } else {
      setErroAdmin('Senha incorreta.')
    }
  }

  const criarUsuario = async (e) => {
    e.preventDefault()
    setCriandoUser(true)
    try {
      const payload = {
        adminSenha,
        nome: novoUser.nome,
        usuario: novoUser.usuario,
        senha: novoUser.senha,
        setor: novoUser.setor,
      }
      const r = await api('/api/usuarios', enviar('POST', payload))
      flash(`Usuário ${r.nome} (${r.setor}) criado com sucesso.`)
      setNovoUser({ nome: '', usuario: '', senha: '', setor: 'Produção' })
      setOpcaoConfig(null)
    } catch (err) {
      flash(err.message, false)
    } finally {
      setCriandoUser(false)
    }
  }

  const salvarNovaSenha = async (e) => {
    e.preventDefault()
    if (alterarSenha.novaSenha !== alterarSenha.confirmar) {
      return flash('A confirmação da nova senha não confere.', false)
    }
    setSalvandoSenha(true)
    try {
      await api(
        '/api/usuarios/senha',
        enviar('PATCH', {
          usuario: alterarSenha.usuario,
          senhaAtual: alterarSenha.senhaAtual,
          novaSenha: alterarSenha.novaSenha,
        })
      )
      flash('Senha atualizada com sucesso.')
      setAlterarSenha({ usuario: usuario?.usuario || '', senhaAtual: '', novaSenha: '', confirmar: '' })
      setOpcaoConfig(null)
    } catch (err) {
      flash(err.message, false)
    } finally {
      setSalvandoSenha(false)
    }
  }

  return (
    <div className="flex min-h-screen bg-bg text-text">
      {/* Sidebar esquerda (desktop) */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-border bg-surface p-4 md:flex">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-1">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-slate-950">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold leading-tight">Portal de Materiais</h1>
              <p className="text-[11px] text-muted">Produção ⇄ Almoxarifado</p>
            </div>
          </div>

          <nav className="space-y-1">
            {MENU.map(([id, Icon, nome]) => {
              const ativo = tab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => irPara(id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-bold transition-all duration-150 active:scale-[0.98] ${
                    ativo
                      ? 'bg-brand text-slate-950 shadow-sm shadow-brand/25'
                      : 'text-muted hover:bg-subtle hover:text-text'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {nome}
                  </span>
                  {id === 'almox' && pendentes > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold transition-colors ${
                        ativo ? 'bg-slate-950/20 text-slate-950' : 'bg-bad/15 text-bad'
                      }`}
                    >
                      {pendentes}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>
        </div>

        {usuario && (
          <div className="rounded-xl border border-border bg-bg p-3 text-xs">
            <div className="min-w-0">
              <div className="truncate font-bold text-text">{usuario.nome}</div>
              <div className="text-[11px] text-brand">{usuario.setor}</div>
            </div>
          </div>
        )}
      </aside>

      {/* Conteúdo principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 md:px-6">
            <div className="flex items-center gap-2.5 md:hidden">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-slate-950">
                <Package className="h-4 w-4" />
              </div>
              <span className="text-sm font-extrabold">Portal de Materiais</span>
            </div>

            <div className="hidden md:block">
              <h2 className="text-sm font-extrabold text-text">{menuAtual[2]}</h2>
              <p className="text-[11px] text-muted">{menuAtual[3]}</p>
            </div>

            <div className="flex items-center gap-2.5">
              {pendentes > 0 && (
                <button
                  type="button"
                  title="Ver solicitações pendentes"
                  onClick={() => irPara('lista', 'Pendente')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-bad/25 bg-bad/15 px-2.5 py-0.5 text-[11px] font-bold text-bad transition hover:bg-bad/25 active:scale-95"
                >
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-bad opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-bad" />
                  </span>
                  {pendentes} {pendentes === 1 ? 'pendente' : 'pendentes'}
                </button>
              )}
              {tab !== 'nova' && (
                <button
                  type="button"
                  onClick={() => irPara('nova')}
                  className="hidden items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-extrabold text-slate-950 transition-all duration-150 hover:shadow-md hover:shadow-brand/20 hover:brightness-105 active:scale-[0.97] sm:inline-flex"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nova Solicitação
                </button>
              )}
              <button
                type="button"
                onClick={() => setSidebarAberta(true)}
                aria-label="Menu lateral"
                className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-bg text-muted transition hover:border-brand hover:text-brand active:scale-90"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Navegação horizontal no mobile */}
          <nav className="flex gap-1 overflow-x-auto border-t border-border px-3 py-1.5 md:hidden">
            {MENU.map(([id, Icon, nome]) => (
              <button
                key={id}
                type="button"
                onClick={() => irPara(id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all duration-150 active:scale-95 ${
                  tab === id ? 'bg-brand text-slate-950 shadow-xs' : 'text-muted hover:text-text'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {nome}
              </button>
            ))}
          </nav>
        </header>

        <main key={tab} className="animate-page-enter mx-auto w-full max-w-6xl flex-1 px-4 py-5 md:px-6">
          {tab === 'home' && <Dashboard lista={listaDoDia} ir={irPara} />}
          {tab === 'nova' && <NovaSolicitacao aoSalvar={salvarSolicitacao} />}
          {tab === 'lista' && <Consulta lista={listaDoDia} filtroInicial={filtroInicialLista} />}
          {tab === 'almox' &&
            (ehAlmoxarifado(usuario) ? (
              <Almoxarifado lista={listaDoDia} mudarStatus={mudarStatus} flash={flash} />
            ) : (
              <TelaLogin aoEntrar={setUsuario} />
            ))}
        </main>
      </div>

      {/* Barra lateral direita (3 bolinhas) */}
      {sidebarAberta && (
        <div
          className="animate-backdrop-in fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-xs"
          onClick={fecharSidebar}
        >
          <aside
            className="animate-drawer-in flex h-full w-80 max-w-full flex-col justify-between border-l border-border bg-surface p-5 text-text shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-3 overflow-y-auto pr-0.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted">Menu</span>
                <button
                  type="button"
                  onClick={fecharSidebar}
                  className="rounded-md p-1 text-muted transition hover:bg-subtle hover:text-text active:scale-90"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setConfigAberto(!configAberto)
                  setOpcaoConfig(null)
                }}
                className="flex w-full items-center justify-between rounded-xl border border-border bg-bg px-4 py-4 text-left text-base font-extrabold text-text transition-all duration-150 hover:border-brand hover:text-brand active:scale-[0.98]"
              >
                <span className="flex items-center gap-3">
                  <Settings className="h-5 w-5 text-brand" />
                  Configurações
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-muted transition-transform duration-200 ${configAberto ? 'rotate-180 text-brand' : ''}`}
                />
              </button>

              {configAberto && (
                <div className="animate-dropdown-in space-y-1.5 rounded-xl border border-border bg-bg p-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOpcaoConfig('usuario')
                      setErroAdmin('')
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                      opcaoConfig === 'usuario' ? 'bg-brand text-slate-950' : 'text-text hover:bg-subtle'
                    }`}
                  >
                    <UserPlus className="h-4 w-4" />
                    Adicionar Usuário
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOpcaoConfig('senha')
                      setAlterarSenha((prev) => ({ ...prev, usuario: usuario?.usuario || prev.usuario }))
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                      opcaoConfig === 'senha' ? 'bg-brand text-slate-950' : 'text-text hover:bg-subtle'
                    }`}
                  >
                    <KeyRound className="h-4 w-4" />
                    Mudar Senha
                  </button>

                  <button
                    type="button"
                    onClick={() => setTema(tema === 'dark' ? 'light' : 'dark')}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-bold text-text transition hover:bg-subtle"
                  >
                    <span className="flex items-center gap-2.5">
                      {tema === 'dark' ? <Sun className="h-4 w-4 text-brand" /> : <Moon className="h-4 w-4 text-brand" />}
                      {tema === 'dark' ? 'Tema Claro' : 'Tema Escuro'}
                    </span>
                    <span className="rounded bg-subtle px-1.5 py-0.5 text-[10px] text-muted">
                      {tema === 'dark' ? 'OFF' : 'ON'}
                    </span>
                  </button>
                </div>
              )}

              {opcaoConfig === 'usuario' && (
                <div className="animate-dropdown-in rounded-xl border border-border bg-bg p-3.5">
                  {!adminDesbloqueado ? (
                    <form onSubmit={verificarAdminSenha} className="space-y-2.5">
                      <p className="text-xs font-bold text-text">Senha de administrador</p>
                      <input
                        className={inputClass}
                        type="password"
                        placeholder="Digite a senha"
                        value={adminSenha}
                        onChange={(e) => setAdminSenha(e.target.value)}
                        autoFocus
                      />
                      {erroAdmin && <p className="text-xs font-bold text-bad">{erroAdmin}</p>}
                      <button className="w-full rounded-lg bg-brand py-2 text-xs font-extrabold text-slate-950">
                        Desbloquear
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={criarUsuario} className="space-y-2.5">
                      <p className="text-xs font-bold text-brand">Novo Usuário</p>
                      <input
                        className={inputClass}
                        placeholder="Nome"
                        value={novoUser.nome}
                        onChange={(e) => setNovoUser({ ...novoUser, nome: e.target.value })}
                        required
                      />
                      <input
                        className={inputClass}
                        placeholder="Usuário"
                        value={novoUser.usuario}
                        onChange={(e) => setNovoUser({ ...novoUser, usuario: e.target.value })}
                        required
                      />
                      <input
                        className={inputClass}
                        type="password"
                        placeholder="Senha"
                        value={novoUser.senha}
                        onChange={(e) => setNovoUser({ ...novoUser, senha: e.target.value })}
                        required
                      />
                      <select
                        className={inputClass}
                        value={novoUser.setor}
                        onChange={(e) => setNovoUser({ ...novoUser, setor: e.target.value })}
                      >
                        <option value="Produção">Produção</option>
                        <option value="Almoxarifado">Almoxarifado</option>
                        <option value="Bobinamento">Bobinamento</option>
                        <option value="Expedição">Expedição</option>
                      </select>

                      <button
                        disabled={criandoUser}
                        className="w-full rounded-lg bg-brand py-2 text-xs font-extrabold text-slate-950 disabled:opacity-40"
                      >
                        {criandoUser ? 'Criando...' : 'Criar Usuário'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {opcaoConfig === 'senha' && (
                <form onSubmit={salvarNovaSenha} className="animate-dropdown-in space-y-2.5 rounded-xl border border-border bg-bg p-3.5">
                  <p className="text-xs font-bold text-brand">Alterar Senha</p>
                  <input
                    className={inputClass}
                    placeholder="Usuário"
                    value={alterarSenha.usuario}
                    onChange={(e) => setAlterarSenha({ ...alterarSenha, usuario: e.target.value })}
                    required
                  />
                  <input
                    className={inputClass}
                    type="password"
                    placeholder="Senha atual"
                    value={alterarSenha.senhaAtual}
                    onChange={(e) => setAlterarSenha({ ...alterarSenha, senhaAtual: e.target.value })}
                    required
                  />
                  <input
                    className={inputClass}
                    type="password"
                    placeholder="Nova senha"
                    value={alterarSenha.novaSenha}
                    onChange={(e) => setAlterarSenha({ ...alterarSenha, novaSenha: e.target.value })}
                    required
                  />
                  <input
                    className={inputClass}
                    type="password"
                    placeholder="Confirmar nova senha"
                    value={alterarSenha.confirmar}
                    onChange={(e) => setAlterarSenha({ ...alterarSenha, confirmar: e.target.value })}
                    required
                  />
                  <button
                    disabled={salvandoSenha}
                    className="w-full rounded-lg bg-brand py-2 text-xs font-extrabold text-slate-950 disabled:opacity-40"
                  >
                    {salvandoSenha ? 'Salvando...' : 'Salvar Nova Senha'}
                  </button>
                </form>
              )}

              <button
                type="button"
                disabled={!usuario}
                onClick={() => {
                  sair()
                  fecharSidebar()
                  flash('Sessão encerrada.')
                }}
                className="flex w-full items-center gap-3 rounded-xl border border-border bg-bg px-4 py-4 text-left text-base font-extrabold text-text transition hover:border-bad hover:text-bad disabled:opacity-40 disabled:hover:border-border disabled:hover:text-text"
              >
                <LogOut className="h-5 w-5 text-bad" />
                Logout
              </button>
            </div>

            <div className="flex items-center justify-center gap-1.5 border-t border-border pt-3 text-[9px] text-muted">
              <span>developed by btw</span>
              <a
                href="https://github.com/Piubtw"
                target="_blank"
                rel="noopener noreferrer"
                title="GitHub"
                className="text-muted transition hover:text-brand"
              >
                <svg className="h-3 w-3 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
                </svg>
              </a>
            </div>
          </aside>
        </div>
      )}

      {aviso && (
        <div
          className={`animate-toast-in fixed inset-x-4 bottom-6 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs font-bold shadow-2xl ${
            aviso.ok ? 'bg-ok text-slate-950' : 'bg-bad text-white'
          }`}
        >
          <span className="flex items-center gap-2">
            {aviso.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
            {aviso.texto}
          </span>
          <button
            type="button"
            onClick={() => setAviso(null)}
            aria-label="Fechar aviso"
            className="rounded p-0.5 opacity-75 transition hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
