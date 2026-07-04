// Central state: latest values + ring buffers for sparklines.
// Everything downstream (scene, HUD) listens to store events;
// nothing else touches the socket.

const RING_SIZE = 120;

class Ring {
    constructor(size = RING_SIZE) {
        this.data = new Float32Array(size);
        this.size = size;
        this.length = 0;
        this._head = 0; // next write position
    }
    push(value) {
        this.data[this._head] = value;
        this._head = (this._head + 1) % this.size;
        if (this.length < this.size) this.length++;
    }
    // oldest-first iteration for drawing
    forEach(fn) {
        const start = (this._head - this.length + this.size) % this.size;
        for (let i = 0; i < this.length; i++) {
            fn(this.data[(start + i) % this.size], i);
        }
    }
    max() {
        let m = 0;
        this.forEach(v => { if (v > m) m = v; });
        return m;
    }
}

class Store extends EventTarget {
    constructor() {
        super();
        this.hello = null;
        this.latest = null;
        this.media = null;
        this.weather = null;
        this.linkUp = false;
        this.rings = {
            cpuLoad: new Ring(),
            gpuLoad: new Ring(),
            cpuTemp: new Ring(),
            gpuTemp: new Ring(),
            netDown: new Ring(),
            netUp: new Ring(),
        };
    }

    _pushSample(s) {
        const r = this.rings;
        r.cpuLoad.push(s.cpu?.load ?? 0);
        r.gpuLoad.push(s.gpu?.load ?? 0);
        r.cpuTemp.push(s.cpu?.temp ?? 0);
        r.gpuTemp.push(s.gpu?.temp ?? 0);
        r.netDown.push(s.net?.down_bps ?? 0);
        r.netUp.push(s.net?.up_bps ?? 0);
    }

    ingest(msg) {
        switch (msg.type) {
            case 'hello':
                this.hello = msg;
                this.dispatchEvent(new CustomEvent('hello', { detail: msg }));
                break;
            case 'history':
                for (const sample of msg.samples) this._pushSample(sample);
                this.dispatchEvent(new CustomEvent('history', { detail: msg }));
                break;
            case 'stats':
                this.latest = msg;
                this._pushSample(msg);
                this.dispatchEvent(new CustomEvent('stats', { detail: msg }));
                break;
            case 'media':
                this.media = msg;
                this.dispatchEvent(new CustomEvent('media', { detail: msg }));
                break;
            case 'weather':
                this.weather = msg;
                this.dispatchEvent(new CustomEvent('weather', { detail: msg }));
                break;
        }
    }

    setLink(up) {
        if (this.linkUp === up) return;
        this.linkUp = up;
        this.dispatchEvent(new CustomEvent('link', { detail: { up } }));
    }
}

export const store = new Store();
