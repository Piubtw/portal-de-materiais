import 'dotenv/config'
import express from 'express'
import pg from 'pg'
import path from 'path'
import crypto from 'crypto'
import { fileURLToPath } from 'url'

const { Pool } = pg
const __dirname = path.dirname(fileURLToPath(import.meta.url))

const SECRET = process.env.AUTH_SECRET || ''
if (SECRET.length < 32 || SECRET === 'dev-secret-troque-em-producao') {
  console.error('Erro fatal: defina AUTH_SECRET no .env com pelo menos 32 caracteres aleatórios.')
  process.exit(1)
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', 1)

// ---------- Segurança HTTP & Proteção contra abuso ----------
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  )
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
  next()
})

app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  res.setHeader('Pragma', 'no-cache')
  next()
})

app.use(express.json({ limit: '100kb' }))
app.use((err, _req, res, next) => {
  if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
    return res.status(400).json({ erro: 'Requisição JSON inválida ou acima do limite permitido.' })
  }
  next(err)
})

const criarRateLimiter = ({ windowMs, max, prefixo }) => {
  const tentativas = new Map()
  const timer = setInterval(() => {
    const agora = Date.now()
    for (const [k, v] of tentativas) {
      if (v.resetAt <= agora) tentativas.delete(k)
    }
  }, windowMs)
  timer.unref()

  const obterEntrada = (ip) => {
    const chave = `${prefixo}:${ip || 'unknown'}`
    const agora = Date.now()
    let entry = tentativas.get(chave)
    if (!entry || entry.resetAt <= agora) {
      entry = { count: 0, resetAt: agora + windowMs }
      tentativas.set(chave, entry)
    }
    return entry
  }

  const middleware = (req, res, next) => {
    const entry = obterEntrada(req.ip)
    entry.count += 1
    if (entry.count > max) {
      const retrySec = Math.max(1, Math.ceil((entry.resetAt - Date.now()) / 1000))
      res.setHeader('Retry-After', String(retrySec))
      return res.status(429).json({ erro: 'Muitas tentativas. Aguarde alguns instantes e tente novamente.' })
    }
    next()
  }

  return { middleware, obterEntrada }
}

const limiterGeral = criarRateLimiter({ windowMs: 60 * 1000, max: 180, prefixo: 'api' })
const limiterAuth = criarRateLimiter({ windowMs: 15 * 60 * 1000, max: 15, prefixo: 'auth' })
const limiterFalhasSol = criarRateLimiter({ windowMs: 15 * 60 * 1000, max: 12, prefixo: 'sol_fail' })

app.use('/api', limiterGeral.middleware)

// ---------- Helpers ----------
const normalizarTexto = (v) =>
  String(v ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const SETORES_MAP = {
  producao: 'Produção',
  almoxarifado: 'Almoxarifado',
  bobinamento: 'Bobinamento',
  expedicao: 'Expedição',
}

const canonizarSetor = (v) => SETORES_MAP[normalizarTexto(v)] || null
const esAlmoxarifado = (setor) => normalizarTexto(setor) === 'almoxarifado'

// ---------- Criptografia de senhas (scrypt) e JWT (HS256) ----------
const b64url = (v) => Buffer.from(v).toString('base64url')
const assinarJwt = (dados) => crypto.createHmac('sha256', SECRET).update(dados).digest('base64url')

const criarJwt = (payload, ttlSec) => {
  const agora = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const corpo = b64url(
    JSON.stringify({
      ...payload,
      iat: agora,
      exp: agora + ttlSec,
      jti: crypto.randomBytes(12).toString('hex'),
    })
  )
  const mensagem = `${header}.${corpo}`
  return `${mensagem}.${assinarJwt(mensagem)}`
}

const lerJwt = (token = '', scopeEsperado) => {
  const partes = String(token).split('.')
  if (partes.length !== 3) return null
  const [headerB64, corpoB64, sigB64] = partes
  if (!headerB64 || !corpoB64 || !sigB64) return null

  const esperado = assinarJwt(`${headerB64}.${corpoB64}`)
  const sigBuf = Buffer.from(sigB64)
  const espBuf = Buffer.from(esperado)
  if (sigBuf.length !== espBuf.length || !crypto.timingSafeEqual(sigBuf, espBuf)) return null

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'))
    if (header.alg !== 'HS256' || header.typ !== 'JWT') return null
    const dados = JSON.parse(Buffer.from(corpoB64, 'base64url').toString('utf8'))
    if (!Number.isInteger(dados.sub) || dados.sub <= 0) return null
    if (typeof dados.exp !== 'number' || dados.exp <= Math.floor(Date.now() / 1000)) return null
    if (scopeEsperado && dados.scope !== scopeEsperado) return null
    return dados
  } catch {
    return null
  }
}

