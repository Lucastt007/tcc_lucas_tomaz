// Rode com:  node migrar.js   (pode rodar mais de uma vez sem problema)
// 1) Adiciona na tabela pontos_descarte as colunas que faltam (WhatsApp, e-mail, CEP,
//    aceita pilhas/baterias, aceita eletrodomésticos).
// 2) Refaz a trigger de auditoria para cobrir todos os campos.
require('dotenv').config();
const pool = require('./db');

const colunas = [
  ['whatsapp', 'ADD COLUMN whatsapp VARCHAR(20) NULL AFTER telefone'],
  ['email', 'ADD COLUMN email VARCHAR(150) NULL AFTER whatsapp'],
  // 1 = aceita, 0 = não aceita, NULL = não informado
  ['aceita_pilhas_baterias', 'ADD COLUMN aceita_pilhas_baterias TINYINT(1) NULL DEFAULT NULL AFTER itens_aceitos'],
  ['aceita_eletrodomesticos', 'ADD COLUMN aceita_eletrodomesticos TINYINT(1) NULL DEFAULT NULL AFTER aceita_pilhas_baterias'],
  ['cep', 'ADD COLUMN cep VARCHAR(9) NULL AFTER cidade']
];

// [campo, precisa de CAST para texto?]
const campos = [
  ['nome_cooperativa'], ['cnpj'], ['responsavel'], ['telefone'], ['whatsapp'], ['email'],
  ['horario_funcionamento'], ['itens_aceitos'], ['aceita_pilhas_baterias', true], ['aceita_eletrodomesticos', true],
  ['endereco'], ['cidade'], ['cep'], ['latitude', true], ['longitude', true], ['status']
];

const ref = (c, cast, lado) => cast ? `CAST(${lado}.${c} AS CHAR)` : `${lado}.${c}`;
const selects = campos.map(([c, cast], i) => i === 0
  ? `SELECT '${c}' AS c, ${ref(c, cast, 'OLD')} AS a, ${ref(c, cast, 'NEW')} AS n`
  : `UNION ALL SELECT '${c}', ${ref(c, cast, 'OLD')}, ${ref(c, cast, 'NEW')}`
).join('\n    ');

const trigger = `CREATE TRIGGER trg_audit_pontos_descarte
AFTER UPDATE ON pontos_descarte
FOR EACH ROW
BEGIN
  INSERT INTO historico_pontos (ponto_id, campo_alterado, valor_antigo, valor_novo)
  SELECT OLD.id, t.c, t.a, t.n FROM (
    ${selects}
  ) AS t
  WHERE NOT (t.a <=> t.n);
END`;

async function main() {
  const [existentes] = await pool.query(
    "SELECT COLUMN_NAME AS nome FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pontos_descarte'");
  const tem = new Set(existentes.map(r => r.nome));

  for (const [nome, sql] of colunas) {
    if (tem.has(nome)) { console.log('Já existe:', nome); continue; }
    await pool.query(`ALTER TABLE pontos_descarte ${sql}`);
    console.log('Coluna criada:', nome);
  }

  // Garante que pilhas/eletrodomésticos aceitem "não informado" (NULL), mesmo se já existiam como NOT NULL
  await pool.query('ALTER TABLE pontos_descarte MODIFY COLUMN aceita_pilhas_baterias TINYINT(1) NULL DEFAULT NULL');
  await pool.query('ALTER TABLE pontos_descarte MODIFY COLUMN aceita_eletrodomesticos TINYINT(1) NULL DEFAULT NULL');
  console.log('Pilhas/eletrodomésticos: 1 = aceita, 0 = não aceita, vazio = não informado.');

  await pool.query('DROP TRIGGER IF EXISTS trg_audit_pontos_descarte');
  await pool.query(trigger);
  console.log('Trigger de auditoria recriada.');
  console.log('Pronto! Agora rode: node seed.js');
}

main()
  .catch(e => { console.error('ERRO:', e.message); process.exitCode = 1; })
  .finally(() => pool.end());