"""Encode approved voices as bounded 24kHz 64kbps MP3; no bulky FFmpeg runtime."""
import array
import io
import math
import sys
import wave

RATE = 24_000
MAX_SECONDS = 40
MAX_BYTES = 400_000


class InvalidText(ValueError):
    pass


def syncsafe(value):
    return bytes(((value >> 21) & 127, (value >> 14) & 127, (value >> 7) & 127, value & 127))


def artist_tag(artist):
    """Minimal ID3v2.4 tag with the required model attribution as artist."""
    payload = b"\x03" + (artist or "Sumitomo Benkyo").encode("utf-8")
    frame = b"TPE1" + syncsafe(len(payload)) + b"\x00\x00" + payload
    return b"ID3\x04\x00\x00" + syncsafe(len(frame)) + frame


def normalize_pcm(pcm):
    """Bound and normalize voiced RMS toward -18dBFS, preserve relative dynamics."""
    signal = array.array("h")
    signal.frombytes(pcm)
    if sys.byteorder != "little":
        signal.byteswap()
    peak = max(map(abs, signal))
    if peak < 300:
        raise InvalidText("no usable pronunciation audio")
    # Estimate voiced signal loudness, excluding the leading/trailing silences.
    block = RATE // 20
    rms2 = []
    for start in range(0, len(signal), block):
        values = signal[start:start+block]
        if values:
            rms2.append(sum(sample * sample for sample in values) / len(values))
    loudest = max(rms2)
    voiced = [power for power in rms2 if power >= max(100.0 ** 2, loudest * .01)]
    rms = math.sqrt(sum(voiced) / len(voiced)) if voiced else 0
    if not rms:
        raise InvalidText("no usable pronunciation audio")
    # Approximate -18dBFS gated RMS, with a -2dBFS peak cap. This is intentionally
    # not a claim of exact ITU-BS.1770 integrated loudnorm parity.
    gain = min((10 ** (-18 / 20) * 32767) / rms, (10 ** (-2 / 20) * 32767) / peak, 4)
    output = array.array("h", (max(-32768, min(32767, round(sample * gain))) for sample in signal))
    if sys.byteorder != "little":
        output.byteswap()
    return output.tobytes()


def encode_pcm(pcm, artist=None):
    """24kHz, 16-bit mono signed PCM -> loudness-normalized 64kbps MP3."""
    import lameenc
    if not pcm or len(pcm) % 2:
        raise InvalidText("no pronounceable audio")
    if len(pcm) < RATE * 2 * .2 or len(pcm) > RATE * 2 * MAX_SECONDS:
        raise InvalidText("audio duration outside supported limits")
    encoder = lameenc.Encoder()
    encoder.set_bit_rate(64)
    encoder.set_in_sample_rate(RATE)
    encoder.set_out_sample_rate(RATE)
    encoder.set_channels(1)
    encoder.set_quality(2)
    audio = artist_tag(artist) + encoder.encode(normalize_pcm(pcm)) + encoder.flush()
    if not 1000 < len(audio) <= MAX_BYTES or audio[:3] != b"ID3":
        raise RuntimeError("MP3 encoding failed")
    return audio


def read_pcm(wav):
    with wave.open(io.BytesIO(wav), "rb") as wrapper:
        if wrapper.getframerate() != RATE or wrapper.getnchannels() != 1 or wrapper.getsampwidth() != 2:
            raise RuntimeError("unexpected WAV encoding")
        return wrapper.readframes(wrapper.getnframes())