const criarToken = (u) =>
  criarJwt({ sub: u.id, usuario: u.usuario, setor: u.setor, scope: 'session' }, 12 * 3600)

const criarEditToken = (u) =>
  criarJwt({ sub: u.id, scope: 'materiais:edit' }, 15 * 60)

const gerarHash = (senha) => {
  const salt = crypto.randomBytes(16).toString('hex')
  return `${salt}:${crypto.scryptSync(senha, salt, 64).toString('hex')}`
}

const conferirSenha = (senha, hash) => {
  if (typeof senha !== 'string' || senha.length === 0 || senha.length > 128) return false
  const [salt, chave] = String(hash ?? '').split(':')
  if (!salt || !chave || !/^[0-9a-f]+$/i.test(chave)) return false
  const chaveBuf = Buffer.from(chave, 'hex')
  if (chaveBuf.length !== 64) return false
  const calc = crypto.scryptSync(senha, salt, 64)
  return crypto.timingSafeEqual(calc, chaveBuf)
}

const compararTextoSeguro = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest()
  const hb = crypto.createHash('sha256').update(String(b)).digest()
  return crypto.timingSafeEqual(ha, hb)
}

const verificarSenhaEnv = (senhaInformada, hashEnvVar, plainEnvVar) => {
  const senha = String(senhaInformada ?? '')
  if (!senha || senha.length > 128) return false
  const hashEnv = process.env[hashEnvVar]
  if (hashEnv) return conferirSenha(senha, hashEnv)
  const plainEnv = process.env[plainEnvVar]
  if (plainEnv) return compararTextoSeguro(senha, plainEnv)
  return null
}

const exigeLogin = (setoresPermitidos) => async (req, res, next) => {
  const auth = req.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  const dados = lerJwt(token, 'session')
  if (!dados) return res.status(401).json({ erro: 'Sessão inválida ou expirada.' })
  try {
    const { rows } = await pool.query(
      'SELECT id, nome, usuario, setor FROM usuarios WHERE id = $1 AND ativo',
      [dados.sub]
    )
    if (!rows[0]) return res.status(401).json({ erro: 'Usuário inativo.' })
    if (
      setoresPermitidos &&
      !setoresPermitidos.some((s) => normalizarTexto(s) === normalizarTexto(rows[0].setor))
    ) {
      return res.status(403).json({ erro: 'Seu setor não tem permissão para esta ação.' })
    }
    req.usuario = rows[0]
    next()
  } catch {
    res.status(500).json({ erro: 'Erro ao validar sessão.' })
  }
}

const exigeEditToken = (req, res, next) => {
  const editToken = String(req.headers['x-edit-token'] || '').trim()
  const dados = lerJwt(editToken, 'materiais:edit')
  if (!dados || dados.sub !== req.usuario?.id) {
    return res.status(403).json({ erro: 'Desbloqueie a edição de materiais com a senha válida.' })
  }
  next()
}

