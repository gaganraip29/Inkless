"""Laptop test bench for the Echo Pod firmware (speaks the same Bluetooth protocol as the Echo Notes app).

Usage (from G:\\PROJECTS\\my ai\\EchoNotes\\eval):
  .venv\\Scripts\\python.exe ..\\..\\hardware\\firmware\\tools\\pod_bench.py record 10 out.wav
  .venv\\Scripts\\python.exe ..\\..\\hardware\\firmware\\tools\\pod_bench.py speak reply.wav
  .venv\\Scripts\\python.exe ..\\..\\hardware\\firmware\\tools\\pod_bench.py chime | find | status
  .venv\\Scripts\\python.exe ..\\..\\hardware\\firmware\\tools\\pod_bench.py app 60     (acts like the app: button -> record)
"""
import asyncio
import struct
import sys
import time
import wave

import numpy as np
from bleak import BleakClient, BleakScanner

BASE = "e5c0a0{:02x}-6f2b-4a8c-9d4e-0c1a2b3c4d5e"
SERVICE, AUDIO, CONTROL, STATUS, EVENT, SPEAKER = (BASE.format(i) for i in range(6))

INDEX = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8]
STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97,
         107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724,
         796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026,
         4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500,
         20350, 22385, 24623, 27086, 29794, 32767]


def decode(pred, index, data):
    out = []
    for b in data:
        for nib in (b & 0x0F, b >> 4):
            step = STEPS[index]
            diff = step >> 3
            if nib & 4: diff += step
            if nib & 2: diff += step >> 1
            if nib & 1: diff += step >> 2
            pred = max(-32768, min(32767, pred - diff if nib & 8 else pred + diff))
            index = max(0, min(88, index + INDEX[nib]))
            out.append(pred)
    return out


def encode(samples, pred=0, index=0):
    nibs = []
    for s in samples:
        step = STEPS[index]
        diff = int(s) - pred
        nib = 0
        if diff < 0: nib = 8; diff = -diff
        delta = step >> 3
        if diff >= step: nib |= 4; diff -= step; delta += step
        step >>= 1
        if diff >= step: nib |= 2; diff -= step; delta += step
        step >>= 1
        if diff >= step: nib |= 1; delta += step
        pred = max(-32768, min(32767, pred - delta if nib & 8 else pred + delta))
        index = max(0, min(88, index + INDEX[nib]))
        nibs.append(nib)
    if len(nibs) % 2: nibs.append(0)
    return bytes(nibs[i] | (nibs[i + 1] << 4) for i in range(0, len(nibs), 2)), pred, index


def parse_status(v):
    bat, fl = v[0], v[1]
    names = ["charging", "streaming", "low-battery", "mic-fault", "speaker-mode", "playing"]
    on = [n for i, n in enumerate(names) if fl & (1 << i)]
    return f"battery {bat}% fw {v[2] if len(v) > 2 else '?'} vol {v[3] if len(v) > 3 else '?'} flags {on}"


async def find_pod():
    dev = await BleakScanner.find_device_by_filter(
        lambda d, ad: SERVICE in [u.lower() for u in ad.service_uuids], timeout=15)
    if not dev:
        sys.exit("Echo Pod not found (is it on and not connected to the phone?)")
    print("found", dev.name, dev.address)
    return dev


