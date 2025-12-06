import React, { useEffect, useState } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { socket } from '../socket';
import Card from './Card';
import './GameBoard.css';
import clsx from 'clsx';

const GameBoard: React.FC = () => {
    const { roomCode } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const playerName = location.state?.playerName;

    const [gameState, setGameState] = useState<any>(null);
    const [myHand, setMyHand] = useState<any[]>([]);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const [stagedCard, setStagedCard] = useState<any>(null);

    useEffect(() => {
        // ... existing useEffect ...
        if (!playerName) {
            navigate('/');
            return;
        }

        // sid removed

        socket.on('game_start', () => {
            // Game started
        });

        socket.on('game_update', (room: any) => {
            setGameState(room);
            setMyHand(room.myHand || []);
            setStagedCard(null); // Reset staged card on update/next turn
        });

        socket.on('game_over', (_data: any) => {
            // _data unused
        });

        // Request initial state on mount
        socket.emit('get_room_info', { roomCode }, (response: any) => {
            if (response.success) {
                setGameState(response.room);
                setMyHand(response.room.myHand || []);
            } else {
                alert(response.error || 'Oyun bilgisi alınamadı');
                navigate('/');
            }
        });

        // ...

        // currentTrickNumber definition removed from here

        return () => {
            socket.off('game_start');
            socket.off('game_update');
            socket.off('game_over');
        };
    }, [playerName, navigate, roomCode]);

    if (!gameState) return <div className="loading">Yükleniyor...</div>;

    const myPlayerIndex = gameState.players.findIndex((p: any) => p.name === playerName);
    const isMyTurn = gameState.currentTurn === myPlayerIndex;
    const isBiddingPhase = gameState.gameState === 'BIDDING';
    const isTrumpPhase = gameState.gameState === 'SELECT_TRUMP';
    const isPlayingPhase = gameState.gameState === 'PLAYING';

    const showError = (msg: string) => {
        setErrorMessage(msg);
        setTimeout(() => setErrorMessage(null), 3000); // Hide after 3s
    };

    const handleBid = (amount: number | 'PAS') => {
        socket.emit('make_bid', { roomCode, amount }, (res: any) => {
            if (!res.success) showError(res.error);
        });
    };

    const handleSelectTrump = (suit: string) => {
        socket.emit('select_trump', { roomCode, suit }, (res: any) => {
            if (!res.success) showError(res.error);
        });
    };

    const handleCardClick = (card: any) => {
        if (!isMyTurn || !isPlayingPhase) return;

        // If clicking the already staged card (in hand view? actually removed from hand view)
        // If clicking a card in hand:
        if (stagedCard && stagedCard.id === card.id) {
            setStagedCard(null); // Unstage (put back in hand)
        } else {
            setStagedCard(card); // Stage new card
        }
    };

    const handleConfirmPlay = () => {
        if (!stagedCard) return;
        socket.emit('play_card', { roomCode, card: stagedCard }, (res: any) => {
            if (!res.success) {
                showError(res.error);
                setStagedCard(null); // Return to hand on error
            }
            // Success handled by game_update
        });
    };

    // Helper to rotate players so "Me" is always at bottom
    const getRelativePlayerIndex = (pIndex: number) => {
        return (pIndex - myPlayerIndex + 4) % 4;
    };

    const getRelativePlayer = (offset: number) => {
        const index = (myPlayerIndex + offset) % 4;
        return gameState.players[index];
    };

    const getPositionClass = (pIndex: number) => {
        const relativeIndex = getRelativePlayerIndex(pIndex);
        switch (relativeIndex) {
            case 0: return 'p-bottom';
            case 1: return 'p-left';
            case 2: return 'p-top';
            case 3: return 'p-right';
            default: return '';
        }
    };

    const currentTrickNumber = Object.values(gameState.tricksWon as Record<string, number>).reduce((a: number, b: number) => a + b, 0) + 1;

    // Filter my hand to exclude staged card
    const visibleHand = myHand.filter(c => !stagedCard || c.id !== stagedCard.id);

    return (
        <div className="game-board">
            {/* Opponents */}
            <div className="opponent top">
                <div className="avatar">
                    {getRelativePlayer(2).name[0]}
                </div>
                <div className="player-info">
                    <span className="name">{getRelativePlayer(2).name}</span>
                    <div className="trick-box">Aldığı: {gameState.tricksWon[getRelativePlayer(2).id] || 0}</div>
                    {gameState.bid.winner === gameState.players.indexOf(getRelativePlayer(2)) && <span className="bid-badge">{gameState.bid.amount}</span>}
                </div>
            </div>
            <div className="opponent left">
                <div className="avatar">
                    {getRelativePlayer(1).name[0]}
                </div>
                <div className="player-info">
                    <span className="name">{getRelativePlayer(1).name}</span>
                    <div className="trick-box">Aldığı: {gameState.tricksWon[getRelativePlayer(1).id] || 0}</div>
                    {gameState.bid.winner === gameState.players.indexOf(getRelativePlayer(1)) && <span className="bid-badge">{gameState.bid.amount}</span>}
                </div>
            </div>
            <div className="opponent right">
                <div className="avatar">
                    {getRelativePlayer(3).name[0]}
                </div>
                <div className="player-info">
                    <span className="name">{getRelativePlayer(3).name}</span>
                    <div className="trick-box">Aldığı: {gameState.tricksWon[getRelativePlayer(3).id] || 0}</div>
                    {gameState.bid.winner === gameState.players.indexOf(getRelativePlayer(3)) && <span className="bid-badge">{gameState.bid.amount}</span>}
                </div>
            </div>

            {/* Table */}
            <div className="table-area">
                {gameState.table.map((item: any, i: number) => (
                    <Card
                        key={i}
                        suit={item.card.suit}
                        rank={item.card.rank}
                        className={`table-card played-card ${getPositionClass(item.playerIndex)}`}
                        isPlayable={false}
                    />
                ))}

                {/* Staged Card (My tentative move) */}
                {stagedCard && (
                    <div className="staged-container">
                        <Card
                            suit={stagedCard.suit}
                            rank={stagedCard.rank}
                            className="table-card played-card p-bottom staged"
                            onClick={() => setStagedCard(null)} // Click to unstage
                            isPlayable={true}
                        />
                        <button className="confirm-btn" onClick={handleConfirmPlay}>GÖNDER</button>
                    </div>
                )}

                {/* Trump Indicator */}
                {gameState.bid.trump && (
                    <div className="trump-indicator">
                        {gameState.bid.trump}
                        <span>KOZ</span>
                    </div>
                )}

                {/* Game Info HUD */}
                <div className="game-hud">
                    <div className="hud-row">
                        <span>Tur: {gameState.currentRound} / {gameState.totalRounds}</span>
                    </div>
                    <div className="hud-row">
                        <span>El: {Math.min(currentTrickNumber, 13)} / 13</span>
                    </div>
                    <div className="hud-row">
                        <span>Sıra: {gameState.players[gameState.currentTurn]?.name}</span>
                    </div>
                </div>
            </div>

            {/* My Hand */}
            <div className={clsx('my-hand', isMyTurn && 'active-turn')}>
                {/* My Info */}
                <div className="my-info-floating">
                    <div className="trick-box">Aldığım: {gameState.tricksWon[gameState.players[myPlayerIndex].id] || 0}</div>
                    {gameState.bid.winner === myPlayerIndex && <span className="bid-badge large">{gameState.bid.amount}</span>}
                </div>

                {visibleHand.map((card, i) => (
                    <Card
                        key={i}
                        suit={card.suit}
                        rank={card.rank}
                        onClick={() => handleCardClick(card)}
                        isPlayable={isMyTurn && isPlayingPhase}
                        className="hand-card"
                    />
                ))}
            </div>

            {/* ERROR MODAL */}
            {errorMessage && (
                <div className="error-modal-overlay">
                    <div className="error-modal">
                        <div className="error-icon">⚠️</div>
                        <div className="error-text">{errorMessage}</div>
                    </div>
                </div>
            )}

            {/* Bidding Modal */}
            {isBiddingPhase && gameState.bid.currentBidder === myPlayerIndex && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h3>İhale Sizde</h3>
                        <div className="bid-options">
                            {[5, 6, 7, 8, 9, 10, 11, 12, 13].map(num => (
                                <button
                                    key={num}
                                    onClick={() => handleBid(num)}
                                    disabled={num <= gameState.bid.maxBid}
                                    className="bid-btn"
                                >
                                    {num}
                                </button>
                            ))}
                            <button onClick={() => handleBid('PAS')} className="bid-btn pass">PAS</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Trump Selection Modal */}
            {isTrumpPhase && gameState.bid.winner === myPlayerIndex && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h3>Koz Seçin</h3>
                        <div className="trump-options">
                            {['♠', '♥', '♦', '♣'].map(suit => (
                                <button key={suit} onClick={() => handleSelectTrump(suit)} className="trump-btn">
                                    {suit}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default GameBoard;
