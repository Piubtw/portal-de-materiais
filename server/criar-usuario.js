// Uso: node server/criar-usuario.js "Nome" login senha producao|almoxarifado [setor]
import 'dotenv/config'
import pg from 'pg'
import crypto from 'crypto'

const [nome, login, senha, perfil, setor] = process.argv.slice(2)
if (!nome || !login || !senha || !['producao', 'almoxarifado'].includes(perfil)) {
  console.error('Uso: node server/criar-usuario.js "Nome" login senha producao|almoxarifado [setor]')
  process.exit(1)
}
const salt = crypto.randomBytes(16).toString('hex')
const hash = `${salt}:${crypto.scryptSync(senha, salt, 64).toString('hex')}`
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
await pool.query(
  'INSERT INTO usuarios (nome, login, senha_hash, perfil, setor) VALUES ($1,$2,$3,$4,$5)',
  [nome, login.toLowerCase(), hash, perfil, setor || null]
)
console.log(`Usuário ${login} (${perfil}) criado.`)
await pool.end()
