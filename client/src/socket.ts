import { io } from 'socket.io-client';

// In production, it will connect to the same host. In dev, it uses the proxy.
const URL = import.meta.env.PROD ? undefined : '/';

export const socket = io(URL, {
    autoConnect: true,
    transports: ['websocket', 'polling']
});
