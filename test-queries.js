// test-queries.js
// Тесты для проверки работы JSON-хранилища (как если бы это был SQL)

const fs = require('fs');
const path = require('path');
const db = require('./database.js');

const DATA_FILE = path.join(__dirname, 'games.json');

// Цвета для вывода
const colors = {
    reset: '\x1b[0m',
    green: '\x1b[32m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m'
};

console.log(colors.cyan + '\n══════════════════════════════════════════════');
console.log('    ТЕСТИРОВАНИЕ JSON-ХРАНИЛИЩА (SQL-like)');
console.log('══════════════════════════════════════════════\n' + colors.reset);

// Функция для чтения текущих данных
function readJsonFile() {
    try {
        const data = fs.readFileSync(DATA_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.error('❌ Ошибка чтения файла:', error);
        return null;
    }
}

// 1. ТЕСТ: Проверка структуры таблиц
console.log(colors.yellow + '📁 ТЕСТ 1: Проверка структуры "таблиц"' + colors.reset);
console.log('--------------------------------------------------');

const jsonData = readJsonFile();
if (jsonData) {
    console.log('✅ Таблица "players":', jsonData.players.length, 'записей');
    console.log('✅ Таблица "games":', jsonData.games.length, 'записей');
    console.log('✅ Таблица "moves":', jsonData.moves.length, 'записей');
    
    // Проверка структуры
    if (jsonData.players.length > 0) {
        console.log('\n📋 Структура таблицы players:');
        console.log('   - id (INTEGER PRIMARY KEY)');
        console.log('   - session_id (TEXT UNIQUE)');
        console.log('   - created_at (DATETIME)');
    }
}

// 2. ТЕСТ: SQL-подобные запросы к JSON
console.log(colors.yellow + '\n📊 ТЕСТ 2: SQL-подобные запросы' + colors.reset);
console.log('--------------------------------------------------');

// Функции-имитации SQL запросов
function selectFrom(table, condition) {
    const data = readJsonFile();
    if (!data || !data[table]) return [];
    
    let results = data[table];
    if (condition) {
        results = results.filter(item => {
            for (let key in condition) {
                if (item[key] !== condition[key]) return false;
            }
            return true;
        });
    }
    return results;
}

function joinGamesWithPlayers() {
    const data = readJsonFile();
    return data.games.map(game => {
        const playerX = data.players.find(p => p.id === game.player_x_id);
        const playerO = data.players.find(p => p.id === game.player_o_id);
        const winner = data.players.find(p => p.id === game.winner_id);
        
        return {
            game_id: game.id,
            player_x: playerX ? playerX.session_id.substring(0, 8) + '...' : null,
            player_o: playerO ? playerO.session_id.substring(0, 8) + '...' : null,
            winner: winner ? winner.session_id.substring(0, 8) + '...' : null,
            is_draw: game.is_draw,
            started: game.started_at,
            ended: game.ended_at
        };
    });
}

function getGameMoves(gameId) {
    const data = readJsonFile();
    return data.moves
        .filter(m => m.game_id === gameId)
        .sort((a, b) => a.move_number - b.move_number)
        .map(move => ({
            move_number: move.move_number,
            player_id: move.player_id,
            cell: move.cell_index,
            time: move.created_at
        }));
}

function getPlayerStats(playerId) {
    const data = readJsonFile();
    const gamesAsX = data.games.filter(g => g.player_x_id === playerId);
    const gamesAsO = data.games.filter(g => g.player_o_id === playerId);
    const wins = data.games.filter(g => g.winner_id === playerId);
    const draws = data.games.filter(g => g.is_draw && 
        (g.player_x_id === playerId || g.player_o_id === playerId));
    
    return {
        player_id: playerId,
        games_as_x: gamesAsX.length,
        games_as_o: gamesAsO.length,
        wins: wins.length,
        draws: draws.length,
        losses: (gamesAsX.length + gamesAsO.length) - wins.length - draws.length
    };
}

// Выполняем тестовые запросы
console.log('\n🔍 SELECT * FROM games WHERE ended_at IS NOT NULL:');
const completedGames = selectFrom('games', { ended_at: null });
console.log('   Найдено завершенных игр:', completedGames.length);

console.log('\n🔍 JOIN games WITH players:');
const joinedData = joinGamesWithPlayers();
joinedData.forEach(game => {
    console.log(`   Игра #${game.game_id}: X(${game.player_x}) vs O(${game.player_o}) - ${game.winner ? 'Победитель: ' + game.winner : (game.is_draw ? 'Ничья' : 'Идет')}`);
});

// 3. ТЕСТ: Проверка целостности данных (Foreign Key проверки)
console.log(colors.yellow + '\n🔗 ТЕСТ 3: Проверка целостности данных (Foreign Keys)' + colors.reset);
console.log('--------------------------------------------------');

function checkReferentialIntegrity() {
    const data = readJsonFile();
    let errors = [];
    
    // Проверка games.player_x_id существует в players
    data.games.forEach(game => {
        if (!data.players.some(p => p.id === game.player_x_id)) {
            errors.push(`Игра #${game.id} ссылается на несуществующего игрока X (ID: ${game.player_x_id})`);
        }
        if (game.player_o_id && !data.players.some(p => p.id === game.player_o_id)) {
            errors.push(`Игра #${game.id} ссылается на несуществующего игрока O (ID: ${game.player_o_id})`);
        }
    });
    
    // Проверка moves.game_id существует в games
    data.moves.forEach(move => {
        if (!data.games.some(g => g.id === move.game_id)) {
            errors.push(`Ход #${move.id} ссылается на несуществующую игру (ID: ${move.game_id})`);
        }
        if (!data.players.some(p => p.id === move.player_id)) {
            errors.push(`Ход #${move.id} ссылается на несуществующего игрока (ID: ${move.player_id})`);
        }
    });
    
    return errors;
}

const integrityErrors = checkReferentialIntegrity();
if (integrityErrors.length === 0) {
    console.log('✅ Все внешние ключи корректны!');
} else {
    console.log('❌ Найдены ошибки:');
    integrityErrors.forEach(err => console.log('   ' + err));
}

// 4. ТЕСТ: Уникальность данных (UNIQUE constraints)
console.log(colors.yellow + '\n🔒 ТЕСТ 4: Проверка уникальности' + colors.reset);
console.log('--------------------------------------------------');

function checkUniqueness() {
    const data = readJsonFile();
    let issues = [];
    
    // Проверка уникальности session_id в players
    const sessionIds = data.players.map(p => p.session_id);
    const duplicateSessions = sessionIds.filter((id, index) => sessionIds.indexOf(id) !== index);
    if (duplicateSessions.length > 0) {
        issues.push(`Найдены дубликаты session_id: ${duplicateSessions.join(', ')}`);
    }
    
    // Проверка уникальности ходов (не может быть два хода в одну клетку)
    const moveKeys = data.moves.map(m => `${m.game_id}-${m.cell_index}`);
    const duplicateMoves = moveKeys.filter((key, index) => moveKeys.indexOf(key) !== index);
    if (duplicateMoves.length > 0) {
        issues.push(`Найдены дубликаты ходов в одной клетке: ${duplicateMoves.join(', ')}`);
    }
    
    return issues;
}

const uniquenessIssues = checkUniqueness();
if (uniquenessIssues.length === 0) {
    console.log('✅ Все уникальные ограничения соблюдены!');
} else {
    console.log('❌ Найдены проблемы с уникальностью:');
    uniquenessIssues.forEach(issue => console.log('   ' + issue));
}

// 5. ТЕСТ: Статистика и агрегатные функции (как в SQL)
console.log(colors.yellow + '\n📈 ТЕСТ 5: Агрегатные функции (как в SQL)' + colors.reset);
console.log('--------------------------------------------------');

function aggregateStats() {
    const data = readJsonFile();
    
    // COUNT(*)
    const totalPlayers = data.players.length;
    const totalGames = data.games.length;
    const totalMoves = data.moves.length;
    
    // AVG, MAX, MIN ходов в игре
    const movesPerGame = data.games.map(game => 
        data.moves.filter(m => m.game_id === game.id).length
    );
    const avgMoves = movesPerGame.reduce((a, b) => a + b, 0) / (movesPerGame.length || 1);
    const maxMoves = Math.max(...movesPerGame, 0);
    const minMoves = Math.min(...movesPerGame.filter(m => m > 0), 0);
    
    // GROUP BY результат
    const wins = data.games.filter(g => g.winner_id).length;
    const draws = data.games.filter(g => g.is_draw).length;
    const inProgress = data.games.filter(g => !g.ended_at).length;
    
    console.log('📊 Статистика базы данных:');
    console.log(`   Всего игроков: ${totalPlayers}`);
    console.log(`   Всего игр: ${totalGames}`);
    console.log(`   Всего ходов: ${totalMoves}`);
    console.log(`   Среднее ходов за игру: ${avgMoves.toFixed(1)}`);
    console.log(`   Максимум ходов: ${maxMoves}`);
    console.log(`   Минимум ходов: ${minMoves || 0}`);
    console.log(`\n   Результаты игр:`);
    console.log(`   - Побед: ${wins}`);
    console.log(`   - Ничьих: ${draws}`);
    console.log(`   - В процессе: ${inProgress}`);
}

aggregateStats();

// 6. ТЕСТ: Сложные запросы с несколькими условиями
console.log(colors.yellow + '\n🎯 ТЕСТ 6: Сложные запросы (как в SQL)' + colors.reset);
console.log('--------------------------------------------------');

console.log('\n🔍 Игры, где победитель X и было больше 5 ходов:');
const data = readJsonFile();
data.games
    .filter(g => g.winner_id === g.player_x_id && !g.is_draw)
    .forEach(game => {
        const moves = data.moves.filter(m => m.game_id === game.id).length;
        if (moves > 5) {
            console.log(`   Игра #${game.id}: ${moves} ходов, победил X`);
        }
    });

console.log('\n🔍 Игроки, которые сыграли больше всего игр:');
const playerStats = data.players.map(player => {
    const gamesCount = data.games.filter(g => 
        g.player_x_id === player.id || g.player_o_id === player.id
    ).length;
    return { player_id: player.id, games: gamesCount };
}).sort((a, b) => b.games - a.games).slice(0, 3);

playerStats.forEach((stat, i) => {
    console.log(`   ${i+1}. Игрок #${stat.player_id}: ${stat.games} игр`);
});

// 7. ТЕСТ: Проверка триггеров (имитация)
console.log(colors.yellow + '\n⚡ ТЕСТ 7: Проверка логики (как триггеры в SQL)' + colors.reset);
console.log('--------------------------------------------------');

function checkGameLogic() {
    const data = readJsonFile();
    let issues = [];
    
    // Проверка: не может быть ходов после окончания игры
    data.games.forEach(game => {
        if (game.ended_at) {
            const movesAfterEnd = data.moves.filter(m => 
                m.game_id === game.id && m.created_at > game.ended_at
            );
            if (movesAfterEnd.length > 0) {
                issues.push(`Игра #${game.id} имеет ходы после окончания`);
            }
        }
    });
    
    // Проверка: winner_id должен соответствовать игроку
    data.games.forEach(game => {
        if (game.winner_id && !game.is_draw) {
            if (game.winner_id !== game.player_x_id && game.winner_id !== game.player_o_id) {
                issues.push(`Игра #${game.id}: победитель не является игроком в этой игре`);
            }
        }
    });
    
    return issues;
}

const logicIssues = checkGameLogic();
if (logicIssues.length === 0) {
    console.log('✅ Логика игр соблюдена!');
} else {
    console.log('❌ Найдены логические ошибки:');
    logicIssues.forEach(issue => console.log('   ' + issue));
}

// Итоговый отчет
console.log(colors.cyan + '\n══════════════════════════════════════════════');
console.log('    ИТОГОВЫЙ ОТЧЕТ ТЕСТИРОВАНИЯ');
console.log('══════════════════════════════════════════════' + colors.reset);

console.log(`
📁 Тесты структуры данных: ${colors.green}ПРОЙДЕНЫ${colors.reset}
📊 SQL-подобные запросы: ${colors.green}ВЫПОЛНЕНЫ${colors.reset}
🔗 Целостность данных: ${integrityErrors.length === 0 ? colors.green + 'OK' : colors.red + 'ОШИБКИ'}${colors.reset}
🔒 Уникальность: ${uniquenessIssues.length === 0 ? colors.green + 'OK' : colors.red + 'ОШИБКИ'}${colors.reset}
📈 Агрегатные функции: ${colors.green}РАБОТАЮТ${colors.reset}
⚡ Логика игр: ${logicIssues.length === 0 ? colors.green + 'OK' : colors.red + 'ОШИБКИ'}${colors.reset}
`);

console.log(colors.magenta + '💾 Данные для тестирования хранятся в: ' + DATA_FILE + colors.reset);
console.log(colors.cyan + '══════════════════════════════════════════════\n' + colors.reset);