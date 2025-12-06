import React, { useEffect, useState } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { socket } from '../socket';
import './Lobby.css';

const Lobby: React.FC = () => {
    const { roomCode } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const [players, setPlayers] = useState<any[]>([]);
    const isHost = location.state?.isHost;
    const playerName = location.state?.playerName;

    useEffect(() => {
        if (!playerName) {
            navigate('/');
            return;
        }

        // Listen for room updates
        socket.on('room_update', (room: any) => {
            setPlayers(room.players);
        });

        socket.on('game_start', () => {
            navigate(`/game/${roomCode}`, { state: { playerName } });
        });

        // Fetch initial room info
        socket.emit('get_room_info', { roomCode }, (response: any) => {
            if (response.success) {
                setPlayers(response.room.players);
            } else {
                alert(response.error || 'Oda bilgisi alınamadı');
                navigate('/');
            }
        });

        return () => {
            socket.off('room_update');
            socket.off('game_start');
        };
    }, [roomCode, navigate, playerName]);

    const handleStartGame = () => {
        socket.emit('start_game', { roomCode });
    };

    const copyCode = () => {
        navigator.clipboard.writeText(roomCode || '');
        alert('Oda kodu kopyalandı!');
    };

    return (
        <div className="lobby-container">
            <div className="glass-panel lobby-panel">
                <h2>Lobi</h2>
                <div className="room-code-display" onClick={copyCode}>
                    <span>Oda Kodu:</span>
                    <strong className="code">{roomCode}</strong>
                    <span className="copy-hint">(Kopyalamak için tıkla)</span>
                </div>

                <div className="players-list">
                    <h3>Oyuncular ({players.length}/4)</h3>
                    <ul>
                        {players.map((p, index) => (
                            <li key={index} className="player-item">
                                <div className="avatar">{p.name.charAt(0).toUpperCase()}</div>
                                <span>{p.name}</span>
                                {index === 0 && <span className="host-badge">👑</span>}
                            </li>
                        ))}
                        {[...Array(4 - players.length)].map((_, i) => (
                            <li key={`empty-${i}`} className="player-item empty">
                                <div className="avatar empty-avatar">?</div>
                                <span>Bekleniyor...</span>
                            </li>
                        ))}
                    </ul>
                </div>

                {isHost && (
                    <button
                        className="premium-button start-btn"
                        onClick={handleStartGame}
                        disabled={players.length < 4}
                    >
                        {players.length < 4 ? '4 Kişi Bekleniyor...' : 'Oyunu Başlat'}
                    </button>
                )}

                {!isHost && (
                    <div className="waiting-message">
                        Oda sahibinin oyunu başlatması bekleniyor...
                    </div>
                )}
            </div>
        </div>
    );
};

export default Lobby;