class Pod:
    def __init__(self, client):
        self.c = client
        self.audio = []
        self.packets = 0
        self.gaps = 0
        self.last_seq = None
        self.t_first = None
        self.events = asyncio.Queue()

    def on_audio(self, _, data: bytearray):
        seq, codec = struct.unpack_from("<HB", data)
        if self.last_seq is not None and seq != (self.last_seq + 1) & 0xFFFF:
            self.gaps += 1
        self.last_seq = seq
        if self.t_first is None:
            self.t_first = time.time()
        if codec == 2:
            pred, index = struct.unpack_from("<hB", data, 3)
            self.audio += decode(pred, index, data[6:])
        self.packets += 1

    def on_status(self, _, data):
        print("  status:", parse_status(data))

    def on_event(self, _, data):
        name = {1: "CLICK (record toggle)", 2: "DOUBLE-CLICK (bookmark)", 3: "LONG PRESS (speaker mode)"}.get(data[0], data[0])
        print("  event:", name)
        self.events.put_nowait(data[0])

    async def control(self, *b):
        await self.c.write_gatt_char(CONTROL, bytes(b), response=True)

    async def start(self):
        await self.c.start_notify(STATUS, self.on_status)
        await self.c.start_notify(EVENT, self.on_event)
        await self.c.start_notify(AUDIO, self.on_audio)
        print("  status:", parse_status(await self.c.read_gatt_char(STATUS)))

    async def speak(self, pcm: np.ndarray):
        """Streams 16 kHz mono int16 to the pod speaker in real time (like the app does)."""
        pred, index, seq = 0, 0, 0
        chunk = 472
        t0 = time.time()
        sent = 0
        for i in range(0, len(pcm), chunk):
            data, p2, i2 = encode(pcm[i:i + chunk], pred, index)
            pkt = struct.pack("<HBhB", seq & 0xFFFF, 2, pred, index) + data
            pred, index = p2, i2
            await self.c.write_gatt_char(SPEAKER, pkt, response=False)
            seq += 1
            sent += min(chunk, len(pcm) - i)
            ahead = sent / 16000 - (time.time() - t0)
            if ahead > 0.4:          # keep ~0.4 s buffered on the pod
                await asyncio.sleep(ahead - 0.4)
        await self.c.write_gatt_char(SPEAKER, struct.pack("<HB", seq, 0xFE), response=False)


def save_wav(path, samples):
    a = np.asarray(samples, dtype=np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes(a.tobytes())


def level_report(samples):
    a = np.asarray(samples, dtype=np.float64) / 32768
    if len(a) < 1600:
        return "no audio"
    frames = a[: len(a) // 480 * 480].reshape(-1, 480)
    db = 10 * np.log10((frames ** 2).mean(axis=1) + 1e-12)
    return f"level: quiet {np.percentile(db, 10):.1f} dBFS, loud {np.percentile(db, 95):.1f} dBFS, peak {20*np.log10(np.abs(a).max()+1e-9):.1f} dBFS"


async def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    dev = await find_pod()
    async with BleakClient(dev) as client:
        print("connected, mtu", client.mtu_size)
        pod = Pod(client)
        await pod.start()
        if cmd == "record":
            secs = float(sys.argv[2]) if len(sys.argv) > 2 else 10
            out = sys.argv[3] if len(sys.argv) > 3 else "pod_record.wav"
            await pod.control(0x01)
            await asyncio.sleep(secs)
            await pod.control(0x02)
            await asyncio.sleep(0.5)
            el = time.time() - (pod.t_first or time.time())
            print(f"packets {pod.packets}, seq gaps {pod.gaps}, samples {len(pod.audio)} "
                  f"in {el:.2f} s -> {len(pod.audio)/max(el,1e-3):.0f} samples/s")
            print(level_report(pod.audio))
            save_wav(out, pod.audio)
            print("saved", out)
        elif cmd == "speak":
            with wave.open(sys.argv[2]) as w:
                assert w.getframerate() == 16000 and w.getnchannels() == 1
                pcm = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
            t = time.time()
            await pod.speak(pcm)
            await asyncio.sleep(len(pcm) / 16000 - (time.time() - t) + 1.0)
            print(f"streamed {len(pcm)/16000:.1f} s")
        elif cmd in ("chime", "find"):
            await pod.control(0x12 if cmd == "chime" else 0x13)
            await asyncio.sleep(4)
        elif cmd == "volume":
            await pod.control(0x20, int(sys.argv[2]))
            await asyncio.sleep(1)
        elif cmd == "app":
            # Behaves like Echo Notes: click toggles recording, double-click bookmarks.
            secs = float(sys.argv[2]) if len(sys.argv) > 2 else 60
            recording = False
            end = time.time() + secs
            print(f"  listening for button presses for {secs:.0f} s ...")
            while time.time() < end:
                try:
                    ev = await asyncio.wait_for(pod.events.get(), timeout=end - time.time())
                except asyncio.TimeoutError:
                    break
                if ev == 1:
                    recording = not recording
                    await pod.control(0x01 if recording else 0x02)
                    print("  ->", "recording" if recording else f"stopped ({len(pod.audio)/16000:.1f} s of audio)")
                    if not recording:
                        save_wav("pod_app_test.wav", pod.audio)
                        print(" ", level_report(pod.audio))
                elif ev == 2:
                    await pod.control(0x03)
                    print("  -> bookmark")
        else:
            await asyncio.sleep(2)


asyncio.run(main())
