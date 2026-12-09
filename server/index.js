import 'dotenv/config'
import express from 'express'
import pg from 'pg'
import path from 'path'
import crypto from 'crypto'
import { fileURLToPath } from 'url'

const { Pool } = pg
const __dirname = path.dirname(fileURLToPath(import.meta.url))

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

const app = express()
app.use(express.json())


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

// ---------- Autenticação (API própria, sem dependências extras) ----------
const SECRET = process.env.AUTH_SECRET || 'dev-secret-troque-em-producao'
const b64 = (b) => Buffer.from(b).toString('base64url')
const assinar = (dados) => crypto.createHmac('sha256', SECRET).update(dados).digest('base64url')

const criarToken = (u) => {
  const corpo = b64(JSON.stringify({ id: u.id, setor: u.setor, exp: Date.now() + 12 * 3600 * 1000 }))
  return `${corpo}.${assinar(corpo)}`
}

const lerToken = (token = '') => {
  const [corpo, sig] = token.split('.')
  if (!corpo || !sig) return null
  const esperado = assinar(corpo)
  if (sig.length !== esperado.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(esperado))) return null
  const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString())
  return dados.exp > Date.now() ? dados : null
}

const gerarHash = (senha) => {
  const salt = crypto.randomBytes(16).toString('hex')
  return `${salt}:${crypto.scryptSync(senha, salt, 64).toString('hex')}`
}

const conferirSenha = (senha, hash) => {
  const [salt, chave] = String(hash).split(':')
  if (!salt || !chave) return false
  const calc = crypto.scryptSync(senha, salt, 64)
  return crypto.timingSafeEqual(calc, Buffer.from(chave, 'hex'))
}

