import crypto from 'crypto';
import fs from 'fs';
import { Server, Socket } from 'socket.io';
import { GameState, Player, Bid, Suit } from './game/types.js';
import { dealInitial, generateDeck, isValidMove, determineTrickWinner, nextIndex, calculateScores } from './game/logic.js';

interface Room {
    id: string;
    players: Player[];
    hostId: string;
    game?: GameState;
    maxPlayers: number;
    totalRounds: number;
}

const rooms = new Map<string, Room>();
const MAX_PLAYERS = 4;

function getPrivateState(room: Room, playerId: string) {
    if (!room.game) return null;

    // Map table to include playerIndex for client compatibility
    const tableWithIndices = room.game.table.map(t => ({
        ...t,
        playerIndex: room.players.findIndex(pl => pl.id === t.playerId)
    }));

    // Map currentTurn (ID) to index for client compatibility
    const currentTurnIndex = room.players.findIndex(pl => pl.id === room.game?.currentTurn);
    const currentBidderIndex = room.game.bid.currentBidderIndex;
    const winnerIndex = room.game.bid.winner ? room.players.findIndex(pl => pl.id === room.game?.bid.winner) : null;

    const privateState: any = {
        ...room.game,
        players: room.players,
        table: tableWithIndices,
        currentTurn: currentTurnIndex,
        gameState: room.game.phase, // Map phase to gameState for client compatibility
        bid: {
            ...room.game.bid,
            winner: winnerIndex,
            currentBidder: currentBidderIndex
        },
        myHand: room.game.hands[playerId] || [],
        hands: undefined,
        otherHandCounts: Object.fromEntries(room.players.map(pl => [pl.id, room.game?.hands[pl.id]?.length || 0]))
    };
    // Alias for client
    privateState.bid.currentBidder = currentBidderIndex;
    return privateState;
}

function broadcastState(io: Server, room: Room) {
    // Broadcast generic room info (lobby)
    io.to(room.id).emit('room_update', {
        id: room.id,
        players: room.players,
        hostId: room.hostId,
        gameActive: !!room.game,
        totalRounds: room.totalRounds,
        currentRound: room.game ? room.game.currentRound : 0
    });

    if (room.game) {
        for (const p of room.players) {
            const privateState = getPrivateState(room, p.id);
            if (privateState) {
                io.to(p.id).emit('game_update', privateState);
            }
        }
    }
}

