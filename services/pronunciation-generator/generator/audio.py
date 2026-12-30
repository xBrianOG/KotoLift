"""Encode in the same format as the current approved static pronunciation clips."""
import array
import io
import sys
import subprocess
import wave

RATE = 24_000
MAX_SECONDS = 40
MAX_BYTES = 400_000


class InvalidText(ValueError):
    pass


def encode_pcm(pcm, artist=None):
    """24kHz, 16-bit mono signed PCM -> loudness-normalized 64kbps MP3."""
    import imageio_ffmpeg
    if not pcm or len(pcm) % 2:
        raise InvalidText("no pronounceable audio")
    if len(pcm) < RATE * 2 * .2 or len(pcm) > RATE * 2 * MAX_SECONDS:
        raise InvalidText("audio duration outside supported limits")
    signal = array.array("h")
    signal.frombytes(pcm)
    if sys.byteorder != "little":
        signal.byteswap()
    if max(map(abs, signal)) < 300:
        raise InvalidText("no usable pronunciation audio")
    with io.BytesIO() as data:
        with wave.open(data, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes(pcm)
        args = [
            imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-loglevel", "error",
            "-threads", "1", "-filter_threads", "1", "-i", "pipe:0",
            "-af", "loudnorm=I=-18:LRA=9:TP=-2", "-ar", str(RATE), "-ac", "1",
            "-b:a", "64k",
        ]
        if artist:
            args.extend(["-metadata", "artist=" + artist])
        audio = subprocess.run(
            [*args, "-f", "mp3", "pipe:1"], input=data.getvalue(),
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=15,
        ).stdout
    if not 1000 < len(audio) <= MAX_BYTES or audio[:3] != b"ID3":
        raise RuntimeError("MP3 encoding failed")
    return audio


def read_pcm(wav):
    with wave.open(io.BytesIO(wav), "rb") as wrapper:
        if wrapper.getframerate() != RATE or wrapper.getnchannels() != 1 or wrapper.getsampwidth() != 2:
            raise RuntimeError("unexpected WAV encoding")
        return wrapper.readframes(wrapper.getnframes())