// ---------- Autenticação ----------
app.post('/api/auth/login', limiterAuth.middleware, async (req, res) => {
  const { usuario, login, senha, escopo } = req.body || {}
  const usuarioNorm = String(usuario ?? login ?? '').trim().toLowerCase()
  if (!usuarioNorm || usuarioNorm.length > 60 || typeof senha !== 'string' || !senha) {
    return res.status(400).json({ erro: 'Informe usuário e senha válidos.' })
  }
  try {
    const { rows } = await pool.query(
      'SELECT id, nome, usuario, senha, setor FROM usuarios WHERE LOWER(usuario) = $1 AND ativo',
      [usuarioNorm]
    )
    const u = rows[0]
    if (!u || !conferirSenha(senha, u.senha)) {
      return res.status(401).json({ erro: 'Usuário ou senha incorretos.' })
    }
    if (escopo === 'almoxarifado' && !esAlmoxarifado(u.setor)) {
      return res.status(403).json({ erro: 'Acesso permitido apenas para usuários do setor Almoxarifado.' })
    }
    res.json({
      token: criarToken(u),
      usuario: { id: u.id, nome: u.nome, usuario: u.usuario, setor: u.setor },
    })
  } catch {
    res.status(500).json({ erro: 'Erro ao autenticar.' })
  }
})

app.get('/api/auth/me', exigeLogin(), (req, res) => res.json({ usuario: req.usuario }))

app.post('/api/admin/verificar', limiterAuth.middleware, (req, res) => {
  const ok = verificarSenhaEnv(req.body?.adminSenha, 'ADMIN_SENHA_HASH', 'ADMIN_SENHA')
  if (ok === null) {
    return res.status(503).json({ erro: 'Senha de administrador não configurada no servidor.' })
  }
  if (!ok) {
    return res.status(403).json({ erro: 'Senha de administrador incorreta.' })
  }
  res.json({ ok: true })
})

// ---------- Solicitações ----------
app.get('/api/solicitacoes', async (_req, res) => {
  try {
    // Exibe apenas solicitações criadas a partir da meia-noite do dia atual; registros anteriores permanecem no banco.
    const { rows: solicitacoes } = await pool.query(
      `SELECT id, numero_solicitacao, solicitante, setor, ordem_producao, data_criacao, status
       FROM solicitacoes
       WHERE data_criacao >= date_trunc('day', LOCALTIMESTAMP)
       ORDER BY id DESC`
    )
    if (solicitacoes.length === 0) {
      return res.json([])
    }
    const ids = solicitacoes.map((s) => s.id)
    const { rows: itens } = await pool.query(
      `SELECT id, solicitacao_id, codigo_material, descricao_material, quantidade
       FROM itens
       WHERE solicitacao_id = ANY($1::int[])
       ORDER BY id ASC`,
      [ids]
    )
    res.json(
      solicitacoes.map((s) => ({
        ...s,
        itens: itens.filter((i) => i.solicitacao_id === s.id),
      }))
    )
  } catch {
    res.status(500).json({ erro: 'Erro ao listar solicitações.' })
  }
})