export function setupRooms(io: Server) {
    io.on('connection', (socket: Socket) => {
        console.log('User connected:', socket.id);

        socket.on('create_room', ({ playerName, roundCount }: { playerName: string, roundCount: number }, callback) => {
            const roomCode = crypto.randomBytes(3).toString('hex').toUpperCase();
            const validRoundCounts = [3, 5, 7, 11];
            const rounds = validRoundCounts.includes(roundCount) ? roundCount : 11; // Default 11

            const room: Room = {
                id: roomCode,
                players: [{ id: socket.id, name: playerName, isBot: false, score: 0 }],
                hostId: socket.id,
                maxPlayers: MAX_PLAYERS,
                totalRounds: rounds
            };
            rooms.set(roomCode, room);
            socket.join(roomCode);
            socket.data.roomId = roomCode;
            socket.data.playerId = socket.id;

            // Ack to creator
            if (callback) callback({ success: true, room: { ...room, id: roomCode } });

            // Broadcast
            broadcastState(io, room);
        });

        socket.on('join_room', ({ roomCode, playerName }: { roomCode: string, playerName: string }, callback) => {
            const room = rooms.get(roomCode);
            if (!room) {
                if (callback) callback({ success: false, error: 'Room not found' });
                return;
            }
            if (room.players.length >= room.maxPlayers) {
                if (callback) callback({ success: false, error: 'Room full' });
                return;
            }

            // Add player
            room.players.push({ id: socket.id, name: playerName, isBot: false, score: 0 });
            socket.join(roomCode);
            socket.data.roomId = roomCode;
            socket.data.playerId = socket.id;

            if (callback) callback({ success: true, room });
            broadcastState(io, room);
        });

        socket.on('get_room_info', ({ roomCode }: { roomCode: string }, callback) => {
            const room = rooms.get(roomCode);
            if (callback) {
                if (room) {
                    if (room.game) {
                        const fullState = getPrivateState(room, socket.id);
                        callback({ success: true, room: fullState });
                    } else {
                        callback({
                            success: true,
                            room: {
                                id: room.id,
                                players: room.players,
                                hostId: room.hostId,
                                gameActive: !!room.game
                            }
                        });
                    }
                } else {
                    callback({ success: false, error: 'Room not found' });
                }
            }
        });

        socket.on('start_game', ({ roomCode }: { roomCode: string }) => {
            const room = rooms.get(roomCode);
            if (!room) return;
            if (room.hostId !== socket.id) return; // Host only
            if (room.players.length !== 4) return; // Batak needs 4

            // Initialize scores map if fresh start
            const initialScores: Record<string, number> = {};
            room.players.forEach(p => initialScores[p.id] = 0);

            room.game = dealInitial(room.players.map(p => p.id), generateDeck(), room.totalRounds, 1, initialScores);

            io.to(roomCode).emit('game_start', { roomId: roomCode });
            broadcastState(io, room);
        });

        socket.on('make_bid', ({ roomCode, amount }: { roomCode: string, amount: number | 'PAS' }, callback) => {
            const room = rooms.get(roomCode);
            if (!room || !room.game || room.game.phase !== 'BIDDING') return;
            const game = room.game;

            // Check turn
            const bidderId = game.players[game.bid.currentBidderIndex];
            if (bidderId !== socket.id) {
                if (callback) callback({ success: false, error: 'Not your turn' });
                return;
            }

            // Strict 1-Lap Bidding Logic
            // The turn simply passes. We track who is the temporary winner.
            // If passes == 4 (everyone spoke 1 time), we finalize.

            // How many people have spoken? We can track turns by passes + bids count? 
            // Or simpler: index rotates 4 times.

            // Logic:
            // 1. Handle Input
            if (amount === 'PAS') {
                game.bid.passes++;
            } else {
                if (typeof amount === 'number' && amount > game.bid.maxBid) {
                    game.bid.maxBid = amount;
                    game.bid.amount = amount;
                    game.bid.winner = socket.id;
                } else {
                    if (callback) callback({ success: false, error: 'Bid too low' });
                    return;
                }
            }

            // 2. Next Bidder
            game.bid.currentBidderIndex = (game.bid.currentBidderIndex + 1) % 4;

            // 3. Increment Moves Count
            game.bid.movesCount = (game.bid.movesCount || 0) + 1;

            // 4. Check for End of Bidding (User rule: Starter gets one last chance -> Total 5 moves)
            if (game.bid.movesCount >= 5) {
                // Bidding Over
                if (!game.bid.winner) {
                    // Everyone passed including the starter's second chance
                    // Force on current speaker (who is the starter, finishing their 2nd turn)
                    game.bid.winner = socket.id;
                    game.bid.amount = 4;
                    game.bid.trump = null; // Will pick next
                }
                game.phase = 'SELECT_TRUMP';
                game.currentTurn = game.bid.winner;
            }

            if (callback) callback({ success: true });
            broadcastState(io, room);
        });

        socket.on('select_trump', ({ roomCode, trump }: { roomCode: string, trump: Suit }) => {
            const room = rooms.get(roomCode);
            if (!room || !room.game || room.game.phase !== 'SELECT_TRUMP') return;
            if (room.game.bid.winner !== socket.id) return;

            room.game.bid.trump = trump;
            room.game.phase = 'PLAYING';
            room.game.currentTurn = socket.id; // Winner starts

            broadcastState(io, room);
        });

        socket.on('play_card', ({ roomCode, card }: { roomCode: string, card: any }, callback) => {
            const room = rooms.get(roomCode);
            if (!room || !room.game || room.game.phase !== 'PLAYING') return;

            if (room.game.currentTurn !== socket.id) {
                if (callback) callback({ success: false, error: 'Not your turn' });
                return;
            }

            // Validate Move
            if (!isValidMove(card, room.game.hands[socket.id], room.game.table, room.game.bid.trump, room.game.trumpBroken)) {
                if (callback) callback({ success: false, error: 'Namussuzluk yapma' });
                return;
            }

            // Execute Move
            const hand = room.game.hands[socket.id];
            const cardIdx = hand.findIndex(c => c.id === card.id);
            if (cardIdx === -1) return;

            hand.splice(cardIdx, 1);
            room.game.table.push({ card, playerId: socket.id });

            // Check Trump Broken
            if (card.suit === room.game.bid.trump) {
                room.game.trumpBroken = true;
            }

            // Next turn provided trick isn't over yet
            room.game.currentTurn = room.game.players[nextIndex(room.game.players, socket.id)];

            // Check Trick End
            if (room.game.table.length === 4) {
                const winnerId = determineTrickWinner(room.game.table, room.game.bid.trump);
                room.game.tricksWon[winnerId] = (room.game.tricksWon[winnerId] || 0) + 1;

                io.to(roomCode).emit('trick_finished', { table: room.game.table, winnerId });

                room.game.table = [];
                room.game.currentTurn = winnerId; // Winner leads

                // Check Round End (13 tricks)
                const totalTricks = Object.values(room.game.tricksWon).reduce((a, b) => a + b, 0);
                if (totalTricks === 13) {
                    // Calculate Scores
                    const roundScores = calculateScores(room.game.bid.winner!, room.game.bid.amount, room.game.tricksWon, room.players.map(p => p.id));

                    // Update Total Scores
                    Object.entries(roundScores).forEach(([pid, s]) => {
                        room.game!.scores[pid] = (room.game!.scores[pid] || 0) + s;
                    });

                    // Check Total Rounds Limit
                    if (room.game.currentRound >= room.game.totalRounds) {
                        // GAME OVER
                        room.game.phase = 'GAME_OVER';

                        // Find Champion
                        const sortedScores = Object.entries(room.game.scores).sort((a, b) => b[1] - a[1]);
                        const championId = sortedScores[0][0];
                        const championName = room.players.find(p => p.id === championId)?.name || 'Unknown';

                        io.to(roomCode).emit('game_over', { scores: room.game.scores, champion: championName });

                        // Log to TXT
                        const logLine = `Room: ${roomCode} | Rounds: ${room.totalRounds} | Champ: ${championName} | Scores: ${JSON.stringify(room.game.scores)}\n`;
                        fs.appendFile('scores.txt', logLine, (err) => { if (err) console.error(err); });

                        // Clean up or simple stop?
                        room.game = undefined;
                    } else {
                        // Next Round
                        const newRound = room.game.currentRound + 1;
                        const currentScores = room.game.scores;
                        room.game = dealInitial(room.players.map(p => p.id), generateDeck(), room.totalRounds, newRound, currentScores);

                        io.to(roomCode).emit('game_start', { roomId: roomCode, round: newRound }); // Reuse start event
                    }
                    broadcastState(io, room);
                    return;
                }
            }

            if (callback) callback({ success: true });
            broadcastState(io, room);
        });

        socket.on('disconnect', () => {
            const roomId = socket.data.roomId;
            if (roomId) {
                const room = rooms.get(roomId);
                if (room) {
                    room.players = room.players.filter(p => p.id !== socket.id);
                    if (room.players.length === 0) {
                        rooms.delete(roomId);
                    } else {
                        if (room.hostId === socket.id) {
                            room.hostId = room.players[0].id;
                        }
                        broadcastState(io, room);
                    }
                }
            }
        });
    });
}
