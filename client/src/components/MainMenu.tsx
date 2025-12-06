import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { socket } from '../socket';
import clsx from 'clsx';
import './MainMenu.css';

interface MainMenuProps {
    isConnected: boolean;
}

const MainMenu: React.FC<MainMenuProps> = ({ isConnected }) => {
    const [playerName, setPlayerName] = useState('');
    const [roomCode, setRoomCode] = useState('');
    const [roundCount, setRoundCount] = useState<number>(11);
    const [error, setError] = useState('');
    const navigate = useNavigate();

    const handleCreateRoom = () => {
        if (!playerName) {
            setError('Lütfen bir isim girin.');
            return;
        }
        socket.emit('create_room', { playerName, roundCount }, (response: any) => {
            if (response.success) {
                navigate(`/lobby/${response.room.id}`, { state: { playerName, isHost: true } });
            } else {
                setError('Oda oluşturulamadı.');
            }
        });
    };

    const handleJoinRoom = () => {
        if (!playerName || !roomCode) {
            setError('İsim ve oda kodu gerekli.');
            return;
        }
        socket.emit('join_room', { roomCode, playerName }, (response: any) => {
            if (response.success) {
                navigate(`/lobby/${response.room.id}`, { state: { playerName, isHost: false } });
            } else {
                setError(response.error || 'Odaya katılınamadı.');
            }
        });
    };

    return (
        <div className="main-menu">
            <div className="glass-panel">
                <h1 className="title">Aşağı Tokatlı<br />Kumarbaz Develeri Ligi</h1>

                <div className="status-indicator">
                    <span className={clsx('dot', isConnected ? 'connected' : 'disconnected')}></span>
                    {isConnected ? 'Sunucuya Bağlı' : 'Bağlantı Bekleniyor...'}
                </div>

                <div className="input-group">
                    <input
                        type="text"
                        placeholder="Oyuncu Adı"
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        className="premium-input"
                    />
                    <select
                        value={roundCount}
                        onChange={(e) => setRoundCount(Number(e.target.value))}
                        className="premium-input"
                        style={{ marginTop: '10px' }}
                    >
                        <option value={3}>3 El</option>
                        <option value={5}>5 El</option>
                        <option value={7}>7 El</option>
                        <option value={11}>11 El</option>
                    </select>
                </div>

                <div className="actions">
                    <button onClick={handleCreateRoom} className="premium-button create">
                        Oda Oluştur
                    </button>

                    <div className="join-section">
                        <input
                            type="text"
                            placeholder="Oda Kodu"
                            value={roomCode}
                            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                            className="premium-input code-input"
                            maxLength={6}
                        />
                        <button onClick={handleJoinRoom} className="premium-button join">
                            Katıl
                        </button>
                    </div>
                </div>

                {error && <div className="error-message">{error}</div>}

                <div className="footer-links">
                    <button className="link-button">Skor Tablosu</button>
                    <button className="link-button">Ayarlar</button>
                </div>

                <div className="creator-section">
                    <div className="creator-frame">
                        <img src="/assets/creator.jpg" alt="Muharrem Pehlevan" className="creator-image" />
                    </div>
                    <div className="creator-text">Made by Muharrem Pehlevan</div>
                </div>
            </div>
        </div>
    );
};

export default MainMenu;
