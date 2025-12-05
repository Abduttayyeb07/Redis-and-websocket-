import WebSocket from 'ws';

const ws = new WebSocket('ws://localhost:3000/ws');
ws.on('open', () => {
  console.log('connected');
  ws.send(JSON.stringify({
    type: 'subscribe',
    streams: [
      { kind: 'ohlcv', tokenId: '<token>', tf: '1m', unit: 'usd' },
      { kind: 'trades', tokenId: '<token>', unit: 'usd' }
    ]
  }));
});
ws.on('message', (data) => console.log('msg', data.toString()));
ws.on('error', console.error);
