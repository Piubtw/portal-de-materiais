// Uso: node server/criar-usuario.js "Nome" usuario senha setor
import 'dotenv/config'
import pg from 'pg'
import crypto from 'crypto'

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

const [nome, usuario, senha, setor] = process.argv.slice(2)
const setorCanonico = SETORES_MAP[normalizarTexto(setor)]
if (!nome || !usuario || !senha || !setorCanonico) {
  console.error('Uso: node server/criar-usuario.js "Nome" usuario senha "Produção|Almoxarifado|Bobinamento|Expedição"')
  process.exit(1)
}
const salt = crypto.randomBytes(16).toString('hex')
const hash = `${salt}:${crypto.scryptSync(senha, salt, 64).toString('hex')}`
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
await pool.query(
  'INSERT INTO usuarios (nome, usuario, senha, setor) VALUES ($1,$2,$3,$4)',
  [nome.trim(), usuario.trim().toLowerCase(), hash, setorCanonico]
)
console.log(`Usuário ${usuario.trim().toLowerCase()} (${setorCanonico}) criado.`)
await pool.end()
