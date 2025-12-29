const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');

const wss = new WebSocket.Server({ port: process.env.PORT || 8080 });
const rooms = new Map();

wss.on('connection', (ws) => {
    ws.id = uuidv4();
    ws.room = null;
    
    ws.on('message', (data) => {
        try {
            const message = JSON.parse(data);
            handleMessage(ws, message);
        } catch (e) {}
    });
    
    ws.on('close', () => {
        if (ws.room && rooms.has(ws.room)) {
            const room = rooms.get(ws.room);
            room.peers = room.peers.filter(p => p !== ws);
            if (room.peers.length === 0) rooms.delete(ws.room);
        }
    });
});

function handleMessage(ws, message) {
    switch(message.type) {
        case 'join':
            if (!rooms.has(message.room)) {
                rooms.set(message.room, { peers: [], type: 'room' });
            }
            ws.room = message.room;
            rooms.get(message.room).peers.push(ws);
            
            // Уведомляем других пиров
            rooms.get(message.room).peers.forEach(peer => {
                if (peer !== ws && peer.readyState === 1) {
                    peer.send(JSON.stringify({
                        type: 'peer-joined',
                        peerId: ws.id
                    }));
                }
            });
            break;
            
        case 'offer':
        case 'answer':
        case 'ice-candidate':
            // Пересылка сообщений между пирами
            rooms.get(ws.room)?.peers.forEach(peer => {
                if (peer.id === message.targetPeerId && peer.readyState === 1) {
                    peer.send(JSON.stringify({
                        ...message,
                        senderPeerId: ws.id
                    }));
                }
            });
            break;
            
        case 'list-rooms':
            const roomList = Array.from(rooms.keys());
            ws.send(JSON.stringify({
                type: 'room-list',
                rooms: roomList
            }));
            break;
    }
}

console.log('Signaling server running on port', process.env.PORT || 8080);