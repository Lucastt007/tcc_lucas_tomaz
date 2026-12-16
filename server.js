require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const axios = require('axios');
const jwt = require('jsonwebtoken');
const pool = require('./db');

if (!process.env.JWT_SECRET) {
    console.error('Defina JWT_SECRET no arquivo .env (ex.: JWT_SECRET=um_texto_longo_e_secreto)');
    process.exit(1);
}

const app = express();
app.use(express.json());
app.use(cors());

// ===== LOGIN =====
app.post('/login', async (req, res) => {
    const { email, senha, tipo_usuario } = req.body;
    if (!email || !senha)
        return res.status(400).json({ erro: 'E-mail e senha são obrigatórios.' });
    try {
        const [rows] = await pool.execute(
            'SELECT id, nome, senha, tipo_usuario FROM usuarios WHERE LOWER(email) = ?',
            [String(email).trim().toLowerCase()]
        );
        const u = rows[0];
        const ok = u && await bcrypt.compare(senha, u.senha);
        if (!ok || (tipo_usuario && u.tipo_usuario !== tipo_usuario))
            return res.status(401).json({ erro: 'E-mail, senha ou tipo de usuário inválido.' });

        const token = jwt.sign({ id: u.id, tipo: u.tipo_usuario },
            process.env.JWT_SECRET, { expiresIn: '2h' });
        res.json({
            mensagem: 'Login realizado com sucesso!',
            token,
            usuario: { id: u.id, nome: u.nome, tipo_usuario: u.tipo_usuario }
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ erro: 'Erro interno no login.' });
    }
});

// ===== USUÁRIOS =====
app.post('/usuarios', async (req, res) => {
    const { nome, email, senha, tipo_usuario } = req.body;

    if (!nome || !email || !senha) {
        return res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios.' });
    }
    if (String(senha).length < 6) {
        return res.status(400).json({ erro: 'A senha deve ter pelo menos 6 caracteres.' });
    }
    const perfil = tipo_usuario || 'cliente';
    if (!['cliente', 'cooperativa'].includes(perfil)) {
        return res.status(400).json({ erro: 'Tipo de usuário inválido.' });
    }

    try {
        const senhaHash = await bcrypt.hash(senha, 12);
        const query = 'INSERT INTO usuarios (nome, email, senha, tipo_usuario) VALUES (?, ?, ?, ?)';
        const [resultado] = await pool.execute(query, [
            String(nome).trim(), String(email).trim().toLowerCase(), senhaHash, perfil
        ]);

        res.status(201).json({
            mensagem: 'Usuário cadastrado com sucesso!',
            id_usuario: resultado.insertId
        });

    } catch (erro) {
        if (erro.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ erro: 'Já existe uma conta com esse e-mail.' });
        }
        console.error('Erro ao cadastrar usuário:', erro);
        res.status(500).json({ erro: 'Erro ao cadastrar o usuário no banco.' });
    }
});

// ===== PONTOS DE COLETA =====
const txt = v => (v === undefined || v === null || String(v).trim() === '') ? null : String(v).trim();
const bool = v => (v === true || v === 1 || v === '1' || v === 'true' || v === 'on') ? 1 : 0;
const cepFmt = v => { const d = String(v || '').replace(/\D/g, ''); return d.length === 8 ? d.slice(0, 5) + '-' + d.slice(5) : null; };
const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

async function geocodificar(endereco, cidade, cep) {
    const buscas = [`${endereco}, ${cidade}, Brasil`];
    if (cep) buscas.push(`${cep}, ${cidade}, Brasil`);
    for (const q of buscas) {
        const r = await axios.get('https://nominatim.openstreetmap.org/search', {
            params: { q, format: 'json', limit: 1, countrycodes: 'br' },
            headers: { 'User-Agent': 'TCC-Eletronico-App' }
        });
        if (r.data.length) return { lat: r.data[0].lat, lon: r.data[0].lon };
    }
    return null;
}

function validar(b, cep) {
    if (txt(b.email) && !emailOk(txt(b.email))) return 'E-mail inválido.';
    if (txt(b.cep) && !cep) return 'CEP inválido. Use 8 dígitos.';
    return null;
}

app.get('/pontos', async (req, res) => {
    try {
        const [linhas] = await pool.execute("SELECT * FROM pontos_descarte WHERE status = 'Ativo'");
        res.json(linhas);
    } catch (e) {
        console.error(e);
        res.status(500).json({ erro: 'Erro ao buscar pontos de coleta.' });
    }
});

