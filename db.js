
require('dotenv').config();


const mysql = require('mysql2/promise');


const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 20, 
    queueLimit: 0
});

console.log(" Configuração do banco de dados inicializada!");


module.exports = pool;
