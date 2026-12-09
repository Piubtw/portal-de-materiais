// Uso: node server/gerar-hash.js "sua-senha"
import crypto from 'crypto'

const senha = process.argv[2]
if (!senha) {
  console.error('Uso: node server/gerar-hash.js "sua-senha"')
  process.exit(1)
}
const salt = crypto.randomBytes(16).toString('hex')
const hash = `${salt}:${crypto.scryptSync(senha, salt, 64).toString('hex')}`
console.log(hash)
