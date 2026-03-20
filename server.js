const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');
const db = require('./database.js');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.static('public'));

const rooms = new Map();
const clients = new Map();

function checkWinner(board) {
    const lines = [
        [0,1,2], [3,4,5], [6,7,8],
        [0,3,6], [1,4,7], [2,5,8],
        [0,4,8], [2,4,6]
    ];
    
    for (let line of lines) {
        const [a,b,c] = line;
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return board[a];
        }
    }
    
    if (board.every(cell => cell !== null)) return 'draw';
    return null;
}

wss.on('connection', (ws) => {
    console.log('🟢 Новое подключение');
    const sessionId = uuidv4();
    const player = db.createPlayer(sessionId);
    
    clients.set(ws, { 
        playerId: player.id, 
        sessionId,
        roomId: null,
        role: null 
    });
    
    ws.send(JSON.stringify({ 
        type: 'connected', 
        playerId: player.id, 
        sessionId 
    }));
    
    ws.on('message', (message) => {
        const data = JSON.parse(message);
        const client = clients.get(ws);
        
        switch(data.type) {
            case 'create_room': {
                const roomId = uuidv4().substring(0, 6).toUpperCase();
                console.log(`📁 Создание комнаты ${roomId} игроком ${client.playerId}`);
                
                const game = db.createGame(client.playerId);
                
                rooms.set(roomId, {
                    gameId: game.id,
                    players: { X: ws, O: null },
                    board: Array(9).fill(null),
                    turn: 'X',
                    playerXId: client.playerId,
                    playerOId: null,
                    gameActive: false
                });
                
                client.roomId = roomId;
                client.role = 'X';
                clients.set(ws, client);
                
                ws.send(JSON.stringify({ 
                    type: 'room_created', 
                    roomId,
                    role: 'X',
                    board: Array(9).fill(null)
                }));
                break;
            }
            
            case 'join_room': {
                const room = rooms.get(data.roomId);
                
                if (!room) {
                    ws.send(JSON.stringify({ type: 'error', message: 'Комната не найдена' }));
                    return;
                }
                
                if (room.players.O) {
                    ws.send(JSON.stringify({ type: 'error', message: 'Комната заполнена' }));
                    return;
                }
                
                // Подключаем второго игрока
                db.joinGame(room.gameId, client.playerId);
                
                room.players.O = ws;
                room.playerOId = client.playerId;
                room.gameActive = true;
                
                client.roomId = data.roomId;
                client.role = 'O';
                clients.set(ws, client);
                
                console.log(`✅ Игрок ${client.playerId} подключился к ${data.roomId} как O`);
                
                // Уведомление первому игроку (X)
                if (room.players.X) {
                    room.players.X.send(JSON.stringify({ 
                        type: 'player_joined', 
                        board: room.board,
                        turn: 'X'
                    }));
                }
                
                // Уведомление второму игроку (O)
                ws.send(JSON.stringify({ 
                    type: 'game_started', 
                    role: 'O',
                    board: room.board,
                    turn: 'X'
                }));
                
                break;
            }
            
            case 'make_move': {
                const room = rooms.get(client.roomId);
                
                if (!room) {
                    ws.send(JSON.stringify({ type: 'error', message: 'Игра не найдена' }));
                    return;
                }
                
                if (!room.gameActive || !room.players.O) {
                    ws.send(JSON.stringify({ type: 'error', message: 'Ожидание второго игрока' }));
                    return;
                }
                
                // Проверяем, что ходит правильный игрок
                if (room.turn !== client.role) {
                    ws.send(JSON.stringify({ type: 'error', message: 'Сейчас не ваш ход' }));
                    return;
                }
                
                // Проверяем, что клетка свободна
                if (room.board[data.cellIndex] !== null) {
                    ws.send(JSON.stringify({ type: 'error', message: 'Клетка занята' }));
                    return;
                }
                
                console.log(`🎯 Ход: игрок ${client.role} (${client.playerId}) в клетку ${data.cellIndex}`);
                
                // Делаем ход
                room.board[data.cellIndex] = client.role;
                const moveNumber = room.board.filter(cell => cell !== null).length;
                
                // Сохраняем в БД
                db.saveMove(room.gameId, client.playerId, moveNumber, data.cellIndex);
                
                // Проверяем победу
                const winner = checkWinner(room.board);
                
                if (winner) {
                    console.log(`🏆 Игра ${room.gameId} завершена. Победитель: ${winner}`);
                    
                    let winnerId = null;
                    if (winner === 'X') winnerId = room.playerXId;
                    if (winner === 'O') winnerId = room.playerOId;
                    
                    db.finishGame(room.gameId, winnerId, winner === 'draw');
                    
                    const gameOverMsg = {
                        type: 'game_over',
                        winner: winner === 'draw' ? null : winner,
                        isDraw: winner === 'draw',
                        board: room.board
                    };
                    
                    if (room.players.X) room.players.X.send(JSON.stringify(gameOverMsg));
                    if (room.players.O) room.players.O.send(JSON.stringify(gameOverMsg));
                    
                    setTimeout(() => rooms.delete(client.roomId), 60000);
                } else {
                    // Меняем очередь хода
                    room.turn = room.turn === 'X' ? 'O' : 'X';
                    
                    console.log(`🔄 Теперь ход ${room.turn}`);
                    
                    const moveMsg = {
                        type: 'move_made',
                        board: room.board,
                        turn: room.turn
                    };
                    
                    // Отправляем обновление обоим игрокам
                    if (room.players.X) room.players.X.send(JSON.stringify(moveMsg));
                    if (room.players.O) room.players.O.send(JSON.stringify(moveMsg));
                }
                break;
            }
        }
    });
    
    ws.on('close', () => {
        const client = clients.get(ws);
        if (client && client.roomId) {
            const room = rooms.get(client.roomId);
            if (room) {
                const opponent = room.players.X === ws ? room.players.O : room.players.X;
                if (opponent) {
                    opponent.send(JSON.stringify({ type: 'opponent_disconnected' }));
                }
                rooms.delete(client.roomId);
                console.log(`👋 Игрок ${client.playerId} отключился, комната ${client.roomId} закрыта`);
            }
        }
        clients.delete(ws);
    });
});

// API для статистики
app.get('/api/stats', (req, res) => {
    res.json(db.getAllGames());
});

const PORT = 3000;
server.listen(PORT, () => {
    console.log(`\n🚀 Сервер запущен на http://localhost:${PORT}`);
    console.log(`📊 Статистика: http://localhost:${PORT}/api/stats`);
});