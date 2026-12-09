CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  usuario VARCHAR(60) NOT NULL UNIQUE,
  senha VARCHAR(200) NOT NULL,
  setor VARCHAR(80) NOT NULL CHECK (LOWER(setor) IN ('produção', 'producao', 'almoxarifado', 'bobinamento', 'expedição', 'expedicao')),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS usuarios_usuario_lower_idx ON usuarios (LOWER(usuario));

CREATE TABLE IF NOT EXISTS solicitacoes (
  id SERIAL PRIMARY KEY,
  numero_solicitacao VARCHAR(60) NOT NULL,
  solicitante VARCHAR(120) NOT NULL,
  setor VARCHAR(80) NOT NULL,
  ordem_producao VARCHAR(60) NOT NULL,
  data_criacao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status VARCHAR(30) NOT NULL DEFAULT 'Pendente'
    CHECK (status IN ('Pendente', 'Em Atendimento', 'Entregue'))
);

CREATE INDEX IF NOT EXISTS solicitacoes_data_criacao_idx ON solicitacoes (data_criacao);

CREATE TABLE IF NOT EXISTS itens (
  id SERIAL PRIMARY KEY,
  solicitacao_id INTEGER NOT NULL REFERENCES solicitacoes(id) ON DELETE CASCADE,
  codigo_material VARCHAR(60) NOT NULL,
  descricao_material VARCHAR(200) NOT NULL,
  quantidade INTEGER NOT NULL CHECK (quantidade > 0)
);
CREATE TABLE IF NOT EXISTS materiais (
    codigo VARCHAR(13) PRIMARY KEY,
    descricao TEXT NOT NULL,
    familia CHAR(4) NOT NULL,
    quantidade INTEGER NOT NULL DEFAULT 0,
    criado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    -- Garante: 1 letra maiúscula, 8 números, 1 letra maiúscula, 3 números
    CONSTRAINT chk_codigo_padrao CHECK (codigo ~ '^[A-Z][0-9]{8}[A-Z][0-9]{3}$'),
    
    -- Garante: exatamente 4 dígitos numéricos
    CONSTRAINT chk_familia_padrao CHECK (familia ~ '^[0-9]{4}$'),
    
    -- Impede descrição vazia ou só com espaços
    CONSTRAINT chk_descricao_nao_vazia CHECK (LENGTH(TRIM(descricao)) > 0),
    
    -- Impede saldo negativo no almoxarifado
    CONSTRAINT chk_quantidade_positiva CHECK (quantidade >= 0)
);