app.post('/api/solicitacoes', async (req, res) => {
  const failEntry = limiterFalhasSol.obterEntrada(req.ip)
  if (failEntry.count >= 12) {
    return res.status(429).json({ erro: 'Muitas tentativas inválidas. Aguarde alguns minutos.' })
  }

  const { solicitante, senhaSolicitante, setor, ordem_producao, itens } = req.body || {}
  const t = (v) => String(v ?? '').trim()
  const sol = t(solicitante)
  const op = t(ordem_producao).toUpperCase()
  const setorStr = t(setor)

  if (!sol || sol.length > 120 || typeof senhaSolicitante !== 'string' || !senhaSolicitante || !setorStr || !op || op.length > 60) {
    return res.status(400).json({ erro: 'Preencha solicitante, senha, setor e OP corretamente.' })
  }
  if (!Array.isArray(itens) || itens.length === 0 || itens.length > 100) {
    return res.status(400).json({ erro: 'Adicione entre 1 e 100 materiais à solicitação.' })
  }
  if (
    itens.some((i) => {
      const cod = t(i?.codigo_material)
      const desc = t(i?.descricao_material)
      const qtd = Number(i?.quantidade)
      return !cod || cod.length > 60 || !desc || desc.length > 200 || !Number.isInteger(qtd) || qtd <= 0 || qtd > 100000
    })
  ) {
    return res.status(400).json({ erro: 'Há material com código, descrição ou quantidade inválidos.' })
  }

  const client = await pool.connect()
  try {
    const { rows: usuariosAtivos } = await client.query(
      'SELECT id, nome, usuario, senha, setor FROM usuarios WHERE ativo'
    )
    const alvo = normalizarTexto(sol)
    const candidatos = usuariosAtivos.filter(
      (u) => normalizarTexto(u.nome) === alvo || normalizarTexto(u.usuario) === alvo
    )
    if (candidatos.length === 0) {
      failEntry.count += 1
      return res.status(401).json({ erro: 'Solicitante não encontrado na tabela de usuários.' })
    }
    const comSenhaValida = candidatos.filter((u) => conferirSenha(senhaSolicitante, u.senha))
    if (comSenhaValida.length === 0) {
      failEntry.count += 1
      return res.status(401).json({ erro: 'Senha incorreta para o solicitante informado.' })
    }
    const setorAlvo = normalizarTexto(setorStr)
    const usuarioValido = comSenhaValida.find((u) => normalizarTexto(u.setor) === setorAlvo)
    if (!usuarioValido) {
      return res.status(403).json({ erro: 'O setor informado não corresponde ao setor cadastrado para este usuário.' })
    }

    await client.query('BEGIN')
    const { rows: inserted } = await client.query(
      `INSERT INTO solicitacoes (numero_solicitacao, solicitante, setor, ordem_producao)
       VALUES ($1, $2, $3, $4) RETURNING id, numero_solicitacao, ordem_producao`,
      [op, usuarioValido.nome, canonizarSetor(usuarioValido.setor) || setorStr, op]
    )
    const solicitacaoId = inserted[0].id

    for (const item of itens) {
      await client.query(
        `INSERT INTO itens (solicitacao_id, codigo_material, descricao_material, quantidade)
         VALUES ($1, $2, $3, $4)`,
        [
          solicitacaoId,
          t(item.codigo_material).toUpperCase(),
          t(item.descricao_material),
          Number(item.quantidade),
        ]
      )
    }

    await client.query('COMMIT')
    res.status(201).json({
      id: solicitacaoId,
      numero_solicitacao: inserted[0].numero_solicitacao,
      ordem_producao: inserted[0].ordem_producao,
    })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('Erro ao salvar solicitação:', err)
    res.status(500).json({ erro: 'Erro ao salvar solicitação.' })
  } finally {
    client.release()
  }
})

const PERMITIDO = {
  'Em Atendimento': ['Pendente'],
  Entregue: ['Pendente', 'Em Atendimento'],
}

app.patch('/api/solicitacoes/:id/status', exigeLogin(['Almoxarifado']), async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ erro: 'ID de solicitação inválido.' })
  }
  const { status } = req.body || {}
  if (!Object.hasOwn(PERMITIDO, status)) {
    return res.status(400).json({ erro: 'Status inválido.' })
  }
  try {
    const { rows } = await pool.query('SELECT status FROM solicitacoes WHERE id = $1', [id])
    if (rows.length === 0) {
      return res.status(404).json({ erro: 'Solicitação não encontrada.' })
    }
    const atual = rows[0].status
    if (!PERMITIDO[status]?.includes(atual)) {
      return res.status(400).json({ erro: `Não é possível mudar de "${atual}" para "${status}".` })
    }
    await pool.query('UPDATE solicitacoes SET status = $1 WHERE id = $2', [status, id])
    res.json({ ok: true })
  } catch {
    res.status(500).json({ erro: 'Erro ao atualizar status.' })
  }
})

// ---------- Materiais ----------
app.get('/api/materiais', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT codigo, descricao, familia, quantidade FROM materiais ORDER BY descricao ASC'
    )
    res.json(rows)
  } catch {
    res.status(500).json({ erro: 'Erro ao buscar materiais.' })
  }
})

