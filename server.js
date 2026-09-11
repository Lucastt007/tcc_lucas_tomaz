require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt'); 
const axios = require('axios');   
const pool = require('./db'); 

const app = express();
app.use(express.json());
app.use(cors());

app.post('/usuarios', async (req, res) => {
    const { nome, email, senha, tipo_usuario } = req.body;

    if (!nome || !email || !senha) {
        return res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios.' });
    }

    try {
        const senhaHash = await bcrypt.hash(senha, 12);
        const perfil = tipo_usuario || 'cliente';

        const query = 'INSERT INTO usuarios (nome, email, senha, tipo_usuario) VALUES (?, ?, ?, ?)';
        const [resultado] = await pool.execute(query, [nome, email, senhaHash, perfil]);

        res.status(201).json({
            mensagem: 'Usuário cadastrado com sucesso!',
            id_usuario: resultado.insertId
        });

    } catch (erro) {
        console.error('Erro ao cadastrar usuário:', erro);
        res.status(500).json({ erro: 'Erro ao cadastrar o usuário no banco.' });
    }
});


app.post('/pontos', async (req, res) => {
    const { 
        usuario_id, nome_cooperativa, cnpj, responsavel, telefone, 
        horario_funcionamento, itens_aceitos, endereco, cidade 
    } = req.body;

    if (!usuario_id || !nome_cooperativa || !endereco || !cidade) {
        return res.status(400).json({ erro: 'Faltam dados obrigatórios para cadastrar o ponto.' });
    }

    try {
        const buscaEndereco = `${endereco}, ${cidade}`;
        const respostaMapa = await axios.get('https://nominatim.openstreetmap.org/search', {
            params: { q: buscaEndereco, format: 'json', limit: 1 },
            headers: { 'User-Agent': 'TCC-Eletronico-App' }
        });

        if (respostaMapa.data.length === 0) {
            return res.status(404).json({ erro: 'Endereço não localizado no mapa. Verifique os dados.' });
        }

        const lat = respostaMapa.data[0].lat;
        const lon = respostaMapa.data[0].lon;

        const query = `
            INSERT INTO pontos_descarte 
            (usuario_id, nome_cooperativa, cnpj, responsavel, telefone, horario_funcionamento, itens_aceitos, endereco, cidade, latitude, longitude)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        const valores = [usuario_id, nome_cooperativa, cnpj, responsavel, telefone, horario_funcionamento, itens_aceitos, endereco, cidade, lat, lon];
        const [resultado] = await pool.execute(query, valores);

        res.status(201).json({
            mensagem: 'Ponto de coleta cadastrado com geolocalização automática!',
            id_ponto: resultado.insertId,
            coordenadas_salvas: { latitude: lat, longitude: lon }
        });

    } catch (erro) {
        console.error('Erro ao cadastrar ponto:', erro);
        res.status(500).json({ erro: 'Erro interno ao processar o cadastro do ponto.' });
    }
});

app.get('/pontos', async (req, res) => {
    try {
        const [linhas] = await pool.execute("SELECT * FROM pontos_descarte WHERE status = 'Ativo'");
        res.json(linhas);
    } catch (erro) {
        res.status(500).json({ erro: 'Erro ao buscar pontos de coleta.' });
    }
});

app.get('/usuarios', async (req, res) => {
    try {
        // Seleciona os campos ignorando a senha por segurança
        const query = 'SELECT id, nome, email, tipo_usuario, criado_em FROM usuarios';
        const [usuarios] = await pool.execute(query);
        
        res.json(usuarios);
    } catch (erro) {
        console.error('Erro ao buscar usuários:', erro);
        res.status(500).json({ erro: 'Erro interno ao buscar usuários.' });
    }
});


app.delete('/pontos/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const query = 'DELETE FROM pontos_descarte WHERE id = ?';
        const [resultado] = await pool.execute(query, [id]);

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ erro: 'Ponto de coleta não encontrado.' });
        }

        res.json({ mensagem: 'Ponto de coleta deletado com sucesso!' });

    } catch (erro) {
        console.error('Erro ao deletar ponto:', erro);
        res.status(500).json({ erro: 'Erro interno ao processar a exclusão.' });
    }


});

app.delete('/usuarios/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const query = 'DELETE FROM usuarios WHERE id = ?';
        const [resultado] = await pool.execute(query, [id]);

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ erro: 'Usuário não encontrado.' });
        }

        res.json({ mensagem: 'Usuário e seus pontos vinculados foram deletados com sucesso!' });

    } catch (erro) {
        console.error('Erro ao deletar usuário:', erro);
        res.status(500).json({ erro: 'Erro interno ao processar a exclusão do usuário.' });
    }
});

app.put('/pontos/:id', async (req, res) => {
    const { id } = req.params;
    const { nome_cooperativa, cnpj, responsavel, telefone, horario_funcionamento, itens_aceitos, status } = req.body;

    try {
        const query = `
            UPDATE pontos_descarte 
            SET nome_cooperativa = COALESCE(?, nome_cooperativa),
                cnpj = COALESCE(?, cnpj),
                responsavel = COALESCE(?, responsavel),
                telefone = COALESCE(?, telefone),
                horario_funcionamento = COALESCE(?, horario_funcionamento),
                itens_aceitos = COALESCE(?, itens_aceitos),
                status = COALESCE(?, status)
            WHERE id = ?
        `;

        const [resultado] = await pool.execute(query, [
            nome_cooperativa, cnpj, responsavel, telefone, horario_funcionamento, itens_aceitos, status, id
        ]);

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ erro: 'Ponto de coleta não encontrado.' });
        }

        res.json({ mensagem: 'Ponto de coleta atualizado com sucesso!' });

    } catch (erro) {
        console.error('Erro ao atualizar ponto:', erro);
        res.status(500).json({ erro: 'Erro interno ao atualizar os dados.' });
    }
});



const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Servidor Funcionando na porta ${PORT}`);
});



