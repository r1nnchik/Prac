const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'games.json');

// Инициализация файла данных
function initDatabase() {
    if (!fs.existsSync(DATA_FILE)) {
        const initialData = {
            players: [],
            games: [],
            moves: []
        };
        fs.writeFileSync(DATA_FILE, JSON.stringify(initialData, null, 2));
        console.log('✅ Создан файл games.json');
    }
}

// Чтение данных
function readData() {
    try {
        const data = fs.readFileSync(DATA_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.error('❌ Ошибка чтения файла:', error);
        return { players: [], games: [], moves: [] };
    }
}

// Запись данных
function writeData(data) {
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
        return true;
    } catch (error) {
        console.error('❌ Ошибка записи в файл:', error);
        return false;
    }
}

// Создание нового игрока
function createPlayer(sessionId) {
    const data = readData();
    const newPlayer = {
        id: data.players.length + 1,
        session_id: sessionId,
        created_at: new Date().toISOString()
    };
    data.players.push(newPlayer);
    writeData(data);
    return newPlayer;
}

// Создание новой игры
function createGame(playerXId) {
    const data = readData();
    const newGame = {
        id: data.games.length + 1,
        player_x_id: playerXId,
        player_o_id: null,
        winner_id: null,
        is_draw: false,
        started_at: new Date().toISOString(),
        ended_at: null
    };
    data.games.push(newGame);
    writeData(data);
    return newGame;
}

// Подключение второго игрока
function joinGame(gameId, playerOId) {
    const data = readData();
    const game = data.games.find(g => g.id === gameId);
    if (game) {
        game.player_o_id = playerOId;
        writeData(data);
        return game;
    }
    return null;
}

// Завершение игры
function finishGame(gameId, winnerId, isDraw) {
    const data = readData();
    const game = data.games.find(g => g.id === gameId);
    if (game) {
        game.winner_id = winnerId;
        game.is_draw = isDraw;
        game.ended_at = new Date().toISOString();
        writeData(data);
        return game;
    }
    return null;
}

// Сохранение хода
function saveMove(gameId, playerId, moveNumber, cellIndex) {
    const data = readData();
    
    // Проверка на существующий ход
    const moveExists = data.moves.some(m => 
        m.game_id === gameId && m.cell_index === cellIndex
    );
    
    if (moveExists) return null;
    
    const newMove = {
        id: data.moves.length + 1,
        game_id: gameId,
        player_id: playerId,
        move_number: moveNumber,
        cell_index: cellIndex,
        created_at: new Date().toISOString()
    };
    
    data.moves.push(newMove);
    writeData(data);
    return newMove;
}

// Получение статистики
function getGameStats(gameId) {
    const data = readData();
    const game = data.games.find(g => g.id === gameId);
    if (!game) return null;
    
    const moves = data.moves.filter(m => m.game_id === gameId);
    return {
        game,
        moves,
        moves_count: moves.length
    };
}

// Получение всех игр
function getAllGames() {
    const data = readData();
    return data.games
        .filter(g => g.ended_at !== null)
        .map(game => {
            const moves = data.moves.filter(m => m.game_id === game.id);
            return {
                ...game,
                moves_count: moves.length
            };
        })
        .sort((a, b) => new Date(b.ended_at) - new Date(a.ended_at));
}

initDatabase();

module.exports = {
    createPlayer,
    createGame,
    joinGame,
    finishGame,
    saveMove,
    getGameStats,
    getAllGames
};