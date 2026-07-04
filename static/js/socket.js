// WebSocket client with auto-reconnect (1s -> 10s backoff).
// Feeds every frame into the store; flips store link state.

export function connectSocket(store) {
    let retryMs = 1000;
    let socket = null;

    function open() {
        const proto = location.protocol === 'https:' ? 'wss' : 'ws';
        socket = new WebSocket(`${proto}://${location.host}/ws`);

        socket.addEventListener('open', () => {
            retryMs = 1000;
            store.setLink(true);
        });

        socket.addEventListener('message', (event) => {
            try {
                store.ingest(JSON.parse(event.data));
            } catch { /* malformed frame: ignore */ }
        });

        socket.addEventListener('close', () => {
            store.setLink(false);
            setTimeout(open, retryMs);
            retryMs = Math.min(retryMs * 1.7, 10000);
        });

        socket.addEventListener('error', () => socket.close());
    }

    open();
}