const exigeLogin = (setoresPermitidos) => async (req, res, next) => {
  const dados = lerToken((req.headers.authorization || '').replace('Bearer ', ''))
  if (!dados) return res.status(401).json({ erro: 'Sessão inválida ou expirada.' })
  try {
    const { rows } = await pool.query(
      'SELECT id, nome, usuario, setor FROM usuarios WHERE id = $1 AND ativo',
      [dados.id]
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

app.post('/api/auth/login', async (req, res) => {
  const { usuario, login, senha, escopo } = req.body || {}
  const usuarioNorm = String(usuario ?? login ?? '').trim().toLowerCase()
  try {
    const { rows } = await pool.query(
      'SELECT id, nome, usuario, senha, setor FROM usuarios WHERE LOWER(usuario) = $1 AND ativo',
      [usuarioNorm]
    )
    const u = rows[0]
    if (!u || !conferirSenha(String(senha ?? ''), u.senha)) {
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

const numeroDe = (n) => `SOL-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`

app.get('/api/solicitacoes', async (_req, res) => {
  try {
    const { rows: solicitacoes } = await pool.query(
      'SELECT * FROM solicitacoes ORDER BY id DESC'
    )
    const { rows: itens } = await pool.query('SELECT * FROM itens ORDER BY id ASC')
    res.json(
      solicitacoes.map((s) => ({
        ...s,
        itens: itens.filter((i) => i.solicitacao_id === s.id),
      }))
    )
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao listar solicitações.' })
  }
})

app.post('/api/solicitacoes', async (req, res) => {
  const { solicitante, senhaSolicitante, setor, ordem_producao, itens } = req.body || {}
  const t = (v) => String(v ?? '').trim()

  if (!t(solicitante) || !String(senhaSolicitante ?? '') || !t(setor) || !t(ordem_producao)) {
    return res.status(400).json({ erro: 'Preencha solicitante, senha, setor e OP.' })
  }
  if (!Array.isArray(itens) || itens.length === 0) {
    return res.status(400).json({ erro: 'Adicione ao menos um material à solicitação.' })
  }
  if (itens.some((i) => !t(i.codigo_material) || !t(i.descricao_material) || !(parseInt(i.quantidade, 10) > 0))) {
    return res.status(400).json({ erro: 'Há material com código, descrição ou quantidade inválidos.' })
  }

  const client = await pool.connect()
  try {
    const { rows: usuariosAtivos } = await client.query(
      'SELECT id, nome, usuario, senha, setor FROM usuarios WHERE ativo'
    )
    const alvo = normalizarTexto(solicitante)
    const candidatos = usuariosAtivos.filter(
      (u) => normalizarTexto(u.nome) === alvo || normalizarTexto(u.usuario) === alvo
    )
    if (candidatos.length === 0) {
      return res.status(401).json({ erro: 'Solicitante não encontrado na tabela de usuários.' })
    }
    const comSenhaValida = candidatos.filter((u) => conferirSenha(String(senhaSolicitante), u.senha))
    if (comSenhaValida.length === 0) {
      return res.status(401).json({ erro: 'Senha incorreta para o solicitante informado.' })
    }
    const setorAlvo = normalizarTexto(setor)
    const usuarioValido = comSenhaValida.find((u) => normalizarTexto(u.setor) === setorAlvo)
    if (!usuarioValido) {
      return res.status(403).json({ erro: 'O setor informado não corresponde ao setor cadastrado para este usuário.' })
    }

    await client.query('BEGIN')
    const { rows } = await client.query("SELECT COALESCE(MAX(id), 0) + 1 AS prox FROM solicitacoes")
    const numero = numeroDe(rows[0].prox)

    const { rows: inserted } = await client.query(
      `INSERT INTO solicitacoes (numero_solicitacao, solicitante, setor, ordem_producao)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [numero, usuarioValido.nome, canonizarSetor(usuarioValido.setor) || t(setor), t(ordem_producao)]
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
          parseInt(item.quantidade, 10),
        ]
      )
    }

    await client.query('COMMIT')
    res.status(201).json({ numero_solicitacao: numero })
  } catch (err) {
    await client.query('ROLLBACK')
    res.status(500).json({ erro: 'Erro ao salvar solicitação.' })
  } finally {
    client.release()
  }
})

const PERMITIDO = {
  'Em Atendimento': ['Pendente'],
  Entregue: ['Pendente', 'Em Atendimento'],
}

app.patch('/api/solicitacoes/:id/status', exigeLogin(['almoxarifado']), async (req, res) => {
  const { status } = req.body || {}
  try {
    const { rows } = await pool.query('SELECT status FROM solicitacoes WHERE id = $1', [req.params.id])
    if (rows.length === 0) {
      return res.status(404).json({ erro: 'Solicitação não encontrada.' })
    }
    const atual = rows[0].status
    if (!PERMITIDO[status]?.includes(atual)) {
      return res.status(400).json({ erro: `Não é possível mudar de "${atual}" para "${status}".` })
    }
    await pool.query('UPDATE solicitacoes SET status = $1 WHERE id = $2', [status, req.params.id])
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao atualizar status.' })
  }
})

app.get('/api/materiais', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT codigo, descricao, familia, quantidade FROM materiais ORDER BY descricao ASC'
    )
    res.json(rows)
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar materiais.' })
  }
})

app.post('/api/materiais', exigeLogin(['almoxarifado']), async (req, res) => {
  const codigo = String(req.body?.codigo || '').trim().toUpperCase()
  const descricao = String(req.body?.descricao || '').trim()
  const familia = String(req.body?.familia || '').trim()
  const quantidade = Number(req.body?.quantidade)

  if (!/^[A-Z][0-9]{8}[A-Z][0-9]{3}$/.test(codigo)) {
    return res.status(400).json({ erro: 'Código deve seguir o padrão: 1 letra + 8 números + 1 letra + 3 números.' })
  }
  if (!descricao) {
    return res.status(400).json({ erro: 'Descrição é obrigatória.' })
  }
  if (!/^[0-9]{4}$/.test(familia)) {
    return res.status(400).json({ erro: 'Família deve conter exatamente 4 dígitos numéricos.' })
  }
  if (!Number.isInteger(quantidade) || quantidade < 0) {
    return res.status(400).json({ erro: 'Quantidade deve ser um número inteiro maior ou igual a 0.' })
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

app.put('/api/materiais/:codigo', exigeLogin(['almoxarifado']), async (req, res) => {
  const codigoOriginal = String(req.params.codigo || '').trim().toUpperCase()
  const codigoNovo = String(req.body?.codigo || codigoOriginal).trim().toUpperCase()
  const descricao = String(req.body?.descricao || '').trim()
  const familia = String(req.body?.familia || '').trim()
  const quantidade = Number(req.body?.quantidade)

  if (!/^[A-Z][0-9]{8}[A-Z][0-9]{3}$/.test(codigoNovo)) {
    return res.status(400).json({ erro: 'Código deve seguir o padrão: 1 letra + 8 números + 1 letra + 3 números.' })
  }
  if (!descricao) {
    return res.status(400).json({ erro: 'Descrição é obrigatória.' })
  }
  if (!/^[0-9]{4}$/.test(familia)) {
    return res.status(400).json({ erro: 'Família deve conter exatamente 4 dígitos numéricos.' })
  }
  if (!Number.isInteger(quantidade) || quantidade < 0) {
    return res.status(400).json({ erro: 'Quantidade deve ser um número inteiro maior ou igual a 0.' })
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

app.post('/api/usuarios', async (req, res) => {
  const { adminSenha, nome, usuario, login, senha, setor } = req.body || {}
  if (adminSenha !== '132330') {
    return res.status(403).json({ erro: 'Senha de administrador incorreta.' })
  }
  const nomeTrim = String(nome ?? '').trim()
  const usuarioNorm = String(usuario ?? login ?? '').trim().toLowerCase()
  const setorCanonico = canonizarSetor(setor)

  if (!nomeTrim || !usuarioNorm || !senha || !setorCanonico) {
    return res.status(400).json({ erro: 'Preencha nome, usuário, senha e setor válido.' })
  }

  try {
    const hash = gerarHash(String(senha))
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

app.patch('/api/usuarios/senha', async (req, res) => {
  const usuarioNorm = String(req.body?.usuario ?? req.body?.login ?? '').trim().toLowerCase()
  const senhaAtual = String(req.body?.senhaAtual ?? '')
  const novaSenha = String(req.body?.novaSenha ?? '')

  if (!usuarioNorm || !senhaAtual || !novaSenha) {
    return res.status(400).json({ erro: 'Informe usuário, senha atual e nova senha.' })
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

const dist = path.join(__dirname, '..', 'dist')
app.use(express.static(dist))
app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')))

const PORT = process.env.PORT || 3001
app.listen(PORT, () => console.log(`Portal de Materiais rodando na porta ${PORT}`))