app.post(
  '/api/materiais/verificar-edicao',
  limiterAuth.middleware,
  exigeLogin(['Almoxarifado']),
  (req, res) => {
    const ok = verificarSenhaEnv(req.body?.senha, 'MATERIAIS_EDIT_SENHA_HASH', 'MATERIAIS_EDIT_SENHA')
    if (ok === null) {
      return res.status(503).json({ erro: 'Senha de edição de materiais não configurada no servidor.' })
    }
    if (!ok) {
      return res.status(403).json({ erro: 'Senha incorreta.' })
    }
    res.json({ editToken: criarEditToken(req.usuario) })
  }
)

app.post('/api/materiais', exigeLogin(['Almoxarifado']), async (req, res) => {
  const codigo = String(req.body?.codigo || '').trim().toUpperCase()
  const descricao = String(req.body?.descricao || '').trim()
  const familia = String(req.body?.familia || '').trim()
  const quantidade = Number(req.body?.quantidade)

  if (!/^[A-Z][0-9]{8}[A-Z][0-9]{3}$/.test(codigo)) {
    return res.status(400).json({ erro: 'Código deve seguir o padrão: 1 letra + 8 números + 1 letra + 3 números.' })
  }
  if (!descricao || descricao.length > 500) {
    return res.status(400).json({ erro: 'Descrição é obrigatória (máximo 500 caracteres).' })
  }
  if (!/^[0-9]{4}$/.test(familia)) {
    return res.status(400).json({ erro: 'Família deve conter exatamente 4 dígitos numéricos.' })
  }
  if (!Number.isInteger(quantidade) || quantidade < 0 || quantidade > 1000000) {
    return res.status(400).json({ erro: 'Quantidade deve ser um número inteiro entre 0 e 1.000.000.' })
  }

  try {
    const { rows } = await pool.query(
      'INSERT INTO materiais (codigo, descricao, familia, quantidade) VALUES ($1, $2, $3, $4) RETURNING codigo, descricao, familia, quantidade',
      [codigo, descricao, familia, quantidade]
    )
    res.status(201).json(rows[0])
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Já existe um material com esse código.' })
    }
    res.status(500).json({ erro: 'Erro ao cadastrar material.' })
  }
})

app.put('/api/materiais/:codigo', exigeLogin(['Almoxarifado']), exigeEditToken, async (req, res) => {
  const codigoOriginal = String(req.params.codigo || '').trim().toUpperCase()
  const codigoNovo = String(req.body?.codigo || codigoOriginal).trim().toUpperCase()
  const descricao = String(req.body?.descricao || '').trim()
  const familia = String(req.body?.familia || '').trim()
  const quantidade = Number(req.body?.quantidade)

  if (!/^[A-Z][0-9]{8}[A-Z][0-9]{3}$/.test(codigoOriginal) || !/^[A-Z][0-9]{8}[A-Z][0-9]{3}$/.test(codigoNovo)) {
    return res.status(400).json({ erro: 'Código deve seguir o padrão: 1 letra + 8 números + 1 letra + 3 números.' })
  }
  if (!descricao || descricao.length > 500) {
    return res.status(400).json({ erro: 'Descrição é obrigatória (máximo 500 caracteres).' })
  }
  if (!/^[0-9]{4}$/.test(familia)) {
    return res.status(400).json({ erro: 'Família deve conter exatamente 4 dígitos numéricos.' })
  }
  if (!Number.isInteger(quantidade) || quantidade < 0 || quantidade > 1000000) {
    return res.status(400).json({ erro: 'Quantidade deve ser um número inteiro entre 0 e 1.000.000.' })
  }

  try {
    const { rows } = await pool.query(
      'UPDATE materiais SET codigo = $1, descricao = $2, familia = $3, quantidade = $4, atualizado_em = CURRENT_TIMESTAMP WHERE codigo = $5 RETURNING codigo, descricao, familia, quantidade',
      [codigoNovo, descricao, familia, quantidade, codigoOriginal]
    )
    if (rows.length === 0) {
      return res.status(404).json({ erro: 'Material não encontrado.' })
    }
    res.json(rows[0])
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Já existe um material com esse código.' })
    }
    res.status(500).json({ erro: 'Erro ao atualizar material.' })
  }
})