app.post('/pontos', async (req, res) => {
    const b = req.body;
    const nome = txt(b.nome_cooperativa), endereco = txt(b.endereco), cidade = txt(b.cidade);
    if (!b.usuario_id || !nome || !endereco || !cidade)
        return res.status(400).json({ erro: 'Informe o nome do ponto, o endereço completo e o município.' });
    const cep = txt(b.cep) ? cepFmt(b.cep) : null;
    const erro = validar(b, cep);
    if (erro) return res.status(400).json({ erro });
    try {
        const geo = await geocodificar(endereco, cidade, cep);
        if (!geo) return res.status(404).json({ erro: 'Endereço não localizado no mapa. Verifique os dados.' });
        const [r] = await pool.execute(
            `INSERT INTO pontos_descarte
             (usuario_id, nome_cooperativa, cnpj, responsavel, telefone, whatsapp, email, horario_funcionamento,
              itens_aceitos, aceita_pilhas_baterias, aceita_eletrodomesticos, endereco, cidade, cep, latitude, longitude)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [b.usuario_id, nome, txt(b.cnpj), txt(b.responsavel), txt(b.telefone), txt(b.whatsapp), txt(b.email),
             txt(b.horario_funcionamento), txt(b.itens_aceitos) ?? 'Celulares, Computadores, Eletrônicos em geral',
             bool(b.aceita_pilhas_baterias), bool(b.aceita_eletrodomesticos), endereco, cidade, cep, geo.lat, geo.lon]
        );
        res.status(201).json({ mensagem: 'Ponto cadastrado com sucesso!', id_ponto: r.insertId });
    } catch (e) {
        console.error(e);
        res.status(500).json({ erro: 'Erro interno ao cadastrar o ponto.' });
    }
});

app.put('/pontos/:id', async (req, res) => {
    const b = req.body;
    const cep = txt(b.cep) ? cepFmt(b.cep) : null;
    const erro = validar(b, cep);
    if (erro) return res.status(400).json({ erro });
    for (const k of ['nome_cooperativa', 'endereco', 'cidade'])
        if (k in b && !txt(b[k])) return res.status(400).json({ erro: 'Nome, endereço e município não podem ficar vazios.' });
    try {
        const [atual] = await pool.execute('SELECT endereco, cidade, cep FROM pontos_descarte WHERE id = ?', [req.params.id]);
        if (!atual.length) return res.status(404).json({ erro: 'Ponto de coleta não encontrado.' });

        const sets = [], vals = [];
        for (const k of ['nome_cooperativa', 'cnpj', 'responsavel', 'telefone', 'whatsapp', 'email',
                         'horario_funcionamento', 'itens_aceitos', 'endereco', 'cidade', 'status'])
            if (k in b) { sets.push(`${k} = ?`); vals.push(txt(b[k])); }
        if ('cep' in b) { sets.push('cep = ?'); vals.push(cep); }
        for (const k of ['aceita_pilhas_baterias', 'aceita_eletrodomesticos'])
            if (k in b) { sets.push(`${k} = ?`); vals.push(bool(b[k])); }

        const novoEnd = txt(b.endereco) ?? atual[0].endereco, novaCid = txt(b.cidade) ?? atual[0].cidade;
        if (novoEnd !== atual[0].endereco || novaCid !== atual[0].cidade || ('cep' in b && cep !== atual[0].cep)) {
            const geo = await geocodificar(novoEnd, novaCid, 'cep' in b ? cep : atual[0].cep);
            if (!geo) return res.status(404).json({ erro: 'Endereço não localizado no mapa. Verifique os dados.' });
            sets.push('latitude = ?', 'longitude = ?');
            vals.push(geo.lat, geo.lon);
        }
        if (!sets.length) return res.status(400).json({ erro: 'Nenhum campo para atualizar.' });

        await pool.execute(`UPDATE pontos_descarte SET ${sets.join(', ')} WHERE id = ?`, [...vals, req.params.id]);
        res.json({ mensagem: 'Ponto de coleta atualizado com sucesso!' });
    } catch (e) {
        console.error(e);
        res.status(500).json({ erro: 'Erro interno ao atualizar os dados.' });
    }
});

app.delete('/pontos/:id', async (req, res) => {
    try {
        const [r] = await pool.execute('DELETE FROM pontos_descarte WHERE id = ?', [req.params.id]);
        if (r.affectedRows === 0) return res.status(404).json({ erro: 'Ponto de coleta não encontrado.' });
        res.json({ mensagem: 'Ponto de coleta deletado com sucesso!' });
    } catch (e) {
        console.error(e);
        res.status(500).json({ erro: 'Erro interno ao processar a exclusão.' });
    }
});
// ===== FIM PONTOS DE COLETA =====

const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor Funcionando na porta ${PORT}`);
});



