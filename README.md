# Portal de Materiais

Aplicativo web mobile-first para reposição de materiais entre **Produção** e **Almoxarifado**.

## 1. Rodar apenas o Frontend (agora)
```bash
npm install
npm run dev:front
```
Sem o banco conectado, o app entra automaticamente em **Modo Demo** com dados de teste.

## 2. Configurar PostgreSQL e Backend (às 20h)
1. Crie o banco `portal_materiais` no PostgreSQL e execute `server/schema.sql`.
2. Copie `.env.example` para `.env` e ajuste `DATABASE_URL`.
3. Rode Frontend + Backend juntos:
```bash
npm run dev
```