// ---------- Usuários ----------
app.post('/api/usuarios', limiterAuth.middleware, async (req, res) => {
  const { adminSenha, nome, usuario, login, senha, setor } = req.body || {}
  const adminOk = verificarSenhaEnv(adminSenha, 'ADMIN_SENHA_HASH', 'ADMIN_SENHA')
  if (adminOk === null) {
    return res.status(503).json({ erro: 'Senha de administrador não configurada no servidor.' })
  }
  if (!adminOk) {
    return res.status(403).json({ erro: 'Senha de administrador incorreta.' })
  }

  const nomeTrim = String(nome ?? '').trim()
  const usuarioNorm = String(usuario ?? login ?? '').trim().toLowerCase()
  const senhaStr = typeof senha === 'string' ? senha : ''
  const setorCanonico = canonizarSetor(setor)

  if (!nomeTrim || nomeTrim.length > 120 || !/^[a-z0-9._-]{2,60}$/.test(usuarioNorm) || !setorCanonico) {
    return res.status(400).json({ erro: 'Preencha nome, usuário válido (2-60 caracteres) e setor válido.' })
  }
  if (senhaStr.length < 6 || senhaStr.length > 128) {
    return res.status(400).json({ erro: 'A senha deve ter entre 6 e 128 caracteres.' })
  }

  try {
    const hash = gerarHash(senhaStr)
    const { rows } = await pool.query(
      'INSERT INTO usuarios (nome, usuario, senha, setor) VALUES ($1, $2, $3, $4) RETURNING id, nome, usuario, setor',
      [nomeTrim, usuarioNorm, hash, setorCanonico]
    )
    res.status(201).json(rows[0])
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Já existe um usuário cadastrado com esse usuário.' })
    }
    res.status(500).json({ erro: 'Erro ao criar usuário.' })
  }
})

app.patch('/api/usuarios/senha', limiterAuth.middleware, async (req, res) => {
  const usuarioNorm = String(req.body?.usuario ?? req.body?.login ?? '').trim().toLowerCase()
  const senhaAtual = typeof req.body?.senhaAtual === 'string' ? req.body.senhaAtual : ''
  const novaSenha = typeof req.body?.novaSenha === 'string' ? req.body.novaSenha : ''

  if (!usuarioNorm || !senhaAtual || !novaSenha) {
    return res.status(400).json({ erro: 'Informe usuário, senha atual e nova senha.' })
  }
  if (novaSenha.length < 6 || novaSenha.length > 128) {
    return res.status(400).json({ erro: 'A nova senha deve ter entre 6 e 128 caracteres.' })
  }
  if (novaSenha === senhaAtual) {
    return res.status(400).json({ erro: 'A nova senha deve ser diferente da senha atual.' })
  }
  try {
    const { rows } = await pool.query(
      'SELECT id, senha FROM usuarios WHERE LOWER(usuario) = $1 AND ativo',
      [usuarioNorm]
    )
    const u = rows[0]
    if (!u || !conferirSenha(senhaAtual, u.senha)) {
      return res.status(401).json({ erro: 'Usuário ou senha atual incorretos.' })
    }
    const novoHash = gerarHash(novaSenha)
    await pool.query('UPDATE usuarios SET senha = $1 WHERE id = $2', [novoHash, u.id])
    res.json({ ok: true })
  } catch {
    res.status(500).json({ erro: 'Erro ao atualizar senha.' })
  }
})

app.use('/api', (_req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }))

const dist = path.join(__dirname, '..', 'dist')
app.use(express.static(dist))
app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')))

const PORT = process.env.PORT || 3001
app.listen(PORT, () => console.log(`Portal de Materiais rodando na porta ${PORT}`))
