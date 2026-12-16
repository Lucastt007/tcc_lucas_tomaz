// Cadastro inicial de pontos de descarte de e-lixo na Paraíba.
// Antes: rode o migrar.js. Depois (com o MySQL ligado):  node seed.js
// Rodar de novo não duplica: atualiza os pontos abaixo.
//
// Fontes (consultadas em 11/12/2026):
// - Emlur (sede e Centro-Dia): Jornal da Paraíba, 27/09/2025; página da Prefeitura de João Pessoa (CEPs)
// - Recicla JP / Secitec: Prefeitura de João Pessoa e matérias de 29-30/09/2026 (endereço, telefones,
//   horário e locais dos PEVs); Paraíba Total, 15/09/2025 (itens aceitos)
// - Ilha Tech (PEV da Semear): ilhatech.com e Paraíba Business
//
// Confira os dados por telefone/site antes da versão final do TCC.

require('dotenv').config();
const axios = require('axios');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const pool = require('./db');

const pontos = [
  {
    nome: 'Emlur - Sede (descarte de lixo eletrônico)',
    endereco: 'Av. Minas Gerais, 177 - Estados', cidade: 'João Pessoa', cep: '58030-090',
    telefone: '(83) 3213-4237', responsavel: 'Emlur - Autarquia Especial Municipal de Limpeza Urbana',
    itens: 'Equipamentos eletrônicos em desuso', pilhas: null, eletro: null, // não informado: conferir
    buscas: ['Avenida Minas Gerais, 177, Estados, João Pessoa, Paraíba, Brasil', 'Avenida Minas Gerais, Estados, João Pessoa, Paraíba, Brasil']
  },
  {
    nome: 'Emlur - Centro-Dia (em frente ao Parque Arruda Câmara)',
    endereco: 'Av. Gouveia Nóbrega, s/n - Róger (Bica)', cidade: 'João Pessoa', cep: '58020-100',
    telefone: '(83) 3213-4237', responsavel: 'Emlur - Autarquia Especial Municipal de Limpeza Urbana',
    itens: 'Equipamentos eletrônicos em desuso', pilhas: null, eletro: null, // não informado: conferir
    buscas: ['Rua Gouveia Nóbrega, Róger, João Pessoa, Paraíba, Brasil', 'Parque Zoobotânico Arruda Câmara, João Pessoa, Paraíba, Brasil']
  },
  {
    nome: 'Recicla JP - Secitec (sede)',
    endereco: 'Rua Estevão Gerson Carneiro da Cunha, 955 - Água Fria', cidade: 'João Pessoa',
    telefone: '(83) 98159-1410', whatsapp: '(83) 98160-0326',
    responsavel: 'Secretaria de Ciência e Tecnologia (Secitec) - Projeto Recicla JP',
    horario: 'Segunda a sexta, das 8h às 14h',
    itens: 'Computadores, Tablets, Monitores, Celulares, Televisores, Pilhas e baterias, Cabos e outros eletrônicos',
    pilhas: 1, eletro: null,
    buscas: ['Rua Estevão Gerson Carneiro da Cunha, 955, Água Fria, João Pessoa, Paraíba, Brasil', 'Rua Estevão Gerson Carneiro da Cunha, Água Fria, João Pessoa, Paraíba, Brasil']
  },
  {
    nome: 'Recicla JP - Parque Parahyba (coletor)',
    endereco: 'Parque Parahyba - Bessa', cidade: 'João Pessoa',
    telefone: '(83) 98159-1410', whatsapp: '(83) 98160-0326',
    responsavel: 'Secretaria de Ciência e Tecnologia (Secitec) - Projeto Recicla JP',
    itens: 'Resíduos eletrônicos (coletor do Recicla JP)', pilhas: null, eletro: null, // não informado; localização exata do coletor a confirmar
    buscas: ['Parque Parahyba, Bessa, João Pessoa, Paraíba, Brasil']
  },
  {
    nome: 'UFPB - PEV do Recicla JP',
    endereco: 'Campus I - Cidade Universitária, Castelo Branco', cidade: 'João Pessoa',
    telefone: '(83) 98159-1410', whatsapp: '(83) 98160-0326',
    responsavel: 'Secretaria de Ciência e Tecnologia (Secitec) - Projeto Recicla JP',
    itens: 'Resíduos eletrônicos (coletor do Recicla JP)', pilhas: null, eletro: null, // não informado; local do coletor no campus a confirmar
    buscas: ['Universidade Federal da Paraíba, Castelo Branco, João Pessoa, Paraíba, Brasil', 'UFPB Campus I, João Pessoa, Paraíba, Brasil']
  },
  {
    nome: 'IFPB - PEV do Recicla JP',
    endereco: 'Campus João Pessoa', cidade: 'João Pessoa',
    telefone: '(83) 98159-1410', whatsapp: '(83) 98160-0326',
    responsavel: 'Secretaria de Ciência e Tecnologia (Secitec) - Projeto Recicla JP',
    itens: 'Resíduos eletrônicos (coletor do Recicla JP)', pilhas: null, eletro: null, // não informado; local do coletor no campus a confirmar
    buscas: ['Instituto Federal da Paraíba, Campus João Pessoa, Paraíba, Brasil', 'IFPB, João Pessoa, Paraíba, Brasil']
  },
  {
    nome: 'Ilha Tech - Ponto de Entrega Voluntária (Semear)',
    endereco: 'Rua Sandoval de Oliveira, 22 - Torre', cidade: 'João Pessoa',
    responsavel: 'Associação Ilha Tech, em parceria com a Semear Sustentabilidade',
    itens: 'Celulares e acessórios, Cabos e carregadores, Computadores e informática de pequeno porte',
    pilhas: 1, eletro: 0,
    buscas: ['Rua Sandoval de Oliveira, 22, Torre, João Pessoa, Paraíba, Brasil', 'Rua Sandoval de Oliveira, Torre, João Pessoa, Paraíba, Brasil']
  }
];

