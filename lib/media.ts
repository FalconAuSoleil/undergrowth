import { ALL_FORMATS, BufferSource, BufferTarget, EncodedAudioPacketSource, EncodedPacketSink, EncodedVideoPacketSource, type EncodedPacket, Input, Mp4OutputFormat, Output } from "mediabunny";

/** Three minutes are enough to recognise a text that several people read out loud. */
const LISTEN = 180;
/** A few whole pictures, spread over the video, are enough to recognise the same footage. */
const PICTURES = 6;

const empty = () => new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
const close = async (o: Output<Mp4OutputFormat, BufferTarget>) => { await o.finalize(); return Buffer.from(o.target.buffer!).toString("base64"); };

/**
 * Splits a video into what Gemini needs: the sound alone, and a tiny film made of its key pictures.
 * Nothing is decoded: the packets are copied as they are. It takes a few milliseconds, and ten times less data leaves.
 */
export async function unpack(file: Uint8Array): Promise<{ sound: string | null; reel: string | null }> {
  const input = new Input({ source: new BufferSource(file), formats: ALL_FORMATS });
  const [audio, video] = [await input.getPrimaryAudioTrack(), await input.getPrimaryVideoTrack()];
  let sound: string | null = null;
  let reel: string | null = null;

  const voice = audio && (await audio.getDecoderConfig());
  if (audio?.codec && voice) {
    const out = empty();
    const track = new EncodedAudioPacketSource(audio.codec);
    out.addAudioTrack(track);
    await out.start();
    let first = true;
    for await (const p of new EncodedPacketSink(audio).packets()) {
      if (p.timestamp > LISTEN) break;
      await track.add(p, first ? { decoderConfig: voice } : undefined);
      first = false;
    }
    if (!first) sound = await close(out);
  }

  const picture = video && (await video.getDecoderConfig());
  if (video?.codec && picture) {
    const sink = new EncodedPacketSink(video);
    const length = await video.computeDuration();
    const keys = new Map<number, EncodedPacket>();
    for (let i = 0; i < PICTURES; i++) {
      const k = await sink.getKeyPacket((length * (i + 0.5)) / PICTURES);
      if (k) keys.set(k.timestamp, k);
    }
    if (keys.size) {
      const out = empty();
      const track = new EncodedVideoPacketSource(video.codec);
      out.addVideoTrack(track, { rotation: video.rotation });
      await out.start();
      // One picture a second: that is how often Gemini looks.
      for (const [i, k] of [...keys.values()].sort((a, b) => a.timestamp - b.timestamp).entries()) await track.add(k.clone({ timestamp: i, duration: 1 }), i ? undefined : { decoderConfig: picture });
      reel = await close(out);
    }
  }
  return { sound, reel };
}