const espera = ms => new Promise(r => setTimeout(r, ms));

async function geocodificar(buscas) {
  for (const q of buscas) {
    const r = await axios.get('https://nominatim.openstreetmap.org/search', {
      params: { q, format: 'json', limit: 1, countrycodes: 'br' },
      headers: { 'User-Agent': 'TCC-Eletronico-App' }
    });
    await espera(1100); // limite de 1 requisição por segundo do Nominatim
    if (r.data.length) return { lat: r.data[0].lat, lon: r.data[0].lon };
  }
  return null;
}

async function main() {
  const email = 'pontos-publicos@ecoconecta.local';
  const [u] = await pool.execute('SELECT id FROM usuarios WHERE email = ?', [email]);
  let usuarioId;
  if (u.length) {
    usuarioId = u[0].id;
  } else {
    const hash = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 12);
    const [r] = await pool.execute(
      'INSERT INTO usuarios (nome, email, senha, tipo_usuario) VALUES (?, ?, ?, ?)',
      ['Pontos Públicos (cadastro inicial)', email, hash, 'cooperativa']
    );
    usuarioId = r.insertId;
  }

  let criados = 0, atualizados = 0, falhas = 0;
  for (const p of pontos) {
    try {
      const dados = [
        p.responsavel ?? null, p.telefone ?? null, p.whatsapp ?? null, p.horario ?? null,
        p.itens, p.pilhas ?? null, p.eletro ?? null, p.cep ?? null
      ];
      const [ex] = await pool.execute(
        'SELECT id FROM pontos_descarte WHERE nome_cooperativa = ? AND endereco = ?', [p.nome, p.endereco]);
      if (ex.length) {
        await pool.execute(
          `UPDATE pontos_descarte SET responsavel = ?, telefone = ?, whatsapp = ?, horario_funcionamento = ?,
           itens_aceitos = ?, aceita_pilhas_baterias = ?, aceita_eletrodomesticos = ?, cep = ? WHERE id = ?`,
          [...dados, ex[0].id]);
        atualizados++;
        console.log('Atualizado:', p.nome);
        continue;
      }
      const geo = await geocodificar(p.buscas);
      if (!geo) { falhas++; console.log('Endereço não localizado no mapa:', p.nome); continue; }
      await pool.execute(
        `INSERT INTO pontos_descarte
         (usuario_id, nome_cooperativa, responsavel, telefone, whatsapp, horario_funcionamento, itens_aceitos,
          aceita_pilhas_baterias, aceita_eletrodomesticos, cep, endereco, cidade, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [usuarioId, p.nome, ...dados, p.endereco, p.cidade, geo.lat, geo.lon]);
      criados++;
      console.log('Cadastrado:', p.nome, `(${geo.lat}, ${geo.lon})`);
    } catch (e) {
      falhas++;
      console.log('ERRO em', p.nome, '-', e.message);
    }
  }
  console.log(`Resumo: ${criados} cadastrado(s), ${atualizados} atualizado(s), ${falhas} com problema.`);
}

main()
  .catch(e => { console.error('ERRO:', e.message); process.exitCode = 1; })
  .finally(() => pool.end